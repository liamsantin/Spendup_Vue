import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { AppError } from '@/utils/errors/app-error';
import { isCipher } from '@/features/vault/crypto';
import { useVaultStore } from '@/features/vault/stores/vault-store';

/**
 * Pièces jointes du foyer (bug n° 229) et de la déclaration d'impôts commune (n° 231). L'API est remplacée par un petit serveur qui refuse, comme elle, un fichier du Coffre sur
 * un élément du foyer : les tests lisent ce que le navigateur lui envoie.
 */
const authMock = vi.hoisted(() => ({ user: { userPublicId: 'U1', hasPassword: true } }));
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => authMock }));
vi.mock('@/features/vault/api', () => ({
    vaultApi: { status: vi.fn(async () => ({ exists: true, state: 'active', allowedScope: 'extended' })) }
}));

type Row = {
    publicId: string;
    nameOriginal: string;
    description: string | null;
    encrypted: boolean;
    content: Blob;
    contentLocation: string;
};
const server = vi.hoisted(() => ({
    files: new Map<string, Row>(),
    calls: [] as string[],
    toOpen: [] as string[],
    failOpen: new Map<string, unknown>()
}));

vi.mock('@/utils/helpers/fetch-helpers', () => {
    const idOf = (url: string) => decodeURIComponent(url.split('/')[3] ?? '');
    const view = ({ content, ...row }: Row) => ({ ...row, extension: 'pdf', sizeBytes: content.size, isFamily: false });
    const text = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : null);
    return {
        fetchWrapper: {
            get: async (url: string) => {
                if (url === '/api/files/to-open') return { publicIds: server.toOpen };
                if (url === '/api/files/usage') return {};
                return view(server.files.get(idOf(url))!);
            },
            getBlob: async (url: string) => server.files.get(idOf(url))!.content,
            post: async (url: string, body: { filePublicId?: string; filePublicIds?: string[] }) => {
                server.calls.push(`POST ${url}`);
                for (const id of body.filePublicIds ?? [body.filePublicId!]) {
                    const file = server.files.get(id)!;
                    if (file.encrypted || file.nameOriginal.startsWith('enc:')) {
                        throw new AppError('Ouvrez votre Coffre.', 409, 'CONFLICT', { reason: 'file_sealed', filePublicId: id });
                    }
                }
                return { items: [], totalCount: 0 };
            },
            patch: async (url: string, body: Partial<Row>) => {
                server.calls.push(`PATCH ${url}`);
                const file = server.files.get(idOf(url))!;
                Object.assign(file, body);
                return view(file);
            },
            postForm: async (url: string, form: FormData) => {
                server.calls.push(`POST ${url}`);
                const content = form.get('file') as File;
                if (url === '/api/files') {
                    const id = text(form.get('publicId')) ?? 'nouveau';
                    const encrypted = form.get('encrypted') === 'true';
                    const row = {
                        publicId: id,
                        nameOriginal: content.name,
                        description: null,
                        encrypted,
                        content,
                        contentLocation: 'online'
                    };
                    server.files.set(id, row);
                    return view(row);
                }
                const id = idOf(url);
                if (server.failOpen.has(id)) throw server.failOpen.get(id);
                const file = server.files.get(id)!;
                Object.assign(file, {
                    nameOriginal: text(form.get('name')),
                    description: text(form.get('description')),
                    encrypted: false,
                    content
                });
                return view(file);
            },
            put: vi.fn(),
            delete: vi.fn()
        }
    };
});

import { entityFilesApi } from '@/features/attachments/api';
import { filesApi } from '@/features/files/api';
import { attachReadable, openHouseholdPieces } from '@/features/files/household-pieces';
import { useFilesStore } from '@/features/files/stores/files-store';
import { taxApi } from '@/features/tax/api';
import type { TaxAssessmentPayload } from '@/features/tax/types';
import { transactionsApi } from '@/features/transactions/api';
import type { CreateTransactionPayload } from '@/features/transactions/types';

const PDF = '%PDF-1.4 bail du logement';
const pdf = (name = 'bail.pdf') => new File([PDF], name, { type: 'application/pdf' });

/** Dépose un fichier personnel, scellé par le Coffre comme dans l'application. */
async function sealedFile(name?: string): Promise<string> {
    const created = await useFilesStore().uploadFile(pdf(name));
    const row = server.files.get(created.publicId)!;
    expect([row.encrypted, isCipher(row.nameOriginal), (await row.content.text()).includes(PDF)]).toEqual([true, true, false]);
    server.calls.length = 0;
    return created.publicId;
}

