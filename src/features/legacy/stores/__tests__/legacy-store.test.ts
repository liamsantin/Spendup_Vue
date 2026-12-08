import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { clearVaultKeys } from '@/features/vault/key-storage';
import { generateDekBytes, importVaultKeys, sealBytes } from '@/features/vault/crypto';
import type { VaultStatus } from '@/features/vault/types';
import type {
    CreateLegacyDossierPayload,
    CreateLegacyItemPayload,
    LegacyDossier,
    LegacyItem,
    ReorderLegacyItemsPayload,
    UpdateLegacyItemPayload
} from '@/features/legacy/types';
import { AppError } from '@/utils/errors/app-error';

const vaultApiMock = vi.hoisted(() => ({ status: vi.fn() }));
const authMock = vi.hoisted(() => ({ user: { userPublicId: 'U1', hasPassword: true } }));
const api = vi.hoisted(() => ({
    getDossier: vi.fn(),
    createDossier: vi.fn(),
    updateDossier: vi.fn(),
    deleteDossier: vi.fn(),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn(),
    reorderItems: vi.fn()
}));
const stepUp = vi.hoisted(() => ({ prompt: vi.fn() }));

vi.mock('@/features/vault/api', () => ({ vaultApi: vaultApiMock }));
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => authMock }));
vi.mock('@/features/legacy/api', () => ({ legacyApi: api }));
vi.mock('@/features/auth/stores/step-up-store', () => ({ useStepUpStore: () => stepUp }));

import { dossierKeyAad, generateDossierKeyBytes, importDossierKey, isLegacyCipher, openField, sealField } from '@/features/legacy/crypto';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import { useVaultStore } from '@/features/vault/stores/vault-store';

const ACTIVE = { exists: true, state: 'active', allowedScope: 'core' } as unknown as VaultStatus;
const NOW = '2026-12-08T10:00:00.000Z';
const DOSSIER_ID = '5d1c0a52-7b0e-4c41-9a39-3f0d2b6c8e01';
const ITEM_A = '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f01';
const ITEM_B = '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f02';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function unlockVault(): Promise<void> {
    const vault = useVaultStore();
    await vault.prepareRegistration('Secret123');
    await vault.commitRegistration();
}

/** Dossier « serveur » chiffré avec une DK emballée par la DEK de l'appareil. */
async function serverDossier(): Promise<{ dossier: LegacyDossier; dk: CryptoKey }> {
    const bytes = generateDossierKeyBytes();
    const dk = await importDossierKey(bytes.slice());
    const dkWrappedOwner = (await useVaultStore().wrapKeyBytes(dossierKeyAad(DOSSIER_ID), bytes))!;
    const item = async (publicId: string, sortOrder: number, title: string): Promise<LegacyItem> => ({
        publicId,
        section: 'essentials',
        title: await sealField(dk, 'legacy_item', 'title', publicId, title),
        body: await sealField(dk, 'legacy_item', 'body', publicId, `Texte ${title}`),
        location: null,
        sortOrder,
        createdAt: NOW,
        updatedAt: null
    });
    return {
        dk,
        dossier: {
            publicId: DOSSIER_ID,
            dkWrappedOwner,
            intro: await sealField(dk, 'legacy_dossier', 'intro', DOSSIER_ID, 'Commencez par l’essentiel.'),
            items: [await item(ITEM_A, 1, 'Appeler Marc'), await item(ITEM_B, 2, 'Prévenir l’employeur')],
            createdAt: NOW,
            updatedAt: null
        }
    };
}

function echoItem(body: CreateLegacyItemPayload, sortOrder = 1): LegacyItem {
    return {
        publicId: body.publicId,
        section: body.section,
        title: body.title,
        body: body.body ?? null,
        location: body.location ?? null,
        sortOrder,
        createdAt: NOW,
        updatedAt: null
    };
}

