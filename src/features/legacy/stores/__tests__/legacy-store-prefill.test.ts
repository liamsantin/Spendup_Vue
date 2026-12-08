import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { clearVaultKeys } from '@/features/vault/key-storage';
import type { VaultStatus } from '@/features/vault/types';
import type { CreateLegacyItemPayload, LegacyDossier, LegacyItem, UpdateLegacyItemPayload } from '@/features/legacy/types';
import type { LegacyProposal } from '@/features/legacy/prefill/types';

const vaultApiMock = vi.hoisted(() => ({ status: vi.fn() }));
const authMock = vi.hoisted(() => ({ user: { userPublicId: 'U1', hasPassword: true } }));
const api = vi.hoisted(() => ({
    getDossier: vi.fn(),
    createDossier: vi.fn(),
    updateDossier: vi.fn(),
    reviewDossier: vi.fn(),
    deleteDossier: vi.fn(),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn(),
    reorderItems: vi.fn()
}));

vi.mock('@/features/vault/api', () => ({ vaultApi: vaultApiMock }));
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => authMock }));
vi.mock('@/features/legacy/api', () => ({ legacyApi: api }));

import { dossierKeyAad, generateDossierKeyBytes, importDossierKey, isLegacyCipher, openField, sealField } from '@/features/legacy/crypto';
import { parseLegacySnapshot } from '@/features/legacy/snapshot';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import { useVaultStore } from '@/features/vault/stores/vault-store';

const ACTIVE = { exists: true, state: 'active', allowedScope: 'core' } as unknown as VaultStatus;
const NOW = '2026-12-08T10:00:00.000Z';
const DOSSIER_ID = '5d1c0a52-7b0e-4c41-9a39-3f0d2b6c8e01';
const ITEM_ID = '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f01';

const proposal: LegacyProposal = {
    section: 'accounts',
    entityType: 'account',
    entityPublicId: 'ACC1',
    title: 'Entity 1',
    snapshot: { v: 1, name: 'Entity 1', institution: 'Institution 1', amount: 10, currency: 'CHF' }
};

async function unlockVault(): Promise<void> {
    const vault = useVaultStore();
    await vault.prepareRegistration('Secret123');
    await vault.commitRegistration();
}

async function serverDossier(linkedItem?: (dk: CryptoKey) => Promise<LegacyItem>): Promise<{ dossier: LegacyDossier; dk: CryptoKey }> {
    const bytes = generateDossierKeyBytes();
    const dk = await importDossierKey(bytes.slice());
    const dkWrappedOwner = (await useVaultStore().wrapKeyBytes(dossierKeyAad(DOSSIER_ID), bytes))!;
    return {
        dk,
        dossier: {
            publicId: DOSSIER_ID,
            dkWrappedOwner,
            intro: null,
            items: linkedItem ? [await linkedItem(dk)] : [],
            createdAt: NOW,
            updatedAt: null,
            reviewedAt: null,
            reviewMonths: 12,
            reviewDueAt: '2027-12-08T10:00:00.000Z'
        }
    };
}

function echo(publicId: string, body: CreateLegacyItemPayload | UpdateLegacyItemPayload, snapshotAt: string | null): LegacyItem {
    return {
        publicId,
        section: body.section,
        title: body.title,
        body: body.body ?? null,
        location: body.location ?? null,
        sortOrder: 1,
        createdAt: NOW,
        updatedAt: null,
        entityType: body.entityType ?? null,
        entityPublicId: body.entityPublicId ?? null,
        snapshot: body.snapshot ?? null,
        snapshotAt
    };
}

