import { describe, expect, it } from 'vitest';
import { isStructuredSuggestion, readWithoutStructuredOverlap } from '@/features/tax/source-priority';
import type { TaxSuggestion } from '@/features/tax/types';

const item = (code: string, competence: TaxSuggestion['competence'], extra: Partial<TaxSuggestion> = {}): TaxSuggestion =>
    ({ code, label: code, person: '1', competence, amount: 100, currency: 'CHF', originLabel: '', ...extra }) as TaxSuggestion;

describe('priorité source structurée > lecture de PDF (impôts, phase 5)', () => {
    it('une lecture est mise de côté quand le relevé eCH-0196 propose la même case', () => {
        const read = [item('asset.cashAndSecurities', 'both'), item('income.salary', 'both')];
        const suggestions = [
            item('asset.cashAndSecurities', 'both', { source: 'statement', person: '1+2' }),
            item('income.salary', 'both', { source: 'recurringIncome' })
        ];
        expect(readWithoutStructuredOverlap(read, suggestions).map((r) => r.code)).toEqual(['income.salary']);
        expect(isStructuredSuggestion(suggestions[0]!)).toBe(true);
        expect(isStructuredSuggestion(suggestions[1]!)).toBe(false);
        expect(isStructuredSuggestion(read[0]!)).toBe(false);
    });
});
