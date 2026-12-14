//! Lecture du texte d'une image par le moteur du système (lot 4, phase 8).
//!
//! Sous Windows, `Windows.Media.Ocr` lit l'image sur l'appareil ; sous macOS, Vision (`VNRecognizeTextRequest`) :
//! plus rapides que tesseract.js, sans modèle à charger. Le webview envoie les pixels déjà préparés (niveaux de gris,
//! un octet par pixel) en IPC brut ; rien n'est écrit sur le disque ni envoyé. Ailleurs (Linux), aucune langue n'est
//! annoncée et le webview garde tesseract.js.

use serde::Serialize;
use tauri::ipc::{InvokeBody, Request};

/// Plafond de pixels accepté (au-delà, le webview réduit l'image avant l'envoi).
const MAX_PIXELS: usize = 40_000_000;
const MAX_LANGUAGE_TAG_LEN: usize = 35;

/// Langues du moteur et taille maximale d'image (côté long, en pixels).
#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct NativeOcrInfo {
    languages: Vec<String>,
    max_image_dimension: u32,
}

/// Mot reconnu, boîte en pixels de l'image reçue (origine en haut à gauche).
#[derive(Serialize, Debug, PartialEq)]
pub struct NativeOcrWord {
    text: String,
    x0: f64,
    y0: f64,
    x1: f64,
    y1: f64,
}

#[derive(Serialize)]
pub struct NativeOcrResult {
    text: String,
    words: Vec<NativeOcrWord>,
}

/// Langues lisibles par le moteur du système (liste vide : moteur absent).
#[tauri::command]
pub async fn ocr_native_info() -> Result<NativeOcrInfo, String> {
    tauri::async_runtime::spawn_blocking(platform::info)
        .await
        .map_err(|e| format!("join: {e}"))?
}

/// Lit une image en niveaux de gris : corps brut de `largeur × hauteur` octets, en-têtes `x-ocr-language`,
/// `x-ocr-width`, `x-ocr-height`.
#[tauri::command]
pub async fn ocr_native_read(request: Request<'_>) -> Result<NativeOcrResult, String> {
    let language = header(&request, "x-ocr-language")?;
    if !is_valid_language_tag(&language) {
        return Err("Langue invalide.".into());
    }
    let width = parse_dimension(&header(&request, "x-ocr-width")?)?;
    let height = parse_dimension(&header(&request, "x-ocr-height")?)?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Corps binaire attendu.".into());
    };
    check_pixels(width, height, bytes.len())?;
    let pixels = bytes.clone();
    tauri::async_runtime::spawn_blocking(move || platform::read(&language, width, height, &pixels))
        .await
        .map_err(|e| format!("join: {e}"))?
}

fn header(request: &Request<'_>, key: &str) -> Result<String, String> {
    request
        .headers()
        .get(key)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string)
        .ok_or_else(|| format!("En-tête {key} manquant."))
}

/// Étiquette BCP 47 simple (`fr`, `fr-CH`, `de-DE`) : lettres, chiffres et tirets seulement.
fn is_valid_language_tag(tag: &str) -> bool {
    if tag.is_empty() || tag.len() > MAX_LANGUAGE_TAG_LEN {
        return false;
    }
    let mut parts = tag.split('-');
    let primary = parts.next().unwrap_or("");
    if !(2..=3).contains(&primary.len()) || !primary.chars().all(|c| c.is_ascii_alphabetic()) {
        return false;
    }
    parts.all(|part| {
        (1..=8).contains(&part.len()) && part.chars().all(|c| c.is_ascii_alphanumeric())
    })
}

fn parse_dimension(raw: &str) -> Result<u32, String> {
    match raw.parse::<u32>() {
        Ok(value) if value > 0 => Ok(value),
        _ => Err("Dimension invalide.".into()),
    }
}

