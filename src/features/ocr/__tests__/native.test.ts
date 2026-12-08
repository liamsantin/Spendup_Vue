import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OcrSession } from '@/features/ocr/engine';
import { withFallback } from '@/features/ocr/engine';
import {
    fitRatio,
    grayBytes,
    NATIVE_CONFIDENCE,
    nativeLanguageFor,
    openNativeOcrSession,
    resetNativeOcrInfo,
    type NativeOcrDeps
} from '@/features/ocr/native';

function deps(overrides: Partial<NativeOcrDeps> = {}): NativeOcrDeps & { call: ReturnType<typeof vi.fn> } {
    const call = vi.fn(async (command: string) => {
        if (command === 'ocr_native_info') return { languages: ['de-DE', 'fr-FR', 'fr-CH'], maxImageDimension: 1000 };
        return {
            text: 'Item 12.50',
            words: [
                { text: 'Item', x0: 10, y0: 20, x1: 50, y1: 40 },
                { text: ' ', x0: 0, y0: 0, x1: 1, y1: 1 }
            ]
        };
    });
    return {
        call: call as unknown as NativeOcrDeps['call'] & ReturnType<typeof vi.fn>,
        pixels: async () => ({ width: 1000, height: 500, data: new Uint8Array(500_000), ratio: 0.5 }),
        desktop: () => true,
        ...overrides
    } as NativeOcrDeps & { call: ReturnType<typeof vi.fn> };
}

describe('moteur de lecture du système sur le bureau (lot 4, phase 8)', () => {
    beforeEach(() => resetNativeOcrInfo());

    it('langue installée : variante suisse en premier, sinon la première, sinon aucune', () => {
        expect(nativeLanguageFor('fra', ['de-DE', 'fr-FR', 'fr-CH'])).toBe('fr-CH');
        expect(nativeLanguageFor('deu', ['de-DE', 'fr-FR'])).toBe('de-DE');
        expect(nativeLanguageFor('eng', ['en'])).toBe('en');
        expect(nativeLanguageFor('ita', ['de-DE', 'fr-FR'])).toBeNull();
        expect(nativeLanguageFor('fra', ['fy-NL'])).toBeNull();
    });

    it('image réduite au côté maximal du moteur, pixels en luminance', () => {
        expect(fitRatio(4000, 2000, 1000)).toBe(0.25);
        expect(fitRatio(800, 600, 1000)).toBe(1);
        expect(fitRatio(800, 600, 0)).toBe(1);
        expect(Array.from(grayBytes(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255])))).toEqual([255, 0, 76]);
    });

    it('lit par la commande native : pixels gris, langue et taille en en-têtes, boîtes ramenées à l’image donnée', async () => {
        const d = deps();
        const session = await openNativeOcrSession('fra', d);
        const result = await session!.read(new Blob(['x']));
        const [command, body, options] = d.call.mock.calls[1];
        expect(command).toBe('ocr_native_read');
        expect(body).toBeInstanceOf(Uint8Array);
        expect(options).toEqual({ headers: { 'x-ocr-language': 'fr-CH', 'x-ocr-width': '1000', 'x-ocr-height': '500' } });
        expect(result.words).toEqual([{ text: 'Item', confidence: NATIVE_CONFIDENCE, x0: 20, y0: 40, x1: 100, y1: 80 }]);
        await openNativeOcrSession('deu', d);
        expect(d.call.mock.calls.filter((call) => call[0] === 'ocr_native_info')).toHaveLength(1);
    });

    it('hors du bureau, langue absente ou commande en échec : pas de session (tesseract.js reste)', async () => {
        expect(await openNativeOcrSession('fra', deps({ desktop: () => false }))).toBeNull();
        expect(await openNativeOcrSession('ita', deps())).toBeNull();
        resetNativeOcrInfo();
        const failing = deps();
        failing.call.mockRejectedValue(new Error('commande inconnue'));
        expect(await openNativeOcrSession('fra', failing)).toBeNull();
    });

    it('un échec du moteur du système bascule sur le second moteur, une seule fois', async () => {
        const words = { text: 'ok', words: [] };
        const primary: OcrSession = {
            read: vi.fn().mockRejectedValue(new Error('LANGUAGE_UNAVAILABLE')),
            close: vi.fn(async () => undefined)
        };
        const secondary: OcrSession = { read: vi.fn().mockResolvedValue(words), close: vi.fn(async () => undefined) };
        const fallback = vi.fn(async () => secondary);
        const session = withFallback(primary, 'fra', fallback);
        expect(await session.read(new Blob(['a']))).toBe(words);
        expect(await session.read(new Blob(['b']))).toBe(words);
        expect(fallback).toHaveBeenCalledTimes(1);
        expect(primary.close).toHaveBeenCalled();
        expect(primary.read).toHaveBeenCalledTimes(1);
        await session.close();
        expect(secondary.close).toHaveBeenCalled();

        vi.mocked(secondary.read).mockRejectedValue(new Error('moteur absent'));
        const twice = withFallback({ ...primary, read: vi.fn().mockRejectedValue(new Error('x')) }, 'fra', async () => secondary);
        await expect(twice.read(new Blob(['c']))).rejects.toThrow('moteur absent');
    });
});
