import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { contactEnvelopeAad, type LegacyContact } from '@/features/legacy/contacts';
import { dossierKeyAad } from '@/features/legacy/crypto';
import { clearVaultKeys } from '@/features/vault/key-storage';
import { generateKeyPair, importPrivateKey, openFromSender } from '@/features/vault/keypair';
import type { LegacyDossier } from '@/features/legacy/types';
import type { VaultStatus } from '@/features/vault/types';

const vaultApiMock = vi.hoisted(() => ({ status: vi.fn(), setKeyPair: vi.fn() }));
const legacyApiMock = vi.hoisted(() => ({
    listContacts: vi.fn(),
    sealContact: vi.fn(),
    acceptEntrusted: vi.fn(),
    listEntrusted: vi.fn()
}));
const authMock = vi.hoisted(() => ({ user: { userPublicId: 'U1' } as { userPublicId: string } | null }));

vi.mock('@/features/vault/api', () => ({ vaultApi: vaultApiMock }));
vi.mock('@/features/legacy/api', () => ({ legacyApi: legacyApiMock }));
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => authMock }));

import { useVaultStore } from '@/features/vault/stores/vault-store';
import { useLegacyContactsStore } from '@/features/legacy/stores/legacy-contacts-store';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';

const ACTIVE = { exists: true, state: 'active', allowedScope: 'core' } as unknown as VaultStatus;
const DOSSIER_ID = '5d1c0a52-7b0e-4c41-9a39-3f0d2b6c8e01';
const CONTACT_ID = '0b8f6d0e-2f7a-4b4c-9d55-1a2b3c4d5e6f';
const DK = Uint8Array.from({ length: 32 }, (_, i) => (i * 13 + 1) % 256);

function contact(publicKey: string, overrides: Partial<LegacyContact> = {}): LegacyContact {
    return {
        publicId: CONTACT_ID,
        status: 'accepted',
        inviteEmail: null,
        contactName: 'Marc',
        relation: 'partner',
        sections: ['essentials'],
        waitDays: 7,
        mayRequestDeath: true,
        mayRequestIncapacity: true,
        invitedAt: '2026-12-01T00:00:00Z',
        invitationExpiresAt: null,
        acceptedAt: '2026-12-02T00:00:00Z',
        contactPublicKey: publicKey,
        sealed: false,
        sealedAt: null,
        ...overrides
    };
}

async function openVaultWithDossier() {
    const vault = useVaultStore();
    await vault.prepareRegistration('Secret123');
    await vault.commitRegistration();
    const dkWrappedOwner = await vault.wrapKeyBytes(dossierKeyAad(DOSSIER_ID), new Uint8Array(DK));
    useLegacyStore().dossier = { publicId: DOSSIER_ID, dkWrappedOwner, items: [] } as unknown as LegacyDossier;
    return vault;
}

describe('useLegacyContactsStore — scellement et acceptation (Coffre réel, API simulée)', () => {
    beforeEach(async () => {
        await clearVaultKeys();
        createTestPinia();
        vaultApiMock.status.mockReset().mockResolvedValue(ACTIVE);
        vaultApiMock.setKeyPair.mockReset().mockImplementation(async (body: object) => ({ ...ACTIVE, ...body }));
        Object.values(legacyApiMock).forEach((fn) => fn.mockReset());
        legacyApiMock.sealContact.mockImplementation(async (id: string, body: { contactPublicKey: string }) =>
            contact(body.contactPublicKey, { publicId: id, sealed: true, sealedAt: '2026-12-08T00:00:00Z' })
        );
        authMock.user = { userPublicId: 'U1' };
    });

    it('scelle la clé du dossier pour un proche accepté : seule sa clé privée l’ouvre, avec l’AAD de sa ligne', async () => {
        await openVaultWithDossier();
        const recipient = await generateKeyPair();
        legacyApiMock.listContacts.mockResolvedValue([
            contact(recipient.publicKey),
            contact(recipient.publicKey, { publicId: 'x', sealed: true })
        ]);

        const store = useLegacyContactsStore();
        await store.loadContacts();

        expect(legacyApiMock.sealContact).toHaveBeenCalledTimes(1);
        const [id, body] = legacyApiMock.sealContact.mock.calls[0] as [string, { dkWrappedContact: string; contactPublicKey: string }];
        expect(id).toBe(CONTACT_ID);
        expect(body.contactPublicKey).toBe(recipient.publicKey);
        const privateKey = await importPrivateKey(new Uint8Array(recipient.privateKeyPkcs8));
        expect(await openFromSender(body.dkWrappedContact, privateKey, recipient.publicKey, contactEnvelopeAad(CONTACT_ID))).toEqual(DK);
        expect(store.contacts[0].sealed).toBe(true);
        expect(store.sealPending).toBe(false);
        expect(store.fingerprintOf(recipient.publicKey)).toMatch(/^[0-9A-F ]+$/);
    }, 20_000);

    it('Coffre fermé : rien n’est scellé, le scellement reste à faire', async () => {
        const recipient = await generateKeyPair();
        useLegacyStore().dossier = { publicId: DOSSIER_ID, dkWrappedOwner: 'AAAA', items: [] } as unknown as LegacyDossier;
        legacyApiMock.listContacts.mockResolvedValue([contact(recipient.publicKey)]);

        const store = useLegacyContactsStore();
        await store.loadContacts();
        expect(legacyApiMock.sealContact).not.toHaveBeenCalled();
        expect(store.sealPending).toBe(true);
    });

    it('accepter : refusé sans Coffre ouvert ; avec Coffre, la paire est créée avant l’appel', async () => {
        legacyApiMock.acceptEntrusted.mockResolvedValue({ publicId: 'E1', status: 'accepted' });
        const store = useLegacyContactsStore();
        store.entrusted = [{ publicId: 'E1', status: 'invited' } as never];

        await expect(store.accept('E1')).rejects.toMatchObject({ code: 'LEGACY_KEY_MISSING' });
        expect(legacyApiMock.acceptEntrusted).not.toHaveBeenCalled();

        await openVaultWithDossier();
        await store.accept('E1');
        expect(vaultApiMock.setKeyPair).toHaveBeenCalled();
        expect(vaultApiMock.setKeyPair.mock.invocationCallOrder[0]).toBeLessThan(legacyApiMock.acceptEntrusted.mock.invocationCallOrder[0]);
        expect(store.entrusted[0].status).toBe('accepted');
        expect(store.ownFingerprint).toMatch(/^([0-9A-F]{4} ){7}[0-9A-F]{4}$/);
    }, 20_000);
});