/// Le corps doit compter exactement un octet par pixel, sans dépasser le plafond.
fn check_pixels(width: u32, height: u32, len: usize) -> Result<(), String> {
    let count = (width as usize)
        .checked_mul(height as usize)
        .filter(|count| *count <= MAX_PIXELS)
        .ok_or_else(|| "Image trop grande.".to_string())?;
    if count != len {
        return Err("Taille des pixels incohérente.".into());
    }
    Ok(())
}

#[cfg(windows)]
mod platform {
    use super::{NativeOcrInfo, NativeOcrResult, NativeOcrWord};
    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::DataWriter;

    fn text(e: windows::core::Error) -> String {
        e.message().to_string()
    }

    pub fn info() -> Result<NativeOcrInfo, String> {
        let available = OcrEngine::AvailableRecognizerLanguages().map_err(text)?;
        let mut languages = Vec::new();
        for language in &available {
            languages.push(language.LanguageTag().map_err(text)?.to_string());
        }
        let max_image_dimension = OcrEngine::MaxImageDimension().map_err(text)?;
        Ok(NativeOcrInfo {
            languages,
            max_image_dimension,
        })
    }

    pub fn read(
        tag: &str,
        width: u32,
        height: u32,
        gray: &[u8],
    ) -> Result<NativeOcrResult, String> {
        let language = Language::CreateLanguage(&HSTRING::from(tag)).map_err(text)?;
        if !OcrEngine::IsLanguageSupported(&language).map_err(text)? {
            return Err("LANGUAGE_UNAVAILABLE".into());
        }
        let engine = OcrEngine::TryCreateFromLanguage(&language).map_err(text)?;

        let writer = DataWriter::new().map_err(text)?;
        writer.WriteBytes(gray).map_err(text)?;
        let buffer = writer.DetachBuffer().map_err(text)?;
        let source = SoftwareBitmap::Create(BitmapPixelFormat::Gray8, width as i32, height as i32)
            .map_err(text)?;
        source.CopyFromBuffer(&buffer).map_err(text)?;
        let bitmap = SoftwareBitmap::Convert(&source, BitmapPixelFormat::Bgra8).map_err(text)?;

        let result = engine
            .RecognizeAsync(&bitmap)
            .map_err(text)?
            .get()
            .map_err(text)?;
        let mut lines = Vec::new();
        let mut words = Vec::new();
        for line in &result.Lines().map_err(text)? {
            lines.push(line.Text().map_err(text)?.to_string());
            for word in &line.Words().map_err(text)? {
                let rect = word.BoundingRect().map_err(text)?;
                words.push(NativeOcrWord {
                    text: word.Text().map_err(text)?.to_string(),
                    x0: rect.X as f64,
                    y0: rect.Y as f64,
                    x1: (rect.X + rect.Width) as f64,
                    y1: (rect.Y + rect.Height) as f64,
                });
            }
        }
        Ok(NativeOcrResult {
            text: lines.join("\n"),
            words,
        })
    }
}

/// Mots d'une ligne reconnue, boîtes estimées au prorata des caractères dans la boîte de la ligne (Vision ne
/// donne ici qu'une boîte par ligne). Suffisant pour ranger les montants d'un relevé dans leur colonne.
#[cfg_attr(not(any(target_os = "macos", test)), allow(dead_code))]
fn split_line_words(line: &str, x0: f64, y0: f64, x1: f64, y1: f64) -> Vec<NativeOcrWord> {
    let chars: Vec<char> = line.chars().collect();
    let total = chars.len();
    if total == 0 {
        return Vec::new();
    }
    let step = (x1 - x0) / total as f64;
    let mut words = Vec::new();
    let mut start: Option<usize> = None;
    for index in 0..=total {
        let blank = index == total || chars[index].is_whitespace();
        match (blank, start) {
            (false, None) => start = Some(index),
            (true, Some(first)) => {
                words.push(NativeOcrWord {
                    text: chars[first..index].iter().collect(),
                    x0: x0 + first as f64 * step,
                    y0,
                    x1: x0 + index as f64 * step,
                    y1,
                });
                start = None;
            }
            _ => {}
        }
    }
    words
}

