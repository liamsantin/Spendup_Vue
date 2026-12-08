/**
 * Passage entre le navigateur (vidéo, photo, canevas) et les pixels bruts de la prise de vue (lot 4, phase 8).
 * Tout reste en mémoire dans l'onglet.
 */
import type { JpegPage } from './pdf';
import type { RgbaImage } from './warp';

/** Côté long maximal d'une photo gardée pour le recadrage (mémoire : 4000 × 3000 × 4 octets au plus). */
export const MAX_SOURCE_LONG_SIDE = 4000;
const JPEG_QUALITY = 0.88;

function context2d(canvas: HTMLCanvasElement | OffscreenCanvas) {
    const context = canvas.getContext('2d', { willReadFrequently: true }) as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;
    if (!context) throw new Error('Canvas 2D indisponible');
    return context;
}

/** Pixels d'une source (image vidéo, photo), réduite sous `maxLongSide`. */
export function rgbaOf(source: CanvasImageSource, width: number, height: number, maxLongSide = MAX_SOURCE_LONG_SIDE): RgbaImage {
    const ratio = Math.min(1, maxLongSide / Math.max(width, height, 1));
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    const canvas = new OffscreenCanvas(w, h);
    const context = context2d(canvas);
    context.drawImage(source, 0, 0, w, h);
    return { width: w, height: h, data: context.getImageData(0, 0, w, h).data };
}

/** Pixels d'une photo choisie (orientation de l'appareil photo appliquée). */
export async function rgbaOfFile(file: Blob): Promise<RgbaImage> {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
        return rgbaOf(bitmap, bitmap.width, bitmap.height);
    } finally {
        bitmap.close();
    }
}

/** Dessine des pixels dans un canevas affiché. */
export function drawRgba(canvas: HTMLCanvasElement, image: RgbaImage): void {
    canvas.width = image.width;
    canvas.height = image.height;
    context2d(canvas).putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
}

/** Page recadrée → JPEG. */
export async function encodeJpeg(image: RgbaImage): Promise<JpegPage> {
    const canvas = new OffscreenCanvas(image.width, image.height);
    context2d(canvas).putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY });
    return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: image.width, height: image.height };
}
