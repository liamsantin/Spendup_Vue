/**
 * Préparation d'une image avant l'OCR, sur l'appareil : orientation de l'appareil photo (EXIF), mise à l'échelle
 * autour de 300 dpi pour une page, niveaux de gris, redressement d'un scan ou d'une photo penchés (±5°).
 */

/** Côté long visé : une page A4 à 300 dpi fait environ 3500 px ; une photo de ticket gagne à être agrandie. */
const MIN_LONG_SIDE = 2000;
const MAX_LONG_SIDE = 4200;
const MAX_UPSCALE = 3;

/** Facteur d'échelle d'une image de `width` × `height` px. */
export function scaleFor(width: number, height: number): number {
    const long = Math.max(width, height);
    if (long <= 0) return 1;
    if (long < MIN_LONG_SIDE) return Math.min(MAX_UPSCALE, MIN_LONG_SIDE / long);
    if (long > MAX_LONG_SIDE) return MAX_LONG_SIDE / long;
    return 1;
}

/** Passe des pixels RGBA en niveaux de gris (luminance), en place ; l'alpha devient opaque sur fond blanc. */
export function toGrayscale(data: Uint8ClampedArray): void {
    for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] / 255;
        const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const value = Math.round(luma * alpha + 255 * (1 - alpha));
        data[i] = data[i + 1] = data[i + 2] = value;
        data[i + 3] = 255;
    }
}

/** Inclinaison cherchée (degrés, de part et d'autre de l'horizontale) et pas de la recherche. */
const SKEW_MAX_DEGREES = 5;
const SKEW_STEP_DEGREES = 0.2;
/** En dessous, l'image n'est pas redressée (l'OCR lit très bien une ligne presque droite). */
const SKEW_MIN_DEGREES = 0.4;
/** Côté long de l'échantillon analysé, et nombre minimal de pixels sombres pour conclure. */
const SKEW_SAMPLE_LONG_SIDE = 800;
const SKEW_MIN_DARK = 200;
const DARK_LEVEL = 128;

/**
 * Inclinaison des lignes de texte (degrés ; positif : les lignes descendent vers la droite), par profil de
 * projection : pour chaque angle, les pixels sombres sont projetés sur l'axe vertical ; l'angle qui concentre le plus
 * les lignes (somme des carrés des rangées) l'emporte. `luma` : un octet par pixel. `0` sans assez d'encre ou si
 * l'angle trouvé ne fait pas nettement mieux que l'horizontale.
 */
export function estimateSkewDegrees(luma: ArrayLike<number>, width: number, height: number): number {
    const step = Math.max(1, Math.ceil(Math.max(width, height) / SKEW_SAMPLE_LONG_SIDE));
    const xs: number[] = [];
    const ys: number[] = [];
    for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
            if (luma[y * width + x] < DARK_LEVEL) {
                xs.push(x / step);
                ys.push(y / step);
            }
        }
    }
    if (xs.length < SKEW_MIN_DARK) return 0;
    const rows = Math.ceil(height / step);
    const cols = Math.ceil(width / step);
    const margin = Math.ceil(cols * Math.tan((SKEW_MAX_DEGREES * Math.PI) / 180)) + 1;
    const bins = new Float64Array(rows + 2 * margin);
    const score = (degrees: number) => {
        const slope = Math.tan((degrees * Math.PI) / 180);
        bins.fill(0);
        for (let i = 0; i < xs.length; i++) bins[Math.round(ys[i] - xs[i] * slope) + margin] += 1;
        let total = 0;
        for (const value of bins) total += value * value;
        return total;
    };
    const flat = score(0);
    let best = 0;
    let bestScore = flat;
    const steps = Math.round(SKEW_MAX_DEGREES / SKEW_STEP_DEGREES);
    for (let i = -steps; i <= steps; i++) {
        const degrees = Math.round(i * SKEW_STEP_DEGREES * 100) / 100;
        const value = score(degrees);
        if (value > bestScore) {
            bestScore = value;
            best = degrees;
        }
    }
    return bestScore > flat * 1.05 ? best : 0;
}

/** Copie du canevas tournée de `-degrees` autour de son centre (mêmes dimensions, coins remplis de blanc). */
function rotatedCanvas(canvas: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
    const rotated = document.createElement('canvas');
    rotated.width = canvas.width;
    rotated.height = canvas.height;
    const context = rotated.getContext('2d', { willReadFrequently: true });
    if (!context) return canvas;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, rotated.width, rotated.height);
    context.translate(rotated.width / 2, rotated.height / 2);
    context.rotate((-degrees * Math.PI) / 180);
    context.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    return rotated;
}

export interface PreparedImage {
    canvas: HTMLCanvasElement;
    /** Échelle appliquée : 1 px de l'image d'origine = `scale` px du canevas. */
    scale: number;
    /** Taille de l'image d'origine (px), orientation appliquée. */
    width: number;
    height: number;
    /** Inclinaison corrigée (degrés), `0` si l'image n'a pas été redressée. */
    skew: number;
}

/** Dessine une source (image ou page rendue) mise à l'échelle et en niveaux de gris. */
export function prepareSource(source: CanvasImageSource, width: number, height: number, scale = scaleFor(width, height)): PreparedImage {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas 2D indisponible');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    toGrayscale(pixels.data);
    context.putImageData(pixels, 0, 0);
    // un octet par pixel : canal rouge, égal à la luminance après toGrayscale
    const luma = new Uint8Array(canvas.width * canvas.height);
    for (let i = 0; i < luma.length; i++) luma[i] = pixels.data[i * 4];
    const skew = estimateSkewDegrees(luma, canvas.width, canvas.height);
    if (Math.abs(skew) < SKEW_MIN_DEGREES) return { canvas, scale, width, height, skew: 0 };
    return { canvas: rotatedCanvas(canvas, skew), scale, width, height, skew };
}

/** Ouvre une photo (orientation EXIF appliquée par le navigateur) et la prépare. */
export async function prepareImage(image: Blob): Promise<PreparedImage> {
    const bitmap = await createImageBitmap(image, { imageOrientation: 'from-image' });
    try {
        return prepareSource(bitmap, bitmap.width, bitmap.height);
    } finally {
        bitmap.close();
    }
}