#[cfg(target_os = "macos")]
mod platform {
    use super::{split_line_words, NativeOcrInfo, NativeOcrResult};
    use objc2::rc::autoreleasepool;
    use objc2::AnyThread;
    use objc2_core_foundation::CFData;
    use objc2_core_graphics::{
        CGBitmapInfo, CGColorRenderingIntent, CGColorSpace, CGDataProvider, CGImage, CGImageAlphaInfo,
    };
    use objc2_foundation::{NSArray, NSDictionary, NSString};
    use objc2_vision::{
        VNImageRequestHandler, VNRecognizeTextRequest, VNRequest, VNRequestTextRecognitionLevel,
    };

    /// Côté long annoncé au webview (Vision n'impose pas de plafond ; au-delà, la lecture ralentit sans gain).
    const MAX_DIMENSION: u32 = 4096;

    fn request() -> objc2::rc::Retained<VNRecognizeTextRequest> {
        let request = VNRecognizeTextRequest::new();
        request.setRecognitionLevel(VNRequestTextRecognitionLevel::Accurate);
        request.setUsesLanguageCorrection(true);
        request
    }

    pub fn info() -> Result<NativeOcrInfo, String> {
        autoreleasepool(|_| {
            let languages = unsafe { request().supportedRecognitionLanguagesAndReturnError() }
                .map_err(|e| e.localizedDescription().to_string())?;
            Ok(NativeOcrInfo {
                languages: languages.iter().map(|tag| tag.to_string()).collect(),
                max_image_dimension: MAX_DIMENSION,
            })
        })
    }

