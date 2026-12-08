import { describe, expect, it } from 'vitest';
import { detectDocument, fullQuad, orderQuad, otsuThreshold, polygonArea, type Point, type Quad } from '@/features/ocr/capture/edges';
import { applyHomography, homography, pageSize, warpQuad } from '@/features/ocr/capture/warp';
import { jpegPagesPdf } from '@/features/ocr/capture/pdf';

/** Image grise : fond `background`, quadrilatère `quad` rempli de `paper`, quelques lignes sombres dedans. */
function photo(width: number, height: number, quad: Quad, background = 60, paper = 230): Uint8Array {
    const gray = new Uint8Array(width * height).fill(background);
    const inside = (x: number, y: number) =>
        quad.every((a, i) => {
            const b = quad[(i + 1) % 4];
            return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0;
        });
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) if (inside(x, y)) gray[y * width + x] = y % 12 === 0 && x % 5 ? 40 : paper;
    return gray;
}

const near = (a: Point, b: Point, tolerance: number) => Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;

describe('prise de vue guidée (lot 4, phase 8)', () => {
    it('seuil d’Otsu entre fond et feuille, aire et ordre des coins', () => {
        const threshold = otsuThreshold([...new Array(50).fill(50), ...new Array(50).fill(200)]);
        expect(threshold).toBeGreaterThanOrEqual(50);
        expect(threshold).toBeLessThan(200);
        expect(polygonArea(fullQuad(10, 4))).toBe(40);
        const quad = orderQuad([
            { x: 9, y: 9 },
            { x: 0, y: 0 },
            { x: 0, y: 9 },
            { x: 9, y: 0 }
        ]);
        expect(quad).toEqual([
            { x: 0, y: 0 },
            { x: 9, y: 0 },
            { x: 9, y: 9 },
            { x: 0, y: 9 }
        ]);
    });

    it('trouve les coins d’une feuille claire posée de travers sur un fond sombre', () => {
        const quad: Quad = [
            { x: 70, y: 30 },
            { x: 250, y: 50 },
            { x: 230, y: 220 },
            { x: 50, y: 200 }
        ];
        const found = detectDocument(photo(320, 240, quad), 320, 240);
        expect(found).not.toBeNull();
        found!.forEach((corner, i) => expect(near(corner, quad[i], 3)).toBe(true));
    });

    it('feuille tournée d’environ 45° et feuille sombre sur fond clair', () => {
        const diamond: Quad = [
            { x: 160, y: 20 },
            { x: 290, y: 120 },
            { x: 160, y: 220 },
            { x: 30, y: 120 }
        ];
        const found = detectDocument(photo(320, 240, diamond), 320, 240);
        expect(found).not.toBeNull();
        for (const corner of diamond) expect(found!.some((c) => near(c, corner, 4))).toBe(true);

        const dark: Quad = [
            { x: 40, y: 40 },
            { x: 280, y: 40 },
            { x: 280, y: 200 },
            { x: 40, y: 200 }
        ];
        expect(detectDocument(photo(320, 240, dark, 240, 90), 320, 240)).not.toBeNull();
    });

    it('rien de net : image uniforme, feuille minuscule ou forme qui n’est pas une feuille → aucun coin', () => {
        expect(detectDocument(new Uint8Array(320 * 240).fill(200), 320, 240)).toBeNull();
        const tiny: Quad = [
            { x: 10, y: 10 },
            { x: 40, y: 10 },
            { x: 40, y: 40 },
            { x: 10, y: 40 }
        ];
        expect(detectDocument(photo(320, 240, tiny), 320, 240)).toBeNull();
        const triangle = photo(320, 240, [
            { x: 20, y: 20 },
            { x: 300, y: 20 },
            { x: 20, y: 220 },
            { x: 20, y: 220 }
        ]);
        expect(detectDocument(triangle, 320, 240)).toBeNull();
        expect(detectDocument(new Uint8Array(10), 5, 2)).toBeNull();
    });

    it('homographie : les quatre coins tombent juste, la page garde les côtés les plus longs', () => {
        const from: Point[] = fullQuad(100, 50);
        const to: Point[] = [
            { x: 10, y: 5 },
            { x: 120, y: 15 },
            { x: 110, y: 70 },
            { x: 0, y: 60 }
        ];
        const h = homography(from, to);
        from.forEach((p, i) => expect(near(applyHomography(h, p), to[i], 1e-6)).toBe(true));
        expect(pageSize(to as Quad)).toEqual({ width: 110, height: 56 });
        expect(pageSize(fullQuad(7000, 5000))).toEqual({ width: 3500, height: 2500 });
        expect(() => homography(from, [to[0], to[0], to[0], to[0]])).toThrow();
    });

    it('recadrage : la zone choisie devient la page, en couleur', () => {
        // Image 4 × 4 : moitié gauche rouge, moitié droite bleue ; on recadre la moitié droite.
        const data = new Uint8ClampedArray(4 * 4 * 4);
        for (let i = 0; i < 16; i++) data.set(i % 4 < 2 ? [255, 0, 0, 255] : [0, 0, 255, 255], i * 4);
        const quad: Quad = [
            { x: 2, y: 0 },
            { x: 3, y: 0 },
            { x: 3, y: 3 },
            { x: 2, y: 3 }
        ];
        const page = warpQuad({ width: 4, height: 4, data }, quad, { width: 2, height: 4 });
        expect(page.width).toBe(2);
        for (let i = 0; i < 8; i++) expect(Array.from(page.data.slice(i * 4, i * 4 + 4))).toEqual([0, 0, 255, 255]);
    });

    it('PDF des pages : une image JPEG par page, table des objets exacte', () => {
        const jpeg = (n: number) => new Uint8Array([0xff, 0xd8, n, 0xff, 0xd9]);
        const pdf = jpegPagesPdf([
            { jpeg: jpeg(1), width: 2480, height: 3508 },
            { jpeg: jpeg(2), width: 1200, height: 800 }
        ]);
        const text = new TextDecoder('latin1').decode(pdf);
        expect(text.startsWith('%PDF-1.4')).toBe(true);
        expect(text).toContain('/Count 2');
        expect(text.match(/\/Filter \/DCTDecode/g)).toHaveLength(2);
        expect(text).toContain('/MediaBox [0 0 595.2 841.92]');
        const xref = Number(text.match(/startxref\n(\d+)/)![1]);
        expect(text.slice(xref, xref + 4)).toBe('xref');
        const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
        expect(offsets).toHaveLength(8);
        offsets.forEach((offset, i) => expect(text.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true));
        expect(() => jpegPagesPdf([])).toThrow();
    });
});
