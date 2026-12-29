import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';

/** Recherche globale sur les données de démo : mêmes règles que `GET /api/search`. */
vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import { demoDb, resetDemoDb } from '@/features/demo/db';
import { searchApi } from '@/features/search/api';
import { searchItemPath } from '@/features/search/destinations';
import { loadDeviceEntries, searchDeviceEntries, type DeviceSearchEntry } from '@/features/search/device-search';
import type { SearchType } from '@/features/search/types';
import { transactionsApi } from '@/features/transactions/api';

beforeEach(() => {
    createTestPinia();
    resetDemoDb();
});

async function find(q: string, type: SearchType) {
    const { groups } = await searchApi.search({ q, type, limit: 20 });
    return groups[0]?.items ?? [];
}

describe('recherche groupée (démo)', () => {
    it('chaque mot compte, sans casse ni accents, dans l’ordre des types', async () => {
        const account = demoDb().accounts[0];
        const { groups } = await searchApi.search({ q: account.name.toUpperCase() });
        expect(groups.map((group) => group.type)).toContain('accounts');
        expect((await find(`${account.name} introuvable`, 'accounts')).length).toBe(0);
    });

    it('un montant ou une date trouvent les mêmes transactions que la liste', async () => {
        const [first, second] = demoDb().transactions;
        Object.assign(first, { label: 'Pain', amount: 45.5, operationDate: '2026-03-12' });
        Object.assign(second, { label: 'Lait', amount: 45.9, operationDate: '2026-04-12' });
        for (const [q, label] of [
            ['45,50 12.03.2026', 'Pain'],
            ['45 04.2026', 'Lait']
        ]) {
            expect(
                (await find(q, 'transactions')).map((item) => item.title),
                q
            ).toEqual([label]);
            expect(
                (await transactionsApi.list({ search: q })).items.map((item) => item.label),
                q
            ).toEqual([label]);
        }
    });

    it('page par page pour un seul type', async () => {
        const [seed] = demoDb().transactions;
        demoDb().transactions = Array.from({ length: 45 }, (_, i) => ({ ...seed, publicId: `T${i}`, label: `Zinc ${i}` }));
        const all = new Set<string>();
        for (let page = 1; ; page += 1) {
            const { groups } = await searchApi.search({ q: 'zinc', type: 'transactions', limit: 20, page });
            groups[0]?.items.forEach((item) => all.add(item.publicId));
            if (!groups[0]?.hasMore) break;
        }
        expect(all.size).toBe(45);
    });
});

describe('recherche sur l’appareil', () => {
    it('l’IBAN d’un compte est trouvé, avec ou sans espaces', async () => {
        demoDb().accounts[0].iban = 'CH9300762011623852957';
        const entries = await loadDeviceEntries();
        for (const q of ['CH9300762011623852957', 'ch93 0076 2011']) {
            expect(searchDeviceEntries(entries, q).map((hit) => hit.item.publicId)).toEqual([demoDb().accounts[0].publicId]);
        }
    });

    it('le texte d’un document complète son nom, et le résultat le dit', () => {
        const entry: DeviceSearchEntry = {
            type: 'files',
            item: { publicId: 'F1', title: 'Facture.pdf' },
            folded: 'facture.pdf',
            foldedContent: 'garage dupont vidange'
        };
        expect(searchDeviceEntries([entry], 'facture')).toMatchObject([{ inContent: false }]);
        expect(searchDeviceEntries([entry], 'facture vidange')).toMatchObject([{ inContent: true }]);
        expect(searchDeviceEntries([{ ...entry, foldedContent: null }], 'vidange')).toEqual([]);
        expect(searchDeviceEntries([entry], '  ')).toEqual([]);
    });
});

describe('page ouverte par un résultat', () => {
    it('fiche, transaction, ou transactions d’une catégorie', () => {
        const path = (type: SearchType, kind: string | null = null) => searchItemPath(type, { publicId: 'A/1', kind });
        expect(path('accounts')).toBe('/app/finances/comptes/A%2F1');
        expect(path('transactions')).toBe('/app/finances/transactions?transaction=A%2F1');
        expect(path('categories')).toBe('/app/finances/transactions?category=A%2F1');
        expect(path('recurring', 'income')).toBe('/app/finances/recurrences/revenus/A%2F1');
        expect(path('recurring', 'expense')).toBe('/app/finances/recurrences/charges/A%2F1');
        expect(path('events')).toBe('/app/calendrier?event=A%2F1');
    });
});