    pub fn read(tag: &str, width: u32, height: u32, gray: &[u8]) -> Result<NativeOcrResult, String> {
        autoreleasepool(|_| {
            let request = request();
            let supported = unsafe { request.supportedRecognitionLanguagesAndReturnError() }
                .map_err(|e| e.localizedDescription().to_string())?;
            if !supported.iter().any(|value| value.to_string().eq_ignore_ascii_case(tag)) {
                return Err("LANGUAGE_UNAVAILABLE".into());
            }
            request.setRecognitionLanguages(&NSArray::from_retained_slice(&[NSString::from_str(tag)]));

            let (w, h) = (width as usize, height as usize);
            let data = CFData::from_bytes(gray);
            let provider = CGDataProvider::with_cf_data(Some(&data)).ok_or("Image illisible.")?;
            let space = CGColorSpace::new_device_gray().ok_or("Image illisible.")?;
            let image = unsafe {
                CGImage::new(
                    w,
                    h,
                    8,
                    8,
                    w,
                    Some(&space),
                    CGBitmapInfo(CGImageAlphaInfo::None.0),
                    Some(&provider),
                    std::ptr::null(),
                    false,
                    CGColorRenderingIntent::RenderingIntentDefault,
                )
            }
            .ok_or("Image illisible.")?;

            let handler = unsafe {
                VNImageRequestHandler::initWithCGImage_options(VNImageRequestHandler::alloc(), &image, &NSDictionary::new())
            };
            let requests: objc2::rc::Retained<NSArray<VNRequest>> =
                NSArray::from_retained_slice(&[objc2::rc::Retained::into_super(objc2::rc::Retained::into_super(request.clone()))]);
            handler
                .performRequests_error(&requests)
                .map_err(|e| e.localizedDescription().to_string())?;

            let mut lines = Vec::new();
            let mut words = Vec::new();
            for observation in request.results().map(|r| r.to_vec()).unwrap_or_default() {
                let Some(best) = observation.topCandidates(1).firstObject() else { continue };
                let text = best.string().to_string();
                // boîte normalisée, origine en bas à gauche → pixels, origine en haut à gauche
                let rect = unsafe { observation.boundingBox() };
                let x0 = rect.origin.x * width as f64;
                let x1 = (rect.origin.x + rect.size.width) * width as f64;
                let y0 = (1.0 - rect.origin.y - rect.size.height) * height as f64;
                let y1 = (1.0 - rect.origin.y) * height as f64;
                words.extend(split_line_words(&text, x0, y0, x1, y1));
                lines.push(text);
            }
            Ok(NativeOcrResult {
                text: lines.join("\n"),
                words,
            })
        })
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod platform {
    use super::{NativeOcrInfo, NativeOcrResult};

    pub fn info() -> Result<NativeOcrInfo, String> {
        Ok(NativeOcrInfo::default())
    }

    pub fn read(
        _tag: &str,
        _width: u32,
        _height: u32,
        _gray: &[u8],
    ) -> Result<NativeOcrResult, String> {
        Err("UNAVAILABLE".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn language_tags_are_simple_bcp47() {
        assert!(is_valid_language_tag("fr"));
        assert!(is_valid_language_tag("fr-CH"));
        assert!(is_valid_language_tag("zh-Hans-CN"));
        assert!(!is_valid_language_tag(""));
        assert!(!is_valid_language_tag("f"));
        assert!(!is_valid_language_tag("fr_CH"));
        assert!(!is_valid_language_tag("fr-"));
        assert!(!is_valid_language_tag("fr-CH;rm"));
        assert!(!is_valid_language_tag(&"a".repeat(40)));
    }

    #[test]
    fn pixel_body_matches_dimensions() {
        assert!(check_pixels(4, 3, 12).is_ok());
        assert!(check_pixels(4, 3, 11).is_err());
        assert!(check_pixels(10_000, 10_000, 100_000_000).is_err());
        assert!(check_pixels(u32::MAX, u32::MAX, 0).is_err());
        assert!(parse_dimension("0").is_err());
        assert!(parse_dimension("-3").is_err());
        assert_eq!(parse_dimension("2480"), Ok(2480));
    }

    #[test]
    fn engine_answers_or_announces_nothing() {
        // Sous Windows et macOS : liste des langues du moteur (peut être vide) ; ailleurs : toujours vide.
        let info = platform::info().expect("info");
        if cfg!(not(any(windows, target_os = "macos"))) {
            assert!(info.languages.is_empty());
        }
    }

    #[test]
    fn line_box_is_shared_between_words() {
        let words = split_line_words("CHF  12.50", 0.0, 10.0, 100.0, 20.0);
        assert_eq!(words.len(), 2);
        assert_eq!(words[0].text, "CHF");
        assert_eq!((words[0].x0, words[0].x1), (0.0, 30.0));
        assert_eq!(words[1].text, "12.50");
        assert_eq!((words[1].x0, words[1].x1), (50.0, 100.0));
        assert!(split_line_words("", 0.0, 0.0, 1.0, 1.0).is_empty());
    }

    /// Lecture réelle, lancée à la main : `NATIVE_OCR_SAMPLE=<fichier>.gray` (pixels gris bruts),
    /// `NATIVE_OCR_SIZE=<largeur>x<hauteur>`, `cargo test --lib native_ocr -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn reads_a_sample_image() {
        let path = std::env::var("NATIVE_OCR_SAMPLE").expect("NATIVE_OCR_SAMPLE");
        let size = std::env::var("NATIVE_OCR_SIZE").expect("NATIVE_OCR_SIZE");
        let (w, h) = size.split_once('x').expect("largeur x hauteur");
        let (width, height) = (parse_dimension(w).unwrap(), parse_dimension(h).unwrap());
        let pixels = std::fs::read(path).expect("lecture");
        check_pixels(width, height, pixels.len()).unwrap();
        let info = platform::info().unwrap();
        println!(
            "langues : {:?}, côté max : {}",
            info.languages, info.max_image_dimension
        );
        let tag = info
            .languages
            .first()
            .expect("aucune langue installée")
            .clone();
        let started = std::time::Instant::now();
        let result = platform::read(&tag, width, height, &pixels).unwrap();
        println!(
            "{} mots en {:?}\n{}",
            result.words.len(),
            started.elapsed(),
            result.text
        );
        assert!(!result.words.is_empty());
    }
}
