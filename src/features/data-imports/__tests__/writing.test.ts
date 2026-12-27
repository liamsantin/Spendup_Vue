import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';

vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import { useAuthStore } from '@/features/auth';
import { fieldsOf } from '@/features/data-imports/definitions';
import type { KnownData } from '@/features/data-imports/definitions/world';
import { loadKnownData } from '@/features/data-imports/load';
import { dataRows, detectMapping } from '@/features/data-imports/mapping';
import { buildPlan } from '@/features/data-imports/plan';
import { readDataFile } from '@/features/data-imports/reading/read-file';
import { DATA_TYPES, ELEMENT_TYPES } from '@/features/data-imports/types';
import { joinList, splitList } from '@/features/data-imports/values';
import { blankCsv, blankWorkbook, exportWorkbook, isHelpSheet } from '@/features/data-imports/writing/files';
import { buildWorkbook } from '@/features/data-imports/writing/workbook';
import { resetDemoDb } from '@/features/demo/db';
import { markDemoSession } from '@/features/demo/session';
import { VAULT_PREFIX } from '@/features/vault/types';
import { knownData, NO_CHOICES } from '@/features/data-imports/__tests__/known-data';

const LOCALES = ['fr', 'en', 'de-CH', 'it-CH'];

function asFile(name: string, content: Uint8Array | string) {
    const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
    return { name, size: bytes.length, arrayBuffer: () => Promise.resolve(bytes.slice().buffer as ArrayBuffer) };
}

describe('classeur', () => {
    it('textes, nombres et dates se relisent tels quels', async () => {
        const bytes = buildWorkbook([
            {
                name: 'Reçus / 2026 : essais',
                columns: [
                    { header: 'Nom', width: 20, kind: 'text' },
                    { header: 'Montant', width: 12, kind: 'number' },
                    { header: 'Date', width: 12, kind: 'date', choices: ['Oui', 'Non & <plus> "tard"'] }
                ],
                rows: [
                    ['=1+1 <Café> & "Cie"', '-49.90', '2026-02-28'],
                    ['0042', '', '1900-03-01']
                ]
            }
        ]);
        const { tables } = await readDataFile(asFile('essai.xlsx', bytes));
        expect(tables.map((table) => table.name)).toEqual(['Reçus   2026   essais']);
        expect(tables[0].rows.map((row) => row.cells)).toEqual([
            ['Nom', 'Montant', 'Date'],
            ['=1+1 <Café> & "Cie"', '-49.9', '2026-02-28'],
            ['0042', null, '1900-03-01']
        ]);
    });

    it('un nom qui contient un séparateur reste entier dans une liste', () => {
        const names = ['Frais, divers', 'Loyer', 'A;B'];
        expect(joinList(names)).toBe('"Frais, divers", Loyer, "A;B"');
        expect(splitList(joinList(names))).toEqual(names);
        expect(splitList('Loyer; Repas | Loyer')).toEqual(['Loyer', 'Repas']);
    });
});

describe.each(LOCALES)('fichiers à remplir (%s)', (locale) => {
    it('chaque feuille est reconnue, avec toutes ses colonnes', async () => {
        const { tables } = await readDataFile(
            asFile(
                'vide.xlsx',
                blankWorkbook(locale, (key) => key)
            )
        );
        const [help, ...sheets] = tables;
        expect(isHelpSheet(help.name)).toBe(true);
        expect(sheets.map((sheet) => detectMapping(sheet).type)).toEqual([...DATA_TYPES]);
        for (const sheet of sheets) {
            const mapping = detectMapping(sheet);
            expect(Object.keys(mapping.columns), sheet.name).toEqual(fieldsOf(mapping.type!).map((field) => field.key));
            expect(dataRows(sheet, mapping)).toEqual([]);
        }
    });

    it.each(DATA_TYPES)('CSV vide « %s » : toutes ses colonnes sont reconnues', async (type) => {
        const { tables } = await readDataFile(asFile('vide.csv', blankCsv(type, locale)));
        const mapping = detectMapping({ ...tables[0], name: '' });
        // Sans nom de feuille, deux types aux mêmes colonnes ne se distinguent pas : seul l'un des deux est proposé.
        expect(Object.keys(mapping.columns).length).toBe(tables[0].rows[0].cells.length);
    });
});

describe('export de ses données', () => {
    let known: KnownData;

    beforeAll(() => {
        vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    });

    beforeEach(async () => {
        createTestPinia();
        resetDemoDb();
        markDemoSession();
        useAuthStore().enterDemo();
        known = await loadKnownData();
    });

    it.each(LOCALES)('relu par l’import, il ne change rien (%s)', async (locale) => {
        const { bytes, unreadable } = exportWorkbook(known, locale);
        expect(unreadable).toBe(0);
        const { tables } = await readDataFile(asFile('spendup.xlsx', bytes));
        const sources = tables.map((table) => ({ table, mapping: detectMapping(table) }));
        const plan = buildPlan(sources, known, { ...NO_CHOICES, policy: 'overwrite' });
        const changed = plan.lines
            .filter((line) => line.status !== 'present' || line.issues.length)
            .map(({ type, title, status, issues, changes }) => ({ type, title, status, issues, changes }));
        expect(changed).toEqual([]);
        expect(plan.operations).toEqual([]);
        expect(new Set(plan.lines.map((line) => line.type))).toEqual(new Set(ELEMENT_TYPES.filter((type) => known[type].length)));
    });

    it('relu dans un compte vide, il recrée tout', async () => {
        const { tables } = await readDataFile(asFile('spendup.xlsx', exportWorkbook(known, 'fr').bytes));
        const sources = tables.map((table) => ({ table, mapping: detectMapping(table) }));
        const empty = knownData({ category: [], tag: [], account: [], paymentMethod: [], banks: new Map() });
        const plan = buildPlan(sources, { ...empty, today: known.today }, NO_CHOICES);
        const refused = plan.lines
            .filter((line) => line.status !== 'new' || line.issues.length)
            .map(({ type, title, status, issues }) => ({ type, title, status, issues }));
        expect(refused).toEqual([]);
        expect(plan.operations).toHaveLength(plan.lines.length);
    });

    it('un champ du Coffre illisible est laissé vide et compté', async () => {
        const account = { ...knownData().account[0], iban: `${VAULT_PREFIX}aaaa` };
        const { bytes, unreadable } = exportWorkbook(knownData({ account: [account] }), 'fr');
        expect(unreadable).toBe(1);
        const { tables } = await readDataFile(asFile('spendup.xlsx', bytes));
        const accounts = tables.find((table) => table.name === 'Comptes');
        expect(accounts?.rows[1].cells.some((cell) => cell?.startsWith(VAULT_PREFIX))).toBe(false);
    });
});
