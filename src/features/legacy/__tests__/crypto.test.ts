import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { fromBase64Url } from '@/features/vault/base64url';
import { encryptField, generateDekBytes, importVaultKeys, isCipher } from '@/features/vault/crypto';
import { clearVaultKeys } from '@/features/vault/key-storage';
import type { VaultStatus } from '@/features/vault/types';

const apiMock = vi.hoisted(() => ({ status: vi.fn() }));
const authMock = vi.hoisted(() => ({ user: { userPublicId: 'U1', hasPassword: true } }));

vi.mock('@/features/vault/api', () => ({ vaultApi: apiMock }));
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => authMock }));

import {
    dossierKeyAad,
    generateDossierKeyBytes,
    importDossierKey,
    isLegacyCipher,
    LEGACY_PREFIX,
    legacyAad,
    openField,
    sealField,
    unwrapDossierKey,
    wrapDossierKey
} from '@/features/legacy/crypto';
import { useVaultStore } from '@/features/vault/stores/vault-store';

const DOSSIER_ID = '5d1c0a52-7b0e-4c41-9a39-3f0d2b6c8e01';
const ITEM_ID = '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f01';
const OTHER_ID = '0b7f5f0e-1c55-4f7e-8a51-3a2e9d6b1f02';

async function freshKey(): Promise<CryptoKey> {
    return importDossierKey(generateDossierKeyBytes());
}

describe('crypto du dossier', () => {
    it('AAD et préfixe distincts du Coffre', () => {
        expect(LEGACY_PREFIX).toBe('enc:d1:');
        expect(legacyAad('legacy_item', 'title', ITEM_ID)).toBe(`legacy_item:title:${ITEM_ID}`);
        expect(dossierKeyAad(DOSSIER_ID)).toBe(`legacy_dossier:dk_wrapped_owner:${DOSSIER_ID}`);
        expect(isLegacyCipher('enc:d1:AAAA')).toBe(true);
        expect(isLegacyCipher('enc:v1:AAAA')).toBe(false);
        expect(isLegacyCipher(null)).toBe(false);
    });

    it('la clé importée n’est pas extractible et ses octets sont effacés', async () => {
        const bytes = generateDossierKeyBytes();
        expect(bytes.length).toBe(32);
        expect(bytes.some((b) => b !== 0)).toBe(true);
        const key = await importDossierKey(bytes);
        expect(key.extractable).toBe(false);
        expect(key.algorithm).toMatchObject({ name: 'AES-GCM' });
        expect(Array.from(bytes).every((b) => b === 0)).toBe(true);
    });

    it('refuse une clé de mauvaise taille, en effaçant quand même les octets', async () => {
        const bytes = new Uint8Array(16).fill(9);
        await expect(importDossierKey(bytes)).rejects.toMatchObject({ code: 'invalid_format' });
        expect(Array.from(bytes).every((b) => b === 0)).toBe(true);
    });

    it('sealField produit enc:d1: et openField fait l’aller-retour (accents, emoji)', async () => {
        const dk = await freshKey();
        const text = 'Classeur bleu — tiroir du haut 🔑';
        const sealed = await sealField(dk, 'legacy_item', 'location', ITEM_ID, text);
        expect(sealed.startsWith('enc:d1:')).toBe(true);
        expect(isCipher(sealed)).toBe(false);
        expect(sealed).not.toContain('Classeur');
        expect(fromBase64Url(sealed.slice(7)).length).toBeGreaterThanOrEqual(29);
        expect(await openField(dk, 'legacy_item', 'location', ITEM_ID, sealed)).toEqual({ ok: true, value: text });
    });

    it('l’AAD lie table, colonne et publicId : tout changement rend illisible', async () => {
        const dk = await freshKey();
        const sealed = await sealField(dk, 'legacy_item', 'title', ITEM_ID, 'Testament');
        const unreadable = { ok: false, reason: 'unreadable' };
        expect(await openField(dk, 'legacy_item', 'title', OTHER_ID, sealed)).toEqual(unreadable);
        expect(await openField(dk, 'legacy_item', 'body', ITEM_ID, sealed)).toEqual(unreadable);
        expect(await openField(dk, 'legacy_dossier', 'title', ITEM_ID, sealed)).toEqual(unreadable);
        expect(await openField(await freshKey(), 'legacy_item', 'title', ITEM_ID, sealed)).toEqual(unreadable);
        expect(await openField(dk, 'legacy_item', 'title', ITEM_ID, sealed.replace('enc:d1:', 'enc:v1:'))).toEqual(unreadable);
        expect(await openField(dk, 'legacy_item', 'title', ITEM_ID, 'enc:d1:!!')).toEqual(unreadable);
    });

    it('une valeur du Coffre (DEK, enc:v1:) ne s’ouvre jamais comme un champ du dossier', async () => {
        const { dek } = await importVaultKeys(generateDekBytes());
        const vaultValue = await encryptField(dek, 'legacy_item', 'title', ITEM_ID, 'x');
        expect(await openField(await freshKey(), 'legacy_item', 'title', ITEM_ID, vaultValue)).toEqual({ ok: false, reason: 'unreadable' });
    });
});

describe('emballage de la clé du dossier par la DEK', () => {
    beforeEach(async () => {
        await clearVaultKeys();
        createTestPinia();
        apiMock.status.mockReset();
        apiMock.status.mockResolvedValue({ exists: true, state: 'active', allowedScope: 'core' } as unknown as VaultStatus);
    });

    it('Coffre fermé : rien ne s’emballe ni ne se déballe', async () => {
        expect(await wrapDossierKey(generateDossierKeyBytes(), DOSSIER_ID)).toBeNull();
        expect(await unwrapDossierKey('AAAA', DOSSIER_ID)).toBeNull();
    });

    it('aller-retour de la DK : la clé déballée ouvre ce que l’originale a chiffré ; un autre publicId échoue', async () => {
        const vault = useVaultStore();
        await vault.prepareRegistration('Secret123');
        await vault.commitRegistration();

        const bytes = generateDossierKeyBytes();
        const original = await importDossierKey(bytes.slice());
        const wrapped = await wrapDossierKey(bytes, DOSSIER_ID);
        expect(wrapped).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(wrapped!.length).toBeLessThanOrEqual(512);

        const sealed = await sealField(original, 'legacy_dossier', 'intro', DOSSIER_ID, 'Bonjour');
        const unwrapped = await unwrapDossierKey(wrapped!, DOSSIER_ID);
        expect(unwrapped).not.toBeNull();
        expect(unwrapped!.extractable).toBe(false);
        expect(await openField(unwrapped!, 'legacy_dossier', 'intro', DOSSIER_ID, sealed)).toEqual({ ok: true, value: 'Bonjour' });

        expect(await unwrapDossierKey(wrapped!, OTHER_ID)).toBeNull();
    }, 20_000);
});
