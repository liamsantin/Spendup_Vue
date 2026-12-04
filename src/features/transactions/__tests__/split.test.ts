import { describe, expect, it } from 'vitest';
import { buildSplitPayload, draftRows, parseSplitAmount, splitRemaining, type SplitDraftRow } from '@/features/transactions/split';

const row = (categoryPublicId: string, amount: string, note = ''): SplitDraftRow => ({ categoryPublicId, amount, note });

describe('ventilation d’une dépense', () => {
    it('lit les montants saisis à la suisse ou à la française', () => {
        expect(parseSplitAmount('12.5')).toBe(12.5);
        expect(parseSplitAmount('12,50')).toBe(12.5);
        expect(parseSplitAmount("1'234.05")).toBe(1234.05);
        expect(parseSplitAmount('1 234')).toBe(1234);
        expect(parseSplitAmount('')).toBeNull();
        expect(parseSplitAmount('-3')).toBeNull();
        expect(parseSplitAmount('1.234')).toBeNull();
    });

    it('calcule le reste au centime, sans erreur d’arrondi', () => {
        expect(splitRemaining(100, [row('a', '33.33'), row('b', '33.33')])).toBe(33.34);
        expect(splitRemaining(-0.3, [row('a', '0.1'), row('b', '0.2')])).toBe(0);
        expect(splitRemaining(50, [row('a', 'x'), row('b', '')])).toBe(50);
    });

    it('part de la ventilation existante, sinon de la catégorie actuelle et d’une ligne vide', () => {
        expect(draftRows([{ categoryPublicId: 'a', amount: 30, note: null }], 'z')).toEqual([row('a', '30.00')]);
        expect(draftRows([], 'z')).toEqual([row('z', ''), row('', '')]);
        expect(draftRows(undefined, null)).toEqual([row('', ''), row('', '')]);
    });

    it('construit la requête : parts complètes, précision rognée, somme exacte', () => {
        expect(buildSplitPayload(100, [row('a', '70'), row('b', '30,00', '  ordonnance ')])).toEqual({
            ok: true,
            payload: {
                parts: [
                    { categoryPublicId: 'a', amount: 70, note: null },
                    { categoryPublicId: 'b', amount: 30, note: 'ordonnance' }
                ]
            }
        });
    });

    it('signale la première erreur et sa ligne', () => {
        expect(buildSplitPayload(100, [row('a', '100')])).toEqual({ ok: false, code: 'tooFew' });
        expect(
            buildSplitPayload(
                100,
                Array.from({ length: 11 }, () => row('a', '1'))
            )
        ).toEqual({ ok: false, code: 'tooMany' });
        expect(buildSplitPayload(100, [row('a', '50'), row('', '50')])).toEqual({ ok: false, code: 'category', row: 1 });
        expect(buildSplitPayload(100, [row('a', '0'), row('b', '100')])).toEqual({ ok: false, code: 'amount', row: 0 });
        expect(buildSplitPayload(100, [row('a', '50', 'x'.repeat(101)), row('b', '50')])).toEqual({ ok: false, code: 'note', row: 0 });
        expect(buildSplitPayload(100, [row('a', '50'), row('b', '40')])).toEqual({ ok: false, code: 'sum' });
    });
});
