/**
 * Bords d'un document sur une photo (lot 4, phase 8), sur l'appareil et sans bibliothèque : seuil d'Otsu sur une image
 * réduite, plus grande zone qui se détache du fond, puis ses quatre coins. Le résultat n'est qu'une proposition : la
 * personne déplace les coins avant le recadrage. Sans document net (fond aussi clair que la feuille), `null`.
 */

export interface Point {
    x: number;
    y: number;
}

/** Coins dans l'ordre : haut gauche, haut droite, bas droite, bas gauche. */
export type Quad = [Point, Point, Point, Point];

/** Côté long de l'image analysée : assez pour des bords à quelques pixels près, assez petit pour l'aperçu en direct. */
export const DETECT_LONG_SIDE = 320;
/** Une zone plus petite que cette part de l'image n'est pas un document cadré. */
const MIN_AREA_RATIO = 0.15;
/** Une zone qui remplit presque toute l'image ne dit rien de ses bords. */
const MAX_AREA_RATIO = 0.98;
/** Part de la zone dans son quadrilatère : en dessous, la forme n'est pas une feuille. */
const MIN_FILL_RATIO = 0.75;
/** Deux coins plus proches que cette part du petit côté de l'image : la forme n'a pas quatre coins (triangle). */
const MIN_CORNER_GAP = 0.1;

/** Seuil d'Otsu d'un histogramme de 256 niveaux. */
export function otsuThreshold(gray: ArrayLike<number>): number {
    const histogram = new Array<number>(256).fill(0);
    for (let i = 0; i < gray.length; i++) histogram[gray[i]]++;
    const total = gray.length;
    let sum = 0;
    for (let level = 0; level < 256; level++) sum += level * histogram[level];
    let sumBackground = 0;
    let weightBackground = 0;
    let best = 0;
    let threshold = 127;
    for (let level = 0; level < 256; level++) {
        weightBackground += histogram[level];
        if (weightBackground === 0) continue;
        const weightForeground = total - weightBackground;
        if (weightForeground === 0) break;
        sumBackground += level * histogram[level];
        const meanBackground = sumBackground / weightBackground;
        const meanForeground = (sum - sumBackground) / weightForeground;
        const between = weightBackground * weightForeground * (meanBackground - meanForeground) ** 2;
        if (between > best) {
            best = between;
            threshold = level;
        }
    }
    return threshold;
}

/** Aire d'un polygone (formule du lacet). */
export function polygonArea(points: readonly Point[]): number {
    let area = 0;
    for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        area += a.x * b.y - b.x * a.y;
    }
    return Math.abs(area) / 2;
}

/** Coins remis dans l'ordre haut gauche, haut droite, bas droite, bas gauche (sens horaire, écran). */
export function orderQuad(points: readonly Point[]): Quad {
    const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
    const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
    const sorted = [...points].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
    const start = sorted.reduce((best, p, i) => (p.x + p.y < sorted[best].x + sorted[best].y ? i : best), 0);
    return [0, 1, 2, 3].map((k) => sorted[(start + k) % 4]) as Quad;
}

/** Plus grande zone connexe (4 voisins) des pixels marqués ; renvoie ses pixels et son nombre. */
function largestComponent(mask: Uint8Array, width: number): { pixels: Int32Array; size: number } {
    const label = new Int32Array(mask.length);
    const stack = new Int32Array(mask.length);
    let best: { start: number; size: number; id: number } = { start: -1, size: 0, id: 0 };
    let id = 0;
    for (let start = 0; start < mask.length; start++) {
        if (!mask[start] || label[start]) continue;
        id++;
        let size = 0;
        let top = 0;
        stack[top++] = start;
        label[start] = id;
        while (top) {
            const i = stack[--top];
            size++;
            const x = i % width;
            const neighbours = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width];
            for (const n of neighbours) {
                if (n < 0 || n >= mask.length || !mask[n] || label[n]) continue;
                label[n] = id;
                stack[top++] = n;
            }
        }
        if (size > best.size) best = { start, size, id };
    }
    const pixels = new Int32Array(best.size);
    let k = 0;
    for (let i = 0; i < label.length && best.size; i++) if (label[i] === best.id) pixels[k++] = i;
    return { pixels, size: best.size };
}

/** Quatre points extrêmes selon deux directions (diagonales, ou axes pour une feuille tournée de 45°). */
function extremes(pixels: Int32Array, width: number, diagonal: boolean): Point[] {
    const best = [Infinity, -Infinity, Infinity, -Infinity];
    const points: Point[] = [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 }
    ];
    for (const i of pixels) {
        const x = i % width;
        const y = (i - x) / width;
        const u = diagonal ? x + y : x;
        const v = diagonal ? x - y : y;
        if (u < best[0]) [best[0], points[0]] = [u, { x, y }];
        if (u > best[1]) [best[1], points[1]] = [u, { x, y }];
        if (v < best[2]) [best[2], points[2]] = [v, { x, y }];
        if (v > best[3]) [best[3], points[3]] = [v, { x, y }];
    }
    return points;
}

