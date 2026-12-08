import { describe, expect, it } from 'vitest';
import { codesLocateFile, codesWasmUrl } from '@/features/ocr/codes';
import { hasTextLayer, wordsToTokens } from '@/features/ocr/document';
import { wordsOf } from '@/features/ocr/engine';
import { scaleFor, toGrayscale } from '@/features/ocr/prepare';
import { useDocumentReading } from '@/features/ocr/useDocumentReading';

describe('pages lues par OCR au format PageTokens', () => {
    it('ramène les boîtes en unités de la page, y vers le haut', () => {
        const tokens = wordsToTokens([{ text: 'Total', confidence: 91, x0: 100, y0: 200, x1: 300, y1: 240 }], 4, 842);
        expect(tokens).toEqual([{ text: 'Total', x: 25, w: 50, y: 782, h: 10, confidence: 91 }]);
    });

    it('distingue une page texte d’un scan', () => {
        expect(hasTextLayer({ page: 1, tokens: [{ text: 'Décision de taxation 2025', x: 0, w: 1, y: 0 }] })).toBe(true);
        expect(hasTextLayer({ page: 1, tokens: [{ text: ' ', x: 0, w: 1, y: 0 }] })).toBe(false);
    });

    it('aplatit la sortie de tesseract.js en mots non vides', () => {
        const word = (text: string) => ({ text, confidence: 80, bbox: { x0: 1, y0: 2, x1: 3, y1: 4 } });
        const blocks = [{ paragraphs: [{ lines: [{ words: [word('CHF'), word(' '), word('12.50')] }] }] }];
        expect(wordsOf(blocks as never).map((w) => w.text)).toEqual(['CHF', '12.50']);
        expect(wordsOf(null)).toEqual([]);
    });
});

describe('préparation de l’image', () => {
    it('agrandit une petite photo, réduit une très grande, garde une page à 300 dpi', () => {
        expect(scaleFor(500, 1000)).toBe(2);
        expect(scaleFor(100, 100)).toBe(3);
        expect(scaleFor(2480, 3508)).toBe(1);
        expect(scaleFor(6000, 8400)).toBe(0.5);
    });

    it('passe en niveaux de gris sur fond blanc', () => {
        const data = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0]);
        toGrayscale(data);
        expect([...data]).toEqual([76, 76, 76, 255, 255, 255, 255, 255]);
    });
});

describe('O1 : la lecture ne sort pas de Spend.Up', () => {
    it('le lecteur de codes charge son moteur sous ocr/codes/ de la même origine', () => {
        for (const [base, page] of [
            ['/', 'https://app.spendup.ch/app/x'],
            ['/app/', 'https://spendup.ch/app/x'],
            ['/', 'http://tauri.localhost/index.html']
        ]) {
            const url = new URL(codesWasmUrl(base, page));
            expect(url.origin).toBe(new URL(page).origin);
            expect(url.pathname).toBe(`${base}ocr/codes/zxing_reader.wasm`);
            expect(codesLocateFile(base, page)('zxing_reader.wasm', 'https://cdn.jsdelivr.net/npm/zxing-wasm/')).toBe(url.href);
        }
    });
});

describe('état d’une lecture', () => {
    it('garde la dernière lecture et ignore celle qu’elle remplace', async () => {
        let release: (value: string) => void = () => {};
        const reading = useDocumentReading<string, string>((input) =>
            input === 'lent' ? new Promise((resolve) => (release = resolve)) : Promise.resolve(input)
        );
        const slow = reading.read('lent');
        await reading.read('rapide');
        release('lent');
        await slow;
        expect(reading.result.value).toBe('rapide');
        expect(reading.reading.value).toBe(false);
    });

    it('signale un échec quand rien n’est trouvé', async () => {
        const reading = useDocumentReading<string, string>(async () => null);
        await reading.read('x');
        expect(reading.failed.value).toBe(true);
        reading.clear();
        expect(reading.failed.value).toBe(false);
    });
});
