/**
 * Moteur de lecture du système dans l'app de bureau (lot 4, phase 8, D1) : même contrat `OcrSession` que tesseract.js.
 * Sous Windows, `Windows.Media.Ocr` lit l'image sur l'appareil (commande `ocr_native_read`, `src-tauri/src/native_ocr.rs`) :
 * plus rapide, sans modèle à charger. Seuls les pixels en niveaux de gris passent par l'IPC ; rien n'est envoyé ni écrit.
 * Hors du bureau, ou sans langue installée pour la langue voulue, `null` : l'appelant garde tesseract.js.
 */
import { invoke } from '@tauri-apps/api/core';
import { isTauri } from '@/utils/helpers/platform-helpers';
import type { OcrImage, OcrLanguage, OcrSession, OcrWord } from './engine';

export interface NativeOcrInfo {
    /** Étiquettes BCP 47 des langues installées (`fr-FR`, `de-CH`…). */
    languages: string[];
    /** Côté long maximal accepté par le moteur (px). */
    maxImageDimension: number;
}

interface NativeWord {
    text: string;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}

/**
 * Le moteur du système ne donne pas de confiance par mot : ses mots reçoivent le seuil de doute des lecteurs. Le
 * résultat reste une lecture OCR (« à vérifier »), et les contrôles de cohérence (soldes, totaux) s'appliquent.
 */
export const NATIVE_CONFIDENCE = 80;

const PREFIX: Record<OcrLanguage, string> = { fra: 'fr', deu: 'de', ita: 'it', eng: 'en' };

/** Langue installée pour la langue voulue, la variante suisse en premier ; `null` si aucune. */
export function nativeLanguageFor(language: OcrLanguage, available: readonly string[]): string | null {
    const prefix = PREFIX[language];
    const matches = available.filter((tag) => {
        const lower = tag.toLowerCase();
        return lower === prefix || lower.startsWith(`${prefix}-`);
    });
    return matches.find((tag) => tag.toLowerCase() === `${prefix}-ch`) ?? matches[0] ?? null;
}

/** Réduction nécessaire pour que le côté long tienne dans `max` (1 : aucune). */
export function fitRatio(width: number, height: number, max: number): number {
    const long = Math.max(width, height);
    return max > 0 && long > max ? max / long : 1;
}

/** Pixels RGBA → un octet de luminance par pixel. */
export function grayBytes(rgba: Uint8ClampedArray): Uint8Array {
    const gray = new Uint8Array(rgba.length / 4);
    for (let i = 0, j = 0; i < rgba.length; i += 4, j++) gray[j] = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
    return gray;
}

/** Mots du moteur (pixels de l'image réduite) → mots dans les pixels de l'image donnée. */
export function wordsFromNative(words: readonly NativeWord[], ratio: number): OcrWord[] {
    return words
        .filter((word) => word.text.trim())
        .map((word) => ({
            text: word.text,
            confidence: NATIVE_CONFIDENCE,
            x0: word.x0 / ratio,
            y0: word.y0 / ratio,
            x1: word.x1 / ratio,
            y1: word.y1 / ratio
        }));
}

export interface GrayPixels {
    width: number;
    height: number;
    data: Uint8Array;
    /** Réduction appliquée (1 px de l'image donnée = `ratio` px envoyés). */
    ratio: number;
}

/** Pixels gris d'une image, réduite si le moteur l'exige. */
export async function grayPixelsOf(image: OcrImage, max: number): Promise<GrayPixels> {
    const bitmap = image instanceof Blob ? await createImageBitmap(image, { imageOrientation: 'from-image' }) : null;
    try {
        const source = bitmap ?? (image as HTMLCanvasElement | OffscreenCanvas);
        const ratio = fitRatio(source.width, source.height, max);
        const width = Math.max(1, Math.round(source.width * ratio));
        const height = Math.max(1, Math.round(source.height * ratio));
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('Canvas 2D indisponible');
        context.fillStyle = '#fff';
        context.fillRect(0, 0, width, height);
        context.drawImage(source, 0, 0, width, height);
        return { width, height, data: grayBytes(context.getImageData(0, 0, width, height).data), ratio };
    } finally {
        bitmap?.close();
    }
}

export interface NativeOcrDeps {
    call: typeof invoke;
    pixels: (image: OcrImage, max: number) => Promise<GrayPixels>;
    desktop: () => boolean;
}

const defaultDeps: NativeOcrDeps = { call: invoke, pixels: grayPixelsOf, desktop: isTauri };

let infoRequest: Promise<NativeOcrInfo | null> | null = null;

/** Langues du moteur, demandées une fois ; `null` si la commande échoue. */
function nativeInfo(deps: NativeOcrDeps): Promise<NativeOcrInfo | null> {
    return (infoRequest ??= deps.call<NativeOcrInfo>('ocr_native_info').catch(() => null));
}

/** Oublie les langues mémorisées (tests). */
export function resetNativeOcrInfo(): void {
    infoRequest = null;
}

/** Session du moteur du système, ou `null` s'il ne lit pas cette langue ici. */
export async function openNativeOcrSession(language: OcrLanguage, deps: NativeOcrDeps = defaultDeps): Promise<OcrSession | null> {
    if (!deps.desktop()) return null;
    const info = await nativeInfo(deps);
    const tag = info && nativeLanguageFor(language, info.languages);
    if (!info || !tag) return null;
    return {
        async read(image) {
            const pixels = await deps.pixels(image, info.maxImageDimension);
            const result = await deps.call<{ text: string; words: NativeWord[] }>('ocr_native_read', pixels.data, {
                headers: { 'x-ocr-language': tag, 'x-ocr-width': String(pixels.width), 'x-ocr-height': String(pixels.height) }
            });
            return { text: result.text, words: wordsFromNative(result.words, pixels.ratio) };
        },
        async close() {
            // Rien à libérer : le moteur du système n'occupe pas le webview.
        }
    };
}