/**
 * Coins du document sur une image en niveaux de gris (déjà réduite, voir `DETECT_LONG_SIDE`), en pixels de cette
 * image ; `null` si aucune feuille ne se détache.
 */
export function detectDocument(gray: ArrayLike<number>, width: number, height: number): Quad | null {
    if (width < 8 || height < 8 || gray.length !== width * height) return null;
    const threshold = otsuThreshold(gray);
    // Côté du seuil où se trouve la feuille : celui qui touche le moins les bords de la photo.
    let brightBorder = 0;
    let border = 0;
    for (let x = 0; x < width; x++)
        for (const y of [0, height - 1]) {
            border++;
            if (gray[y * width + x] > threshold) brightBorder++;
        }
    for (let y = 1; y < height - 1; y++)
        for (const x of [0, width - 1]) {
            border++;
            if (gray[y * width + x] > threshold) brightBorder++;
        }
    const documentIsBright = brightBorder / border < 0.5;
    const mask = new Uint8Array(width * height);
    for (let i = 0; i < mask.length; i++) mask[i] = gray[i] > threshold === documentIsBright ? 1 : 0;

    const { pixels, size } = largestComponent(mask, width);
    const imageArea = width * height;
    if (size < imageArea * MIN_AREA_RATIO) return null;

    const candidates = [extremes(pixels, width, true), extremes(pixels, width, false)].map((points) => orderQuad(points));
    const quad = candidates.reduce((a, b) => (polygonArea(b) > polygonArea(a) ? b : a));
    const area = polygonArea(quad);
    if (area < imageArea * MIN_AREA_RATIO || area > imageArea * MAX_AREA_RATIO) return null;
    if (size / area < MIN_FILL_RATIO) return null;
    const gap = Math.min(width, height) * MIN_CORNER_GAP;
    for (let i = 0; i < 4; i++)
        for (let j = i + 1; j < 4; j++) if (Math.hypot(quad[i].x - quad[j].x, quad[i].y - quad[j].y) < gap) return null;
    return quad;
}

/** Cadre entier de l'image, quand aucun bord n'est trouvé. */
export function fullQuad(width: number, height: number): Quad {
    return [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: height },
        { x: 0, y: height }
    ];
}

/** Coins passés d'une image à une autre de taille différente. */
export function scaleQuad(quad: Quad, factor: number): Quad {
    return quad.map((p) => ({ x: p.x * factor, y: p.y * factor })) as Quad;
}

export interface RgbaSource {
    width: number;
    height: number;
    data: Uint8ClampedArray;
}

/** Image réduite en niveaux de gris (moyenne de chaque bloc), et son facteur (1 px réduit = 1 / `factor` px source). */
export function downscaleGray(
    image: RgbaSource,
    longSide = DETECT_LONG_SIDE
): { gray: Uint8Array; width: number; height: number; factor: number } {
    const factor = Math.min(1, longSide / Math.max(image.width, image.height, 1));
    const width = Math.max(1, Math.round(image.width * factor));
    const height = Math.max(1, Math.round(image.height * factor));
    const gray = new Uint8Array(width * height);
    const stepX = image.width / width;
    const stepY = image.height / height;
    for (let y = 0; y < height; y++) {
        const y0 = Math.floor(y * stepY);
        const y1 = Math.max(y0 + 1, Math.floor((y + 1) * stepY));
        for (let x = 0; x < width; x++) {
            const x0 = Math.floor(x * stepX);
            const x1 = Math.max(x0 + 1, Math.floor((x + 1) * stepX));
            let sum = 0;
            let count = 0;
            for (let sy = y0; sy < y1; sy++)
                for (let sx = x0; sx < x1; sx++) {
                    const i = (sy * image.width + sx) * 4;
                    sum += 0.299 * image.data[i] + 0.587 * image.data[i + 1] + 0.114 * image.data[i + 2];
                    count++;
                }
            gray[y * width + x] = Math.round(sum / count);
        }
    }
    return { gray, width, height, factor };
}

/** Coins du document sur une image en couleur, en pixels de cette image ; `null` si aucune feuille ne se détache. */
export function detectInImage(image: RgbaSource): Quad | null {
    const small = downscaleGray(image);
    const quad = detectDocument(small.gray, small.width, small.height);
    return quad && scaleQuad(quad, 1 / small.factor);
}
