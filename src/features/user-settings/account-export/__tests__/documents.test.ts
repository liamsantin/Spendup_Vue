import { describe, expect, it, vi } from 'vitest';
import type { AccountExport } from '@/features/auth/types';
import { FileContentElsewhereError, FileContentLockedError } from '@/features/files/content';
import { AppError } from '@/utils/errors/app-error';
import {
    collectDocuments,
    documentsIndexCsv,
    isActiveFile,
    safeDocumentName,
    type ExportDocument
} from '@/features/user-settings/account-export/documents';
import { createZip, ZIP_MAX_ENTRIES, ZipTooLargeError } from '@/features/user-settings/account-export/zip';

const LABEL = 'Chiffré';

function exportWith(file: AccountExport['tables'][string]): AccountExport {
    return { format: 'account-export', version: 1, generatedAt: '2026-12-03T10:00:00Z', user: { id: 1 }, tables: { file } };
}

function pdf(text: string): Blob {
    return new Blob([`%PDF-${text}`], { type: 'application/pdf' });
}

const decoder = new TextDecoder();

describe('safeDocumentName', () => {
    it('retire dossiers et caractères interdits, garde une seule extension .pdf', () => {
        expect(safeDocumentName('../factures/mars:2026?.PDF', 'ID')).toBe('_factures_mars_2026_.pdf');
        expect(safeDocumentName('  .relevé.  ', 'ID')).toBe('relevé.pdf');
        expect(safeDocumentName('Ticket Coop.HEIC', 'ID', 'jpg')).toBe('Ticket Coop.jpg');
        expect(safeDocumentName('', 'ID', 'png')).toBe('ID.png');
        expect(safeDocumentName('contrat', 'ID')).toBe('contrat.pdf');
    });

    it('prend l’identifiant si le nom est vide, et coupe les noms trop longs', () => {
        expect(safeDocumentName('', 'FILE1')).toBe('FILE1.pdf');
        expect(safeDocumentName('a'.repeat(300), 'ID')).toHaveLength(120);
    });
});

describe('isActiveFile', () => {
    it('écarte la corbeille et les fichiers archivés', () => {
        expect(isActiveFile({ status: 'Active', deleted_at: null })).toBe(true);
        expect(isActiveFile({ status: 'active' })).toBe(true);
        expect(isActiveFile({ status: 'Archive', deleted_at: null })).toBe(false);
        expect(isActiveFile({ status: 'Active', deleted_at: '2026-12-01T00:00:00Z' })).toBe(false);
        expect(isActiveFile({ status: 'active', deletedAt: '2026-12-01T00:00:00Z' })).toBe(false);
    });
});

describe('collectDocuments', () => {
    it('range les PDF lisibles dans documents/, noms dédoublonnés, et note la raison des absents', async () => {
        const data = exportWith([
            { public_id: 'F1', name_original: 'facture.pdf', status: 'Active', deleted_at: null },
            { public_id: 'F2', name_original: 'Facture.pdf', status: 'Active', deleted_at: null },
            { public_id: 'F3', name_original: LABEL, status: 'Active', deleted_at: null },
            { public_id: 'F4', name_original: 'corbeille.pdf', status: 'Active', deleted_at: '2026-12-01T00:00:00Z' },
            { public_id: 'F5', name_original: 'poste.pdf', status: 'Active', deleted_at: null },
            { public_id: 'F6', name_original: 'coffre.pdf', status: 'Active', deleted_at: null },
            { public_id: 'F7', name_original: 'perdu.pdf', status: 'Active', deleted_at: null },
            { public_id: 'F8', name_original: 'reseau.pdf', status: 'Active', deleted_at: null }
        ]);
        const load = vi.fn(async (publicId: string) => {
            if (publicId === 'F5') throw new FileContentElsewhereError('Bureau');
            if (publicId === 'F6') throw new FileContentLockedError();
            if (publicId === 'F7') throw new AppError('Fichier introuvable.', 404);
            if (publicId === 'F8') throw new AppError('Erreur réseau.', 0);
            return pdf(publicId);
        });
        const progress: [number, number][] = [];

        const { entries, documents } = await collectDocuments(data, load, LABEL, (done, total) => progress.push([done, total]));

        expect(entries.map((e) => e.name)).toEqual(['documents/facture.pdf', 'documents/Facture (2).pdf', 'documents/F3.pdf']);
        expect(decoder.decode(entries[0].data as Uint8Array)).toBe('%PDF-F1');
        expect(load).not.toHaveBeenCalledWith('F4');
        expect(documents.map((d) => [d.publicId, d.reason])).toEqual([
            ['F1', null],
            ['F2', null],
            ['F3', null],
            ['F4', 'notActive'],
            ['F5', 'elsewhere'],
            ['F6', 'locked'],
            ['F7', 'missing'],
            ['F8', 'error']
        ]);
        expect(documents[2].name).toBe('');
        expect(documents[4].device).toBe('Bureau');
        expect(progress[0]).toEqual([0, 7]);
        expect(progress.at(-1)).toEqual([7, 7]);
    });

    it('sans table file : rien à charger', async () => {
        const load = vi.fn();
        const result = await collectDocuments({ ...exportWith([]), tables: {} }, load, LABEL);
        expect(result).toEqual({ entries: [], documents: [] });
        expect(load).not.toHaveBeenCalled();
    });
});

describe('documentsIndexCsv', () => {
    it('une ligne par fichier, présent ou non, avec son état', () => {
        const documents: ExportDocument[] = [
            { publicId: 'F1', name: 'facture.pdf', path: 'documents/facture.pdf', reason: null },
            { publicId: 'F5', name: 'poste.pdf', path: null, reason: 'elsewhere', device: 'Bureau' }
        ];
        const csv = documentsIndexCsv(documents, {
            header: ['Fichier', 'Identifiant', 'Nom', 'État'],
            status: (d) => (d.reason ? `${d.reason}:${d.device ?? ''}` : 'inclus')
        });
        expect(csv.charCodeAt(0)).toBe(0xfeff);
        const lines = csv.slice(1).split(/\r?\n/);
        expect(lines[0]).toBe('Fichier;Identifiant;Nom;État');
        expect(lines[1]).toBe('documents/facture.pdf;F1;facture.pdf;inclus');
        expect(lines[2]).toBe(';F5;poste.pdf;elsewhere:Bureau');
    });
});

describe('createZip, limites', () => {
    it('refuse plus de 65 535 fichiers', () => {
        const entries = Array.from({ length: ZIP_MAX_ENTRIES + 1 }, (_, i) => ({ name: `${i}`, data: '' }));
        expect(() => createZip(entries)).toThrow(ZipTooLargeError);
    });
});
