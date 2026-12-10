import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { fromBase64Url } from '@/features/vault/base64url';
import { clearVaultKeys } from '@/features/vault/key-storage';
import {
    decodePublicKey,
    ENVELOPE_BYTES,
    generateKeyPair,
    importPrivateKey,
    keyFingerprint,
    openFromSender,
    privateKeyAad,
    sealForRecipient
} from '@/features/vault/keypair';
import type { VaultStatus } from '@/features/vault/types';

const apiMock = vi.hoisted(() => ({ status: vi.fn(), setKeyPair: vi.fn() }));
const authMock = vi.hoisted(() => ({ user: { userPublicId: 'U1' } as { userPublicId: string } | null }));

vi.mock('@/features/vault/api', () => ({ vaultApi: apiMock }));
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => authMock }));

import { useVaultStore } from '@/features/vault/stores/vault-store';

const AAD = 'legacy_contact:dk_wrapped_contact:0b8f6d0e-2f7a-4b4c-9d55-1a2b3c4d5e6f';
const ACTIVE = { exists: true, state: 'active', allowedScope: 'core' } as unknown as VaultStatus;

function dk(): Uint8Array {
    return Uint8Array.from({ length: 32 }, (_, i) => (i * 11 + 5) % 256);
}

describe('keypair — enveloppe ECDH P-256 + HKDF + AES-GCM', () => {
    it('scelle pour un destinataire : 125 octets, ouverts seulement par sa clé privée et la même AAD', async () => {
        const recipient = await generateKeyPair();
        const other = await generateKeyPair();
        expect(fromBase64Url(recipient.publicKey).length).toBe(65);
        const privateKey = await importPrivateKey(new Uint8Array(recipient.privateKeyPkcs8));
        const otherKey = await importPrivateKey(new Uint8Array(other.privateKeyPkcs8));
        const input = dk();

        const envelope = await sealForRecipient(input, recipient.publicKey, AAD);
        expect(fromBase64Url(envelope).length).toBe(ENVELOPE_BYTES);
        expect(input).toEqual(dk());
        expect(await sealForRecipient(dk(), recipient.publicKey, AAD)).not.toBe(envelope);

        expect(await openFromSender(envelope, privateKey, recipient.publicKey, AAD)).toEqual(dk());
        expect(await openFromSender(envelope, privateKey, recipient.publicKey, `${AAD}x`)).toBeNull();
        expect(await openFromSender(envelope, otherKey, other.publicKey, AAD)).toBeNull();
        expect(await openFromSender(envelope, privateKey, other.publicKey, AAD)).toBeNull();
        expect(await openFromSender(envelope.slice(0, 40), privateKey, recipient.publicKey, AAD)).toBeNull();
        await expect(sealForRecipient(dk(), 'AAAA', AAD)).rejects.toThrow();
        await expect(sealForRecipient(new Uint8Array(16), recipient.publicKey, AAD)).rejects.toThrow();
    });

    it('importPrivateKey efface les octets PKCS#8 ; la clé importée n’est pas extractible', async () => {
        const { privateKeyPkcs8 } = await generateKeyPair();
        const key = await importPrivateKey(privateKeyPkcs8);
        expect(privateKeyPkcs8.every((b) => b === 0)).toBe(true);
        expect(key.extractable).toBe(false);
    });

    it('empreinte : 8 groupes hexadécimaux stables, null si la clé est malformée', async () => {
        const { publicKey } = await generateKeyPair();
        const print = await keyFingerprint(publicKey);
        expect(print).toMatch(/^([0-9A-F]{4} ){7}[0-9A-F]{4}$/);
        expect(await keyFingerprint(publicKey)).toBe(print);
        expect(await keyFingerprint(null)).toBeNull();
        expect(await keyFingerprint('AAAA')).toBeNull();
        expect(decodePublicKey(publicKey)).not.toBeNull();
    });
});

describe('useVaultStore — paire de clés personnelle', () => {
    beforeEach(async () => {
        await clearVaultKeys();
        createTestPinia();
        apiMock.status.mockReset().mockResolvedValue(ACTIVE);
        apiMock.setKeyPair.mockReset().mockImplementation(async (body: { publicKey: string; privateKeyWrapped: string }) => ({
            ...ACTIVE,
            ...body
        }));
        authMock.user = { userPublicId: 'U1' };
    });

    it('Coffre fermé : aucune paire créée', async () => {
        const vault = useVaultStore();
        expect(await vault.ensureKeyPair()).toBeNull();
        expect(apiMock.setKeyPair).not.toHaveBeenCalled();
        expect(await vault.openPrivateKey()).toBeNull();
    });

    it('Coffre ouvert sans paire : une seule création, clé privée emballée par la DEK et rouvrable', async () => {
        const vault = useVaultStore();
        await vault.prepareRegistration('Secret123');
        await vault.commitRegistration();
        const [a, b] = await Promise.all([vault.ensureKeyPair(), vault.ensureKeyPair()]);

        expect(a).toBe(b);
        expect(apiMock.setKeyPair).toHaveBeenCalledTimes(1);
        const body = apiMock.setKeyPair.mock.calls[0][0] as { publicKey: string; privateKeyWrapped: string };
        expect(body.publicKey).toBe(a);
        expect(await vault.unwrapKeyBytes(privateKeyAad('U1'), body.privateKeyWrapped)).not.toBeNull();
        expect(await vault.unwrapKeyBytes(privateKeyAad('U2'), body.privateKeyWrapped)).toBeNull();

        const privateKey = await vault.openPrivateKey();
        const envelope = await sealForRecipient(dk(), a!, AAD);
        expect(await openFromSender(envelope, privateKey!, a!, AAD)).toEqual(dk());

        // Paire connue : plus aucun appel.
        expect(await vault.ensureKeyPair()).toBe(a);
        expect(apiMock.setKeyPair).toHaveBeenCalledTimes(1);
    }, 20_000);

    it('Coffre en désactivation ou erreur réseau : null, sans exception', async () => {
        const vault = useVaultStore();
        await vault.prepareRegistration('Secret123');
        await vault.commitRegistration();
        await vault.ensureKeyPair();
        apiMock.setKeyPair.mockClear();

        apiMock.status.mockResolvedValue({ ...ACTIVE, state: 'disabling' });
        await vault.loadStatus();
        expect(await vault.ensureKeyPair()).toBeNull();

        apiMock.status.mockResolvedValue(ACTIVE);
        await vault.loadStatus();
        apiMock.setKeyPair.mockRejectedValue(new Error('réseau'));
        expect(await vault.ensureKeyPair()).toBeNull();
    }, 20_000);
});
