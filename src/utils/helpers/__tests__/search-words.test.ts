import { describe, expect, it } from 'vitest';
import { matchesSearchWords, searchWords, type SearchTarget } from '@/utils/helpers/search-words';

const TODAY = '2026-12-25';
const found = (query: string, target: Partial<SearchTarget>) => matchesSearchWords({ text: '', ...target }, searchWords(query, TODAY));

describe('mots de recherche', () => {
    it.each([
        ['45', 45.99, true],
        ['45', 46, false],
        ['45', 145, false],
        ['45,5', 45.59, true],
        ['45.50', -45.5, true],
        ['45.50', 45.51, false],
        ["1'250", 1250.4, true]
    ])('montant « %s » et %d : %s', (query, amount, expected) => expect(found(query, { amount })).toBe(expected));

    it.each([
        ['2026', '2026-03-12', true],
        ['2026-03', '2026-03-12', true],
        ['03.2026', '2026-03-12', true],
        ['12.03.2026', '2026-03-12', true],
        ['12.3.2026', '2026-03-12', true],
        ['12.03', '2026-03-12', true],
        ['12.03', '2025-03-12', false],
        ['31.12', '2025-12-31', true],
        ['31.12', '2026-12-31', false],
        ['5.5', '2026-05-05', false],
        ['31.02.2026', '2026-03-03', false],
        ['13.2026', '2026-01-01', false]
    ])('date « %s » et %s : %s', (query, date, expected) => expect(found(query, { dates: [date] })).toBe(expected));

    it('ce qui est à venir répond aussi à sa prochaine date', () => {
        expect(found('31.12', { dates: ['2026-12-31'], upcoming: true })).toBe(true);
    });

    it('chaque mot compte, où qu’il se trouve', () => {
        const target = { text: 'Migros Épicerie', amount: 45.5, dates: ['2026-03-12'] };
        expect(found('epicerie 45 12.03', target)).toBe(true);
        expect(found('epicerie 46', target)).toBe(false);
    });
});
