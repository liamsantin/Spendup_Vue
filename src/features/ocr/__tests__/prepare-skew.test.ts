import { describe, expect, it } from 'vitest';
import { estimateSkewDegrees } from '@/features/ocr/prepare';

/** Page blanche avec des lignes de « texte » (traits de 3 px) inclinées de `degrees`, lignes descendant vers la droite. */
function page(width: number, height: number, degrees: number): Uint8Array {
    const luma = new Uint8Array(width * height).fill(255);
    const slope = Math.tan((degrees * Math.PI) / 180);
    for (let base = 60; base < height - 60; base += 40) {
        for (let x = 40; x < width - 40; x++) {
            if (x % 9 === 0) continue; // espaces entre les « lettres »
            const y0 = Math.round(base + x * slope);
            for (let dy = 0; dy < 3; dy++) {
                const y = y0 + dy;
                if (y >= 0 && y < height) luma[y * width + x] = 0;
            }
        }
    }
    return luma;
}

describe('redressement des scans penchés (lot 4, phase 4)', () => {
    it('retrouve l’inclinaison des lignes à 0,2° près, dans les deux sens', () => {
        expect(Math.abs(estimateSkewDegrees(page(600, 800, 2.5), 600, 800) - 2.5)).toBeLessThanOrEqual(0.2);
        expect(Math.abs(estimateSkewDegrees(page(600, 800, -3.2), 600, 800) + 3.2)).toBeLessThanOrEqual(0.2);
    });

    it('page droite ou sans encre : aucune correction', () => {
        expect(estimateSkewDegrees(page(600, 800, 0), 600, 800)).toBe(0);
        expect(estimateSkewDegrees(new Uint8Array(600 * 800).fill(255), 600, 800)).toBe(0);
    });

    it('grande image : échantillonnée, même résultat', () => {
        expect(Math.abs(estimateSkewDegrees(page(2400, 3200, 1.6), 2400, 3200) - 1.6)).toBeLessThanOrEqual(0.3);
    });
});
