import { describe, expect, it } from 'vitest';
import { buildDemoAccountExport } from '@/features/demo/account-export';
import { demoDb } from '@/features/demo/db';
import { buildAccountExportZip } from '@/features/user-settings/account-export/bundle';

describe('export de compte en mode démo', () => {
    it('reprend la base démo, transactions sous leur nom de table, sans contenu binaire', () => {
        const data = buildDemoAccountExport(new Date('2026-12-03T10:00:00Z'));

        expect(data.format).toBe('account-export');
        expect(data.generatedAt).toBe('2026-12-03T10:00:00.000Z');
        expect(data.user).toBeTruthy();
        expect(data.tables.financial_transaction).toHaveLength(demoDb().transactions.length);
        expect(data.tables.transactions).toBeUndefined();
        expect(data.tables.fileBlobs).toBeUndefined();
        expect(data.tables.importFiles).toBeUndefined();
        expect(JSON.stringify(data)).not.toContain('enc:v1:');
    });

    it('produit une archive', () => {
        const zip = buildAccountExportZip(buildDemoAccountExport(), { readme: 'démo' });
        expect(zip.length).toBeGreaterThan(100);
    });
});