describe('dossier : propositions, copies datées, revue', () => {
    beforeEach(async () => {
        await clearVaultKeys();
        createTestPinia();
        vaultApiMock.status.mockReset();
        vaultApiMock.status.mockResolvedValue(ACTIVE);
        Object.values(api).forEach((fn) => fn.mockReset());
    });

    it('ajout d’une proposition : lien en clair, copie chiffrée avec l’AAD de l’élément', async () => {
        await unlockVault();
        const { dossier, dk } = await serverDossier();
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        api.createItem.mockImplementation(async (body: CreateLegacyItemPayload) => echo(body.publicId, body, NOW));
        const store = useLegacyStore();
        await store.load();

        const item = await store.addProposal(proposal);

        const body = api.createItem.mock.calls[0][0] as CreateLegacyItemPayload;
        expect(body).toMatchObject({ section: 'accounts', entityType: 'account', entityPublicId: 'ACC1' });
        expect(isLegacyCipher(body.title)).toBe(true);
        expect(isLegacyCipher(body.snapshot)).toBe(true);
        expect(JSON.stringify(body)).not.toContain('Institution 1');
        const opened = await openField(dk, 'legacy_item', 'snapshot', body.publicId, body.snapshot!);
        expect(opened.ok && parseLegacySnapshot(opened.value)).toEqual(proposal.snapshot);
        expect((await openField(dk, 'legacy_item', 'snapshot', ITEM_ID, body.snapshot!)).ok).toBe(false);
        expect(item).toMatchObject({ title: 'Entity 1', entityType: 'account', snapshotAt: NOW });
        expect(parseLegacySnapshot(item.snapshot)?.institution).toBe('Institution 1');
    }, 20_000);

    it('entité déjà liée : 409 sans appel au serveur', async () => {
        await unlockVault();
        const { dossier } = await serverDossier();
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        api.createItem.mockImplementation(async (body: CreateLegacyItemPayload) => echo(body.publicId, body, NOW));
        const store = useLegacyStore();
        await store.load();
        await store.addProposal(proposal);
        await expect(store.addProposal(proposal)).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });
        expect(api.createItem).toHaveBeenCalledOnce();
    }, 20_000);

    it('modification sans changer la copie : la valeur stockée repart telle quelle (date conservée)', async () => {
        await unlockVault();
        const snapshotText = JSON.stringify({ v: 1, name: 'Entity 1' });
        let stored = '';
        const { dossier } = await serverDossier(async (dk) => {
            stored = await sealField(dk, 'legacy_item', 'snapshot', ITEM_ID, snapshotText);
            return {
                publicId: ITEM_ID,
                section: 'accounts',
                title: await sealField(dk, 'legacy_item', 'title', ITEM_ID, 'Entity 1'),
                body: null,
                location: null,
                sortOrder: 1,
                createdAt: NOW,
                updatedAt: null,
                entityType: 'account',
                entityPublicId: 'ACC1',
                snapshot: stored,
                snapshotAt: NOW
            };
        });
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        api.updateItem.mockImplementation(async (id: string, body: UpdateLegacyItemPayload) => echo(id, body, NOW));
        const store = useLegacyStore();
        await store.load();
        const item = store.items[0];
        expect(item.snapshot).toBe(snapshotText);

        await store.updateItem(ITEM_ID, {
            section: 'accounts',
            title: 'Entity 1',
            body: 'Note',
            location: '',
            link: { entityType: 'account', entityPublicId: 'ACC1', snapshot: snapshotText }
        });
        expect((api.updateItem.mock.calls[0][1] as UpdateLegacyItemPayload).snapshot).toBe(stored);

        // sans lien : copie effacée
        await store.updateItem(ITEM_ID, { section: 'accounts', title: 'Entity 1', body: '', location: '', link: null });
        expect(api.updateItem.mock.calls[1][1]).toMatchObject({ entityType: null, entityPublicId: null, snapshot: null });
    }, 20_000);

    it('mise à jour depuis l’entité : nouvelle copie ; titre remplacé seulement s’il valait l’ancien nom', async () => {
        await unlockVault();
        const { dossier } = await serverDossier(async (dk) => ({
            publicId: ITEM_ID,
            section: 'accounts',
            title: await sealField(dk, 'legacy_item', 'title', ITEM_ID, 'Old name'),
            body: null,
            location: null,
            sortOrder: 1,
            createdAt: NOW,
            updatedAt: null,
            entityType: 'account',
            entityPublicId: 'ACC1',
            snapshot: await sealField(dk, 'legacy_item', 'snapshot', ITEM_ID, JSON.stringify({ v: 1, name: 'Old name' })),
            snapshotAt: NOW
        }));
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        api.updateItem.mockImplementation(async (id: string, body: UpdateLegacyItemPayload) => echo(id, body, '2026-12-09T00:00:00.000Z'));
        const store = useLegacyStore();
        await store.load();

        await store.refreshItemSnapshot(ITEM_ID, proposal);
        expect(store.items[0]).toMatchObject({ title: 'Entity 1', snapshotAt: '2026-12-09T00:00:00.000Z' });
        expect(parseLegacySnapshot(store.items[0].snapshot)?.name).toBe('Entity 1');

        // titre retouché par l'utilisateur : il reste
        await store.updateItem(ITEM_ID, {
            section: 'accounts',
            title: 'My title',
            body: '',
            location: '',
            link: { entityType: 'account', entityPublicId: 'ACC1', snapshot: store.items[0].snapshot ?? null }
        });
        await store.refreshItemSnapshot(ITEM_ID, { ...proposal, title: 'Renamed', snapshot: { v: 1, name: 'Renamed' } });
        expect(store.items[0].title).toBe('My title');
    }, 20_000);

    it('revue : période et dates du serveur ; jamais bloquée par l’offre côté client', async () => {
        await unlockVault();
        const { dossier } = await serverDossier();
        api.getDossier.mockResolvedValue({ exists: true, dossier });
        api.reviewDossier.mockResolvedValue({
            ...dossier,
            reviewedAt: NOW,
            reviewMonths: 6,
            reviewDueAt: '2027-06-08T10:00:00.000Z'
        });
        const store = useLegacyStore();
        await store.load();
        await store.reviewDossier(6);
        expect(api.reviewDossier).toHaveBeenCalledWith({ reviewMonths: 6 });
        expect(store.dossier).toMatchObject({ reviewedAt: NOW, reviewMonths: 6, reviewDueAt: '2027-06-08T10:00:00.000Z' });

        await store.reviewDossier(null);
        expect(api.reviewDossier).toHaveBeenLastCalledWith({ reviewMonths: null });
    }, 20_000);

    it('proposition écartée : pour la session seulement', async () => {
        const store = useLegacyStore();
        store.dismissProposal(proposal);
        expect(store.proposals).toEqual([]);
        store.reset();
        expect(store.proposals).toEqual([]);
    });
});
