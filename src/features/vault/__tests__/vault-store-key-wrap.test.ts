import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { fromBase64Url } from '@/features/vault/base64url';
import { generateDekBytes, importVaultKeys, openBytes, sealBytes } from '@/features/vault/crypto';
import { clearVaultKeys } from '@/features/vault/key-storage';
import type { VaultStatus } from '@/features/vault/types';

const apiMock = vi.hoisted(() => ({ status: vi.fn() }));
const authMock = vi.hoisted(() => ({
    user: { userPublicId: 'U1', hasPassword: true } as { userPublicId: string; hasPassword: boolean } | null
}));

vi.mock('@/features/vault/api', () => ({ vaultApi: apiMock }));
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => authMock }));

import { useVaultStore } from '@/features/vault/stores/vault-store';

const AAD = 'legacy_dossier:dk_wrapped_owner:5d1c0a52-7b0e-4c41-9a39-3f0d2b6c8e01';
/** État sans sel : les clés adoptées à l'inscription restent valides. */
const ACTIVE = { exists: true, state: 'active', allowedScope: 'core' } as unknown as VaultStatus;

function keyBytes(): Uint8Array {
    return Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 3) % 256);
}

describe('sealBytes / openBytes', () => {
    it('scellent sans préfixe et ne s’ouvrent qu’avec la même clé et la même AAD', async () => {
        const { dek } = await importVaultKeys(generateDekBytes());
        const { dek: other } = await importVaultKeys(generateDekBytes());
        const sealed = await sealBytes(dek, AAD, keyBytes());

        expect(sealed).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(fromBase64Url(sealed).length).toBe(12 + 32 + 16);
        expect(await openBytes(dek, AAD, sealed)).toEqual(keyBytes());
        expect(await openBytes(dek, `${AAD}x`, sealed)).toBeNull();
        expect(await openBytes(other, AAD, sealed)).toBeNull();
        expect(await openBytes(dek, AAD, 'pas du base64url !')).toBeNull();
        expect(await openBytes(dek, AAD, sealed.slice(0, 20))).toBeNull();
    });
});

describe('useVaultStore — emballage de clés tierces', () => {
    beforeEach(async () => {
        await clearVaultKeys();
        createTestPinia();
        apiMock.status.mockReset();
        apiMock.status.mockResolvedValue(ACTIVE);
        authMock.user = { userPublicId: 'U1', hasPassword: true };
    });

    it('Coffre fermé : wrapKeyBytes et unwrapKeyBytes renvoient null', async () => {
        const vault = useVaultStore();
        expect(vault.locked).toBe(true);
        expect(await vault.wrapKeyBytes(AAD, keyBytes())).toBeNull();
        expect(await vault.unwrapKeyBytes(AAD, 'AAAA')).toBeNull();
    });

    it('Coffre ouvert : aller-retour par la DEK, liaison à l’AAD, octets d’entrée intacts', async () => {
        const vault = useVaultStore();
        await vault.prepareRegistration('Secret123');
        await vault.commitRegistration();
        const input = keyBytes();

        const wrapped = await vault.wrapKeyBytes(AAD, input);
        expect(wrapped).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(wrapped!.startsWith('enc:')).toBe(false);
        expect(input).toEqual(keyBytes());
        expect(await vault.unwrapKeyBytes(AAD, wrapped!)).toEqual(keyBytes());
        expect(await vault.unwrapKeyBytes(AAD.replace('5d1c', '6d1c'), wrapped!)).toBeNull();
    }, 20_000);

    it('après lock(), plus rien ne s’emballe ni ne se déballe', async () => {
        const vault = useVaultStore();
        await vault.prepareRegistration('Secret123');
        await vault.commitRegistration();
        const wrapped = await vault.wrapKeyBytes(AAD, keyBytes());

        vault.lock();
        expect(await vault.unwrapKeyBytes(AAD, wrapped!)).toBeNull();
        expect(await vault.wrapKeyBytes(AAD, keyBytes())).toBeNull();
    }, 20_000);
});