describe('useLegacyStore', () => {
    beforeEach(async () => {
        await clearVaultKeys();
        createTestPinia();
        vaultApiMock.status.mockReset();
        vaultApiMock.status.mockResolvedValue(ACTIVE);
        Object.values(api).forEach((fn) => fn.mockReset());
        stepUp.prompt.mockReset();
    });

    it('sans Coffre : accès « noVault », aucun appel au dossier', async () => {
        vaultApiMock.status.mockResolvedValue({ exists: false } as VaultStatus);
        const store = useLegacyStore();
        await store.load();
        expect(store.access).toBe('noVault');
        expect(store.loaded).toBe(true);
        expect(api.getDossier).not.toHaveBeenCalled();
    });

    it('Coffre fermé sur l’appareil : accès « locked »', async () => {
        const store = useLegacyStore();
        await store.load();
        expect(store.access).toBe('locked');
        expect(store.hasDossier).toBe(false);
        expect(api.getDossier).not.toHaveBeenCalled();
    });

    it('création : seuls des chiffrés partent, avec une clé emballée par la DEK et liée au publicId', async () => {
        await unlockVault();
        api.getDossier.mockResolvedValue({ exists: false, dossier: null });
        api.createDossier.mockImplementation(async (body: CreateLegacyDossierPayload) => ({
            publicId: body.publicId,
            dkWrappedOwner: body.dkWrappedOwner,
            intro: body.intro ?? null,
            items: [],
            createdAt: NOW,
            updatedAt: null
        }));
        const store = useLegacyStore();
        await store.load();
        expect(store.access).toBe('ready');

        await store.createDossier('  Le classeur bleu  ');

        const body = api.createDossier.mock.calls[0][0] as CreateLegacyDossierPayload;
        expect(body.publicId).toMatch(GUID);
        expect(body.dkWrappedOwner).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(body.dkWrappedOwner.length).toBeLessThanOrEqual(512);
        expect(isLegacyCipher(body.intro)).toBe(true);
        expect(JSON.stringify(body)).not.toContain('classeur');

        const dkBytes = await useVaultStore().unwrapKeyBytes(dossierKeyAad(body.publicId), body.dkWrappedOwner);
        expect(dkBytes?.length).toBe(32);
        const dk = await importDossierKey(dkBytes!);
        expect(await openField(dk, 'legacy_dossier', 'intro', body.publicId, body.intro!)).toEqual({ ok: true, value: 'Le classeur bleu' });
        expect(store.dossier?.intro).toBe('Le classeur bleu');
        expect(store.canWrite).toBe(true);
    }, 20_000);

    it('création sans introduction : le champ est omis', async () => {
        await unlockVault();
        api.getDossier.mockResolvedValue({ exists: false, dossier: null });
        api.createDossier.mockImplementation(async (body: CreateLegacyDossierPayload) => ({
            ...body,
            intro: null,
            items: [],
            createdAt: NOW,
            updatedAt: null
        }));
        const store = useLegacyStore();
        await store.load();
        await store.createDossier();
        expect('intro' in (api.createDossier.mock.calls[0][0] as object)).toBe(false);
    }, 20_000);

    it('chargement : la clé est déballée et les textes déchiffrés ; une valeur liée à un autre élément reste illisible', async () => {
        await unlockVault();
        const { dossier, dk } = await serverDossier();
        dossier.items[1].body = await sealField(dk, 'legacy_item', 'body', ITEM_A, 'déplacé');
        api.getDossier.mockResolvedValue({ exists: true, dossier });

        const store = useLegacyStore();
        await store.load();

        expect(store.access).toBe('ready');
        expect(store.keyUnreadable).toBe(false);
        expect(store.dossier?.intro).toBe('Commencez par l’essentiel.');
        expect(store.items.map((item) => item.title)).toEqual(['Appeler Marc', 'Prévenir l’employeur']);
        expect(store.items[0].body).toBe('Texte Appeler Marc');
        expect(isLegacyCipher(store.items[1].body)).toBe(true);
        expect(store.filledCount).toBe(1);
        expect(store.completeness[0]).toEqual({ section: 'essentials', count: 2, filled: true });
    }, 20_000);

    it('clé emballée par une autre DEK : contenu illisible, écriture refusée, suppression possible', async () => {
        await unlockVault();
        const { dossier } = await serverDossier();
        const { dek: otherDek } = await importVaultKeys(generateDekBytes());
        dossier.dkWrappedOwner = await sealBytes(otherDek, dossierKeyAad(DOSSIER_ID), generateDossierKeyBytes());
        api.getDossier.mockResolvedValue({ exists: true, dossier });

        const store = useLegacyStore();
        await store.load();
        expect(store.keyUnreadable).toBe(true);
        expect(store.canWrite).toBe(false);
        expect(isLegacyCipher(store.dossier?.intro)).toBe(true);
        await expect(store.updateIntro('Nouveau')).rejects.toMatchObject({ code: 'LEGACY_KEY_MISSING' });
        expect(api.updateDossier).not.toHaveBeenCalled();
    }, 20_000);

    it('ajout et modification d’un élément : rien en clair dans le corps, réponse déchiffrée', async () => {
        await unlockVault();
        const { dossier } = await serverDossier();
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        api.createItem.mockImplementation(async (body: CreateLegacyItemPayload) => echoItem(body, 3));
        api.updateItem.mockImplementation(async (publicId: string, body: UpdateLegacyItemPayload) => echoItem({ publicId, ...body }, 1));
        const store = useLegacyStore();
        await store.load();

        const created = await store.createItem({ section: 'accounts', title: 'Compte PostFinance', body: 'Joint avec Marc', location: '' });
        const body = api.createItem.mock.calls[0][0] as CreateLegacyItemPayload;
        expect(body.publicId).toMatch(GUID);
        expect(isLegacyCipher(body.title)).toBe(true);
        expect(isLegacyCipher(body.body)).toBe(true);
        expect(body.location).toBeNull();
        expect(JSON.stringify(body)).not.toMatch(/PostFinance|Marc/);
        expect(created.title).toBe('Compte PostFinance');
        expect(store.items.find((item) => item.publicId === body.publicId)?.section).toBe('accounts');

        await store.updateItem(ITEM_A, { section: 'people', title: 'Marc', body: 'Texte Appeler Marc', location: 'Carnet' });
        const [publicId, update] = api.updateItem.mock.calls[0] as [string, UpdateLegacyItemPayload];
        expect(publicId).toBe(ITEM_A);
        expect(JSON.stringify(update)).not.toMatch(/Marc|Carnet/);
        expect(store.items.find((item) => item.publicId === ITEM_A)).toMatchObject({
            section: 'people',
            title: 'Marc',
            location: 'Carnet'
        });
    }, 20_000);

    it('validation locale : titre vide refusé avant tout appel', async () => {
        await unlockVault();
        const { dossier } = await serverDossier();
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        const store = useLegacyStore();
        await store.load();
        await expect(store.createItem({ section: 'accounts', title: '  ', body: '', location: '' })).rejects.toMatchObject({
            code: 'titleRequired'
        });
        expect(api.createItem).not.toHaveBeenCalled();
    }, 20_000);

    it('PLAN_REQUIRED : planRequired renseigné ; la suppression d’un élément n’est pas concernée', async () => {
        await unlockVault();
        const { dossier } = await serverDossier();
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        api.createItem.mockRejectedValue(
            new AppError('Offre requise.', 403, 'PLAN_REQUIRED', { featureCode: 'legacy.prepare', requiredPlanCode: 'solo' })
        );
        api.deleteItem.mockResolvedValue(undefined);
        const store = useLegacyStore();
        await store.load();

        await expect(store.createItem({ section: 'gifts', title: 'Don', body: '', location: '' })).rejects.toBeInstanceOf(AppError);
        expect(store.planRequired).toEqual({ featureCode: 'legacy.prepare', requiredPlanCode: 'solo' });

        await store.deleteItem(ITEM_B);
        expect(store.planRequired).toBeNull();
        expect(api.deleteItem).toHaveBeenCalledWith(ITEM_B);
        expect(store.items.map((item) => item.publicId)).toEqual([ITEM_A]);
    }, 20_000);

    it('ordre : monter un élément envoie l’ordre complet de la partie et applique les rangs renvoyés', async () => {
        await unlockVault();
        const { dossier } = await serverDossier();
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        api.reorderItems.mockImplementation(async (body: ReorderLegacyItemsPayload) =>
            body.publicIds.map((publicId, index) => ({
                ...dossier.items.find((item) => item.publicId === publicId)!,
                sortOrder: index + 1
            }))
        );
        const store = useLegacyStore();
        await store.load();

        expect(await store.moveItem(ITEM_A, -1)).toBe(false);
        expect(api.reorderItems).not.toHaveBeenCalled();
        expect(await store.moveItem(ITEM_B, -1)).toBe(true);
        expect(api.reorderItems).toHaveBeenCalledWith({ section: 'essentials', publicIds: [ITEM_B, ITEM_A] });
        expect(store.items.map((item) => item.title)).toEqual(['Prévenir l’employeur', 'Appeler Marc']);
    }, 20_000);

    it('suppression du dossier : step-up demandé puis rejoué avec la preuve ; clé et contenu oubliés', async () => {
        await unlockVault();
        const { dossier } = await serverDossier();
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        api.deleteDossier
            .mockRejectedValueOnce(new AppError('Confirmation requise.', 403, 'STEP_UP_REQUIRED', { requiresPassword: true }))
            .mockResolvedValueOnce(undefined);
        stepUp.prompt.mockResolvedValue({ password: 'Secret123' });
        const store = useLegacyStore();
        await store.load();

        await store.deleteDossier();

        expect(api.deleteDossier).toHaveBeenNthCalledWith(1, undefined);
        expect(api.deleteDossier).toHaveBeenNthCalledWith(2, { password: 'Secret123' });
        expect(stepUp.prompt).toHaveBeenCalledOnce();
        expect(store.hasDossier).toBe(false);
        api.getDossier.mockResolvedValue({ exists: false, dossier: null });
        expect(await store.exportKey()).toBeNull();
    }, 20_000);

    it('step-up annulé : le dossier reste, sans message d’erreur', async () => {
        await unlockVault();
        const { dossier } = await serverDossier();
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        api.deleteDossier.mockRejectedValue(new AppError('Confirmation requise.', 403, 'STEP_UP_REQUIRED', { requiresPassword: true }));
        stepUp.prompt.mockResolvedValue(null);
        const store = useLegacyStore();
        await store.load();

        await expect(store.deleteDossier()).rejects.toMatchObject({ code: 'STEP_UP_CANCELLED' });
        expect(store.hasDossier).toBe(true);
        expect(store.error).toBeNull();
    }, 20_000);

    it('exportKey relit le dossier si la clé n’est pas en mémoire ; reset() oublie tout', async () => {
        await unlockVault();
        const { dossier, dk } = await serverDossier();
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        const store = useLegacyStore();

        const key = await store.exportKey();
        expect(key).not.toBeNull();
        const sealed = await sealField(dk, 'legacy_item', 'title', ITEM_A, 'x');
        expect(await openField(key!, 'legacy_item', 'title', ITEM_A, sealed)).toEqual({ ok: true, value: 'x' });

        await store.load();
        store.reset();
        expect(store.access).toBe('unknown');
        expect(store.dossier).toBeNull();
        expect(store.loaded).toBe(false);
    }, 20_000);
});