describe('pièces jointes du foyer, Coffre ouvert', () => {
    beforeEach(async () => {
        createTestPinia();
        server.files.clear();
        server.failOpen.clear();
        server.calls.length = 0;
        server.toOpen = [];
        const vault = useVaultStore();
        await vault.prepareRegistration('Secret123');
        await vault.commitRegistration();
    }, 20_000);

    it('un fichier du Coffre joint à un élément du foyer est ouvert, nom et contenu, puis joint', async () => {
        const id = await sealedFile();
        await entityFilesApi.attach('tier', 'garage', id);

        const row = server.files.get(id)!;
        expect([row.encrypted, row.nameOriginal, await row.content.text()]).toEqual([false, 'bail.pdf', PDF]);
        expect(server.calls).toEqual([
            'POST /api/attachments/tier/garage/files',
            `POST /api/files/${id}/open`,
            'POST /api/attachments/tier/garage/files'
        ]);
        expect(useFilesStore().findByPublicId(id)).toMatchObject({ encrypted: false, nameOriginal: 'bail.pdf' });
    });

    it('une opération créée avec deux fichiers du Coffre : chacun est ouvert une fois', async () => {
        const ids = [await sealedFile('un.pdf'), await sealedFile('deux.pdf')];
        await transactionsApi.create({ filePublicIds: ids } as unknown as CreateTransactionPayload);
        expect(ids.map((id) => server.files.get(id)!.nameOriginal)).toEqual(['un.pdf', 'deux.pdf']);
        expect(server.calls.filter((call) => call.endsWith('/open'))).toEqual(ids.map((id) => `POST /api/files/${id}/open`));
    });

    it('déclaration commune : la pièce rangée et le PDF d’une décision sont ouverts avant d’être joints', async () => {
        const [piece, ruling] = [await sealedFile('salaire.pdf'), await sealedFile('decision.pdf')];
        await taxApi.attachDocument('R1', piece, null);
        await taxApi.createAssessment('R1', { filePublicId: ruling } as unknown as TaxAssessmentPayload);
        for (const [id, name] of [
            [piece, 'salaire.pdf'],
            [ruling, 'decision.pdf']
        ]) {
            const row = server.files.get(id)!;
            expect([row.encrypted, row.nameOriginal, await row.content.text()]).toEqual([false, name, PDF]);
        }
    });

    it('après un rattachement, la bibliothèque déjà chargée est relue', async () => {
        const store = useFilesStore();
        const list = vi.spyOn(filesApi, 'list').mockResolvedValue({ items: [], page: 1, pageSize: 20, totalCount: 0 });
        await store.loadList();
        await store.loadList();
        expect(list).toHaveBeenCalledTimes(1);
        await entityFilesApi.attach('tier', 'garage', await sealedFile());
        await store.loadList();
        expect(list).toHaveBeenCalledTimes(2);
        list.mockRestore();
    });

    it('seul le nom est chiffré (fichier d’avant le Coffre) : il est renommé en clair, le contenu ne repart pas', async () => {
        const id = await sealedFile();
        Object.assign(server.files.get(id)!, { encrypted: false, content: pdf() });
        await entityFilesApi.attach('tier', 'garage', id);
        expect(server.files.get(id)!.nameOriginal).toBe('bail.pdf');
        expect(server.calls[1]).toBe(`PATCH /api/files/${id}`);
    });

    it('un fichier illisible ici laisse le refus de l’API, sans rien envoyer d’autre', async () => {
        const id = await sealedFile();
        server.files.set('autre', { ...server.files.get(id)!, publicId: 'autre' });
        await expect(entityFilesApi.attach('tier', 'garage', 'autre')).rejects.toMatchObject({
            status: 409,
            message: 'Ouvrez votre Coffre.'
        });
        expect(server.calls).toHaveLength(1);
        expect(server.files.get('autre')!.encrypted).toBe(true);
    });

    it('un autre refus remonte tel quel', async () => {
        const refusal = new AppError('Déjà joint.', 409, 'CONFLICT', { reason: 'already_attached' });
        const attach = vi.fn(async () => Promise.reject(refusal));
        await expect(attachReadable(attach)).rejects.toBe(refusal);
        expect(attach).toHaveBeenCalledTimes(1);
    });

    it('un envoi pour un élément du foyer part en clair, dans les fichiers personnels', async () => {
        const created = await useFilesStore().uploadFile(pdf(), undefined, { household: true });
        const row = server.files.get(created.publicId)!;
        expect([row.encrypted, row.nameOriginal, await row.content.text()]).toEqual([false, 'bail.pdf', PDF]);
    });

    it('le renommage d’une pièce du foyer part en clair, celui d’un fichier personnel part chiffré', async () => {
        const store = useFilesStore();
        for (const isHouseholdPiece of [true, false]) {
            const id = await sealedFile();
            Object.assign(server.files.get(id)!, { isHouseholdPiece });
            await store.fetchFile(id);
            await store.updateFile(id, { nameOriginal: 'bail signé.pdf', documentDate: '', description: 'Signé' });
            const row = server.files.get(id)!;
            expect([row.nameOriginal, row.description].map((value) => isCipher(value))).toEqual([!isHouseholdPiece, !isHouseholdPiece]);
        }
    });

    it('compte mis en commun : ses pièces sont ouvertes une à une, un échec n’arrête pas les suivantes', async () => {
        const [first, second] = [await sealedFile('un.pdf'), await sealedFile('deux.pdf')];
        server.toOpen = [first, second];
        server.failOpen.set(first, new AppError('Indisponible.', 503));
        await openHouseholdPieces();
        expect([first, second].map((id) => server.files.get(id)!.encrypted)).toEqual([true, false]);

        // hors ligne : la suite attend la prochaine ouverture du Coffre
        server.files.get(second)!.encrypted = true;
        server.failOpen.set(first, new AppError('Hors ligne.', 0));
        server.calls.length = 0;
        await openHouseholdPieces();
        expect(server.calls).toEqual([`POST /api/files/${first}/open`]);
    });

    it('Coffre fermé : rien n’est demandé à l’API', async () => {
        server.toOpen = [await sealedFile()];
        useVaultStore().lock();
        await openHouseholdPieces();
        expect(server.calls).toEqual([]);
    });
});
