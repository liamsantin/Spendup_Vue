import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import type { FileDto } from '@/features/files/types';

const vault = vi.hoisted(() => ({ open: true }));
const content = vi.hoisted(() => ({ load: vi.fn() }));

vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => ({ user: { userPublicId: 'user-1' } }) }));
vi.mock('@/features/vault/stores/vault-store', () => ({
    useVaultStore: () => ({
        sealLocalText: async (publicId: string, text: string) =>
            vault.open ? `enc:v1:${publicId}:${btoa(encodeURIComponent(text))}` : null,
        openLocalText: async (publicId: string, sealed: string) =>
            vault.open ? decodeURIComponent(atob(sealed.slice(`enc:v1:${publicId}:`.length))) : null
    })
}));
vi.mock('@/features/files/content', () => ({ loadReadableFile: (...args: unknown[]) => content.load(...args) }));
vi.mock('@/features/files/content-index/analyze', async (importOriginal) => {
    const original = await importOriginal<typeof import('@/features/files/content-index/analyze')>();
    return { ...original, analyzeFile: vi.fn(async () => original.analyzeLines(['Contrat de bail'])) };
});

import { useFileContentIndexStore } from '@/features/files/content-index/content-index-store';
import { analyzeLines, indexText } from '@/features/files/content-index/analyze';
import { loadIndexRecords } from '@/features/files/content-index/index-db';
import { matchesFileSearch } from '@/features/files/format';
import { contentIndexEntry, CONTENT_INDEX_FILE } from '@/features/user-settings/account-export/content-index';

const file = (publicId: string, extra: Partial<FileDto> = {}): FileDto => ({
    publicId,
    nameOriginal: `${publicId}.pdf`,
    extension: 'pdf',
    mimeType: 'application/pdf',
    sizeBytes: 100,
    sha256Hash: 'a'.repeat(64),
    source: 'upload',
    status: 'active',
    documentDate: null,
    description: null,
    createdAt: '2026-12-08T10:00:00Z',
    updatedAt: null,
    ...extra
});

const lease = analyzeLines(['Régie du Lac', 'Contrat de bail à loyer', 'Loyer net mensuel CHF 1’700.00']);

describe('index de recherche sur l’appareil (lot 4, phase 7, D2)', () => {
    beforeEach(async () => {
        createTestPinia();
        vault.open = true;
        content.load.mockReset();
        await useFileContentIndexStore().clear();
    });

    it('texte gardé : numéros AVS et de carte masqués, espaces réduits', () => {
        expect(indexText(['N° AVS 756.1234.5678.97', 'Carte 5413  3300 8901 2345', ''])).toBe('N° AVS 756.****.****.**\nCarte **** 2345');
    });

    it('le contenu d’un fichier indexé est trouvé par la recherche, accents et casse ignorés', async () => {
        const index = useFileContentIndexStore();
        expect(await index.put(file('f1'), lease)).toBe(true);
        expect(index.entryOf('f1')?.kind).toBe('lease');
        const folded = index.foldedTextOf('f1');
        expect(matchesFileSearch(file('f1'), 'regie loyer', folded)).toBe(true);
        expect(matchesFileSearch(file('f1'), 'f1 bail', folded)).toBe(true);
        expect(matchesFileSearch(file('f1'), 'hypotheque', folded)).toBe(false);
        expect(matchesFileSearch(file('f2'), 'regie', index.foldedTextOf('f2'))).toBe(false);
    });

    it('fichier du Coffre : type et texte chiffrés ensemble ; Coffre fermé, rien n’est gardé ni lisible', async () => {
        const index = useFileContentIndexStore();
        await index.put(file('vault-1', { encrypted: true }), lease);
        const [record] = await loadIndexRecords('user-1');
        expect(record).toMatchObject({ publicId: 'vault-1', sealed: true, kind: null });
        expect(record.payload).not.toContain('Régie');

        vault.open = false;
        await index.load(true);
        expect(index.entryOf('vault-1')).toBeNull();
        expect(index.isIndexed('vault-1')).toBe(true);
        expect(await index.put(file('vault-2', { encrypted: true }), lease)).toBe(false);

        vault.open = true;
        await index.load(true);
        expect(index.entryOf('vault-1')).toMatchObject({ kind: 'lease', text: lease.text });
    });

    it('effacé avec le fichier, et élagué quand le fichier a disparu de son dossier', async () => {
        const index = useFileContentIndexStore();
        await index.put(file('a'), lease);
        await index.put(file('b'), lease);
        await index.put(file('foyer-1', { isFamily: true }), lease);
        await index.remove('a');
        expect(index.isIndexed('a')).toBe(false);
        await index.prune(new Set(), false);
        expect(index.isIndexed('b')).toBe(false);
        expect(index.isIndexed('foyer-1')).toBe(true);
        expect((await loadIndexRecords('user-1')).map((record) => record.publicId)).toEqual(['foyer-1']);
    });

    it('préparer la recherche : seuls les fichiers non lus, un fichier illisible est passé', async () => {
        const index = useFileContentIndexStore();
        await index.put(file('done'), lease);
        content.load.mockImplementation(async (publicId: string) => {
            if (publicId === 'locked') throw new Error('Coffre fermé');
            return new Blob(['%PDF']);
        });
        const added = await index.indexMissing([file('done'), file('new'), file('locked')], 'fr');
        expect(content.load.mock.calls.map((call) => call[0])).toEqual(['new', 'locked']);
        expect(content.load).toHaveBeenCalledWith('new', { keep: false });
        expect(added).toBe(1);
        expect(index.entryOf('new')?.kind).toBe('lease');
        expect(index.progress).toBeNull();
    });

    it('lire les scans et photos : seuls les fichiers indexés sans texte, par OCR', async () => {
        const index = useFileContentIndexStore();
        const { analyzeFile } = await import('@/features/files/content-index/analyze');
        await index.put(file('text'), lease);
        await index.put(file('scan'), analyzeLines([], true, 'text'));
        expect(index.isUnread('scan')).toBe(true);
        expect(index.isUnread('text')).toBe(false);
        content.load.mockResolvedValue(new Blob(['%PDF']));
        vi.mocked(analyzeFile).mockClear();
        expect(await index.readUnread([file('text'), file('scan'), file('new')], 'fr')).toBe(1);
        expect(content.load.mock.calls.map((call) => call[0])).toEqual(['scan']);
        expect(vi.mocked(analyzeFile).mock.calls[0][1]).toMatchObject({ locale: 'fr', ocr: true });
        expect(index.isUnread('scan')).toBe(false);
        expect(index.entryOf('scan')?.kind).toBe('lease');
    });

    it('export de compte : le texte lisible suit les fichiers', async () => {
        const index = useFileContentIndexStore();
        await index.put(file('f1'), lease);
        const entry = contentIndexEntry(await index.readableEntries());
        expect(entry?.name).toBe(CONTENT_INDEX_FILE);
        expect(JSON.parse(entry!.data as string)).toEqual([{ publicId: 'f1', kind: 'lease', unread: false, text: lease.text }]);
        expect(contentIndexEntry([])).toBeNull();
    });
});
