/**
 * Recadrage d'une photo de document (lot 4, phase 8) : le quadrilatère choisi devient une page droite, par
 * transformation de perspective (homographie) et interpolation bilinéaire. Pixels RGBA, sur l'appareil.
 */
import type { Point, Quad } from './edges';

/** Côté long maximal de la page recadrée : une page A4 à environ 300 dpi. */
export const MAX_PAGE_LONG_SIDE = 3500;

/** Homographie (9 coefficients, h33 = 1) qui envoie les points `from` sur les points `to`. */
export function homography(from: readonly Point[], to: readonly Point[]): number[] {
    const a: number[][] = [];
    for (let i = 0; i < 4; i++) {
        const { x, y } = from[i];
        const { x: u, y: v } = to[i];
        a.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
        a.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    // Élimination de Gauss avec pivot partiel sur le système 8 × 8 augmenté.
    for (let col = 0; col < 8; col++) {
        let pivot = col;
        for (let row = col + 1; row < 8; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
        if (Math.abs(a[pivot][col]) < 1e-12) throw new Error('Coins alignés');
        [a[col], a[pivot]] = [a[pivot], a[col]];
        for (let row = 0; row < 8; row++) {
            if (row === col) continue;
            const factor = a[row][col] / a[col][col];
            for (let k = col; k < 9; k++) a[row][k] -= factor * a[col][k];
        }
    }
    return [...a.map((row, i) => row[8] / row[i]), 1];
}

export function applyHomography(h: readonly number[], p: Point): Point {
    const w = h[6] * p.x + h[7] * p.y + h[8];
    return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w };
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Taille de la page droite : côtés les plus longs du quadrilatère, ramenés sous `MAX_PAGE_LONG_SIDE`. */
export function pageSize(quad: Quad, maxLongSide = MAX_PAGE_LONG_SIDE): { width: number; height: number } {
    const [tl, tr, br, bl] = quad;
    const width = Math.max(distance(tl, tr), distance(bl, br));
    const height = Math.max(distance(tl, bl), distance(tr, br));
    const ratio = Math.min(1, maxLongSide / Math.max(width, height, 1));
    return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

export interface RgbaImage {
    width: number;
    height: number;
    data: Uint8ClampedArray;
}

/** Page droite tirée du quadrilatère `quad` de l'image `source`. */
export function warpQuad(source: RgbaImage, quad: Quad, size = pageSize(quad)): RgbaImage {
    const { width, height } = size;
    const corners: Point[] = [
        { x: 0, y: 0 },
        { x: width - 1, y: 0 },
        { x: width - 1, y: height - 1 },
        { x: 0, y: height - 1 }
    ];
    // Pour chaque pixel de la page, son point d'origine sur la photo.
    const h = homography(corners, quad);
    const out = new Uint8ClampedArray(width * height * 4);
    const sw = source.width;
    const sh = source.height;
    const src = source.data;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const w = h[6] * x + h[7] * y + h[8];
            const sx = Math.min(sw - 1, Math.max(0, (h[0] * x + h[1] * y + h[2]) / w));
            const sy = Math.min(sh - 1, Math.max(0, (h[3] * x + h[4] * y + h[5]) / w));
            const x0 = Math.floor(sx);
            const y0 = Math.floor(sy);
            const x1 = Math.min(sw - 1, x0 + 1);
            const y1 = Math.min(sh - 1, y0 + 1);
            const fx = sx - x0;
            const fy = sy - y0;
            const i00 = (y0 * sw + x0) * 4;
            const i10 = (y0 * sw + x1) * 4;
            const i01 = (y1 * sw + x0) * 4;
            const i11 = (y1 * sw + x1) * 4;
            const o = (y * width + x) * 4;
            for (let c = 0; c < 4; c++) {
                const top = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * fx;
                const bottom = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * fx;
                out[o + c] = top + (bottom - top) * fy;
            }
        }
    }
    return { width, height, data: out };
}
