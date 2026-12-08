/**
 * Chiffrement du dossier pour les proches, sur l'appareil seulement (le serveur ne déchiffre jamais).
 *
 * - Clé du dossier (DK) : 32 octets aléatoires, importés en clé AES-GCM **non extractible** ; octets effacés après import.
 * - Emballage : DK scellée par la DEK du Coffre, AAD `legacy_dossier:dk_wrapped_owner:<dossierPublicId>`, sans préfixe.
 * - Champ : `enc:d1:` + `base64url(iv[12] || chiffré || tag[16])`, AAD `table:colonne:publicId`. Préfixe distinct du
 *   `enc:v1:` du Coffre : une valeur `enc:d1:` ne passe jamais par la DEK, ni par la migration du Coffre.
 */
import { openBytes, sealBytes, VaultCryptoError } from '@/features/vault/crypto';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import type { DecryptResult } from '@/features/vault/types';
import { isLegacyCipher, LEGACY_PREFIX } from '@/features/legacy/cipher';
import { LEGACY_DK_COLUMN, LEGACY_DOSSIER_TABLE } from '@/features/legacy/types';

export { isLegacyCipher, LEGACY_PREFIX };

export const LEGACY_DK_BYTES = 32;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** AAD d'un champ du dossier : `table:colonne:publicId`. */
export function legacyAad(table: string, column: string, publicId: string): string {
    return `${table}:${column}:${publicId}`;
}

/** AAD de l'emballage de la clé du dossier par la DEK. */
export function dossierKeyAad(dossierPublicId: string): string {
    return legacyAad(LEGACY_DOSSIER_TABLE, LEGACY_DK_COLUMN, dossierPublicId);
}

/** Tire les 32 octets d'une nouvelle clé de dossier (à importer puis effacer). */
export function generateDossierKeyBytes(): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(new ArrayBuffer(LEGACY_DK_BYTES));
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
}

/**
 * Importe la clé du dossier en clé AES-GCM non extractible, puis met les octets à zéro.
 * @param bytes 32 octets de la clé (effacés par cette fonction, même en cas d'erreur).
 */
export async function importDossierKey(bytes: Uint8Array): Promise<CryptoKey> {
    const api = globalThis.crypto?.subtle;
    try {
        if (!api) throw new VaultCryptoError('crypto_unavailable', 'WebCrypto indisponible.');
        if (bytes.length !== LEGACY_DK_BYTES) throw new VaultCryptoError('invalid_format', 'Taille de clé de dossier inattendue.');
        const raw = new Uint8Array(bytes);
        try {
            return await api.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        } finally {
            raw.fill(0);
        }
    } finally {
        bytes.fill(0);
    }
}

/**
 * Chiffre un champ avec la clé du dossier.
 * @returns `enc:d1:<base64url(iv || chiffré || tag)>`.
 */
export async function sealField(dk: CryptoKey, table: string, column: string, publicId: string, plaintext: string): Promise<string> {
    return `${LEGACY_PREFIX}${await sealBytes(dk, legacyAad(table, column, publicId), encoder.encode(plaintext))}`;
}

/**
 * Déchiffre un champ `enc:d1:`. Ne lance jamais : `{ ok: false }` si le préfixe, la clé ou l'AAD ne correspondent pas.
 */
export async function openField(dk: CryptoKey, table: string, column: string, publicId: string, value: string): Promise<DecryptResult> {
    if (!isLegacyCipher(value)) return { ok: false, reason: 'unreadable' };
    const plain = await openBytes(dk, legacyAad(table, column, publicId), value.slice(LEGACY_PREFIX.length));
    return plain ? { ok: true, value: decoder.decode(plain) } : { ok: false, reason: 'unreadable' };
}

/**
 * Emballe la clé du dossier par la DEK du Coffre (via le store du Coffre).
 * @param bytes Octets de la clé (non modifiés).
 * @param dossierPublicId Identifiant public du dossier (dans l'AAD).
 * @returns `dkWrappedOwner`, ou `null` si le Coffre est fermé sur cet appareil.
 */
export function wrapDossierKey(bytes: Uint8Array, dossierPublicId: string): Promise<string | null> {
    return useVaultStore().wrapKeyBytes(dossierKeyAad(dossierPublicId), bytes);
}

/**
 * Déballe et importe la clé du dossier (octets effacés après import).
 * @returns La clé non extractible, ou `null` si le Coffre est fermé ou si l'emballage ne s'ouvre pas.
 */
export async function unwrapDossierKey(wrapped: string, dossierPublicId: string): Promise<CryptoKey | null> {
    const bytes = await useVaultStore().unwrapKeyBytes(dossierKeyAad(dossierPublicId), wrapped);
    if (!bytes) return null;
    if (bytes.length !== LEGACY_DK_BYTES) {
        bytes.fill(0);
        return null;
    }
    return importDossierKey(bytes);
}
