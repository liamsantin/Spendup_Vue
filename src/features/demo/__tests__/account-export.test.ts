import { beforeEach, describe, expect, it } from 'vitest';
import { buildDemoAccountExport } from '@/features/demo/account-export';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { demoFileContent, uploadDemoFile } from '@/features/demo/files';
import { buildAccountExportZip } from '@/features/user-settings/account-export/bundle';
import { collectDocuments } from '@/features/user-settings/account-export/documents';

describe('export de compte en mode démo', () => {
    beforeEach(() => resetDemoDb());

    it('reprend la base démo, transactions sous leur nom de table, sans contenu binaire', () => {
        const data = buildDemoAccountExport(new Date('2026-12-03T10:00:00Z'));

        expect(data.format).toBe('account-export');
        expect(data.generatedAt).toBe('2026-12-03T10:00:00.000Z');
        expect(data.user).toBeTruthy();
        expect(data.tables.financial_transaction).toHaveLength(demoDb().transactions.length);
        expect(data.tables.transactions).toBeUndefined();
        expect(data.tables.fileBlobs).toBeUndefined();
        expect(data.tables.importFiles).toBeUndefined();
        expect(data.tables.files).toBeUndefined();
        expect(JSON.stringify(data)).not.toContain('enc:v1:');
    });

    it('produit une archive', () => {
        const zip = buildAccountExportZip(buildDemoAccountExport(), { readme: 'démo' });
        expect(zip.length).toBeGreaterThan(100);
    });

    it('met les PDF de la démo dans documents/', async () => {
        const uploaded = uploadDemoFile(new File(['%PDF-1.7 démo'], 'releve.pdf', { type: 'application/pdf' }));
        const data = buildDemoAccountExport();

        expect(data.tables.file?.map((row) => row.publicId)).toContain(uploaded.publicId);
        const { entries, documents } = await collectDocuments(data, async (id) => demoFileContent(id), 'Chiffré');
        expect(entries.map((entry) => entry.name)).toEqual(['documents/releve.pdf']);
        expect(documents).toEqual([{ publicId: uploaded.publicId, name: 'releve.pdf', path: 'documents/releve.pdf', reason: null }]);
    });
});
