import { describe, expect, it } from 'vitest';
import { ocrLanguageFor, ocrPaths, ocrWorkerOptions } from '@/features/files/ocr/ocr-engine';
import { useReceiptReading } from '@/features/files/ocr/useReceiptReading';

describe('OCR sur l’appareil', () => {
    it('worker, moteur et modèles viennent de l’origine de la page, jamais d’un CDN', () => {
        for (const [base, page] of [
            ['/', 'https://app.spendup.ch/app/transactions'],
            ['/app/', 'https://spendup.ch/app/x'],
            ['/', 'http://tauri.localhost/index.html']
        ]) {
            const options = ocrWorkerOptions(ocrPaths(base, page));
            const origin = new URL(page).origin;
            for (const path of [options.workerPath, options.corePath, options.langPath]) {
                expect(new URL(path).origin).toBe(origin);
                expect(path).not.toMatch(/jsdelivr|unpkg|cdn|tessdata/i);
            }
            expect(options.workerBlobURL).toBe(false);
            expect(options.gzip).toBe(false);
            expect(options.cacheMethod).toBe('none');
        }
        expect(ocrPaths('/', 'https://spendup.ch/').langPath).toBe('https://spendup.ch/ocr/lang');
    });

    it('choisit le modèle de la langue de l’interface', () => {
        expect(ocrLanguageFor('de-CH')).toBe('deu');
        expect(ocrLanguageFor('it')).toBe('ita');
        expect(ocrLanguageFor('en')).toBe('eng');
        expect(ocrLanguageFor('fr-CH')).toBe('fra');
        expect(ocrLanguageFor(undefined)).toBe('fra');
    });

    it('propose montant et date lus ; signale une photo sans rien de lisible ou un moteur en échec', async () => {
        const image = new Blob(['x'], { type: 'image/jpeg' });
        const ok = useReceiptReading(async (_image, language) => {
            expect(language).toBe('deu');
            return 'Summe 42.10\n02.12.2026';
        });
        await ok.read(image, 'de', '2026-12-05');
        expect(ok.result.value).toEqual({ amount: 42.1, date: '2026-12-02' });
        expect(ok.reading.value).toBe(false);

        const empty = useReceiptReading(async () => 'illisible');
        await empty.read(image, 'fr', '2026-12-05');
        expect(empty.result.value).toBeNull();
        expect(empty.failed.value).toBe(true);

        const broken = useReceiptReading(async () => Promise.reject(new Error('wasm')));
        await broken.read(image, 'fr', '2026-12-05');
        expect(broken.failed.value).toBe(true);
        broken.clear();
        expect(broken.failed.value).toBe(false);
    });
});
