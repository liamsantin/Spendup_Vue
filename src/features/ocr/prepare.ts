/**
 * Préparation d'une image avant l'OCR, sur l'appareil : orientation de l'appareil photo (EXIF), mise à l'échelle
 * autour de 300 dpi pour une page, niveaux de gris.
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

export interface PreparedImage {
    canvas: HTMLCanvasElement;
    /** Échelle appliquée : 1 px de l'image d'origine = `scale` px du canevas. */
    scale: number;
    /** Taille de l'image d'origine (px), orientation appliquée. */
    width: number;
    height: number;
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
    return { canvas, scale, width, height };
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
