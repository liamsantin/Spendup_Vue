/**
 * Paire de clés personnelle du Coffre (Transmission, D4) : ECDH P-256 WebCrypto.
 *
 * - Publique : point non compressé brut (65 octets, `0x04` en tête), en clair dans `user_vault.public_key`.
 * - Privée : PKCS#8 emballé par la DEK (`sealBytes`), AAD `user_vault:private_key_wrapped:<userPublicId>`.
 * - Enveloppe pour un destinataire : `base64url(clé éphémère[65] || iv[12] || chiffré[32] || tag[16])` (125 octets).
 *   Secret ECDH (éphémère × destinataire) → HKDF-SHA-256 (sel vide, info = étiquette || clé éphémère || clé du destinataire)
 *   → clé AES-256-GCM, AAD fournie par l'appelant (`table:colonne:publicId`).
 * - Empreinte (D7) : SHA-256 de la clé publique brute, 16 premiers octets en hexadécimal, par groupes de 4.
 */
import { fromBase64Url, isBase64Url, toBase64Url } from '@/features/vault/base64url';
import { VaultCryptoError } from '@/features/vault/crypto';

export const PUBLIC_KEY_BYTES = 65;
export const SEALED_KEY_BYTES = 32;
export const ENVELOPE_BYTES = PUBLIC_KEY_BYTES + 12 + SEALED_KEY_BYTES + 16;
export const PRIVATE_KEY_TABLE = 'user_vault';
export const PRIVATE_KEY_COLUMN = 'private_key_wrapped';
const HKDF_LABEL = 'spendup:envelope:v1';
const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const;
const IV_BYTES = 12;

const encoder = new TextEncoder();

function subtle(): SubtleCrypto {
    const api = globalThis.crypto?.subtle;
    if (!api) throw new VaultCryptoError('crypto_unavailable', 'WebCrypto indisponible.');
    return api;
}

function buffer(bytes: Uint8Array): ArrayBuffer {
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(new ArrayBuffer(parts.reduce((n, p) => n + p.length, 0)));
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.length;
    }
    return out;
}

/** AAD de la clé privée emballée par la DEK. */
export function privateKeyAad(userPublicId: string): string {
    return `${PRIVATE_KEY_TABLE}:${PRIVATE_KEY_COLUMN}:${userPublicId}`;
}

/** Décode une clé publique reçue ; `null` si elle n'a pas la forme d'un point P-256 non compressé. */
export function decodePublicKey(value: string | null | undefined): Uint8Array | null {
    if (!value || !isBase64Url(value)) return null;
    const bytes = fromBase64Url(value);
    return bytes.length === PUBLIC_KEY_BYTES && bytes[0] === 0x04 ? bytes : null;
}

/**
 * Nouvelle paire : clé publique brute (base64url) et octets PKCS#8 de la clé privée (à emballer puis effacer).
 */
export async function generateKeyPair(): Promise<{ publicKey: string; privateKeyPkcs8: Uint8Array<ArrayBuffer> }> {
    const pair = (await subtle().generateKey(ECDH, true, ['deriveBits'])) as CryptoKeyPair;
    const raw = new Uint8Array(await subtle().exportKey('raw', pair.publicKey));
    const pkcs8 = new Uint8Array(await subtle().exportKey('pkcs8', pair.privateKey));
    return { publicKey: toBase64Url(raw), privateKeyPkcs8: pkcs8 };
}

/**
 * Importe la clé privée en clé ECDH non extractible, puis met les octets à zéro.
 * @param pkcs8 Octets PKCS#8 (effacés par cette fonction).
 */
export async function importPrivateKey(pkcs8: Uint8Array): Promise<CryptoKey> {
    try {
        return await subtle().importKey('pkcs8', buffer(pkcs8), ECDH, false, ['deriveBits']);
    } finally {
        pkcs8.fill(0);
    }
}

async function envelopeKey(privateKey: CryptoKey, peer: Uint8Array, ephemeral: Uint8Array, recipient: Uint8Array): Promise<CryptoKey> {
    const peerKey = await subtle().importKey('raw', buffer(peer), ECDH, false, []);
    const shared = await subtle().deriveBits({ name: 'ECDH', public: peerKey }, privateKey, 256);
    const hkdf = await subtle().importKey('raw', shared, 'HKDF', false, ['deriveKey']);
    return subtle().deriveKey(
        { name: 'HKDF', hash: 'SHA-256', salt: new ArrayBuffer(0), info: buffer(concat(encoder.encode(HKDF_LABEL), ephemeral, recipient)) },
        hkdf,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
    );
}

/**
 * Scelle une clé de 32 octets pour un destinataire (sa clé publique), avec une clé éphémère.
 * @param keyBytes Octets à sceller (non modifiés).
 * @param recipientPublicKey Clé publique du destinataire (base64url).
 * @param aad AAD liée à la ligne qui garde l'enveloppe.
 * @throws VaultCryptoError `invalid_format` si la clé publique ou la taille ne conviennent pas.
 */
export async function sealForRecipient(keyBytes: Uint8Array, recipientPublicKey: string, aad: string): Promise<string> {
    const recipient = decodePublicKey(recipientPublicKey);
    if (!recipient || keyBytes.length !== SEALED_KEY_BYTES)
        throw new VaultCryptoError('invalid_format', 'Clé publique ou clé à sceller invalide.');
    const eph = (await subtle().generateKey(ECDH, true, ['deriveBits'])) as CryptoKeyPair;
    const ephemeral = new Uint8Array(await subtle().exportKey('raw', eph.publicKey));
    const key = await envelopeKey(eph.privateKey, recipient, ephemeral, recipient);
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(IV_BYTES)));
    const sealed = new Uint8Array(
        await subtle().encrypt({ name: 'AES-GCM', iv, tagLength: 128, additionalData: encoder.encode(aad) }, key, buffer(keyBytes))
    );
    return toBase64Url(concat(ephemeral, iv, sealed));
}

/**
 * Ouvre une enveloppe scellée par `sealForRecipient`. Ne lance jamais.
 * @param envelope Enveloppe reçue.
 * @param privateKey Clé privée du destinataire.
 * @param ownPublicKey Clé publique du destinataire (base64url), liée à la dérivation.
 * @param aad AAD attendue.
 * @returns Les 32 octets (à importer puis effacer), ou `null`.
 */
export async function openFromSender(
    envelope: string,
    privateKey: CryptoKey,
    ownPublicKey: string,
    aad: string
): Promise<Uint8Array<ArrayBuffer> | null> {
    try {
        const own = decodePublicKey(ownPublicKey);
        if (!own || !isBase64Url(envelope)) return null;
        const bytes = fromBase64Url(envelope);
        if (bytes.length !== ENVELOPE_BYTES || bytes[0] !== 0x04) return null;
        const ephemeral = bytes.subarray(0, PUBLIC_KEY_BYTES);
        const key = await envelopeKey(privateKey, ephemeral, ephemeral, own);
        const plain = await subtle().decrypt(
            {
                name: 'AES-GCM',
                iv: buffer(bytes.subarray(PUBLIC_KEY_BYTES, PUBLIC_KEY_BYTES + IV_BYTES)),
                tagLength: 128,
                additionalData: encoder.encode(aad)
            },
            key,
            buffer(bytes.subarray(PUBLIC_KEY_BYTES + IV_BYTES))
        );
        return new Uint8Array(plain);
    } catch {
        return null;
    }
}

/**
 * Empreinte lisible d'une clé publique (D7), à comparer de vive voix : `A1B2 C3D4 …` (8 groupes).
 * @returns `null` si la clé est absente ou malformée.
 */
export async function keyFingerprint(publicKey: string | null | undefined): Promise<string | null> {
    const bytes = decodePublicKey(publicKey);
    if (!bytes) return null;
    const digest = new Uint8Array(await subtle().digest('SHA-256', buffer(bytes))).subarray(0, 16);
    const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
    return hex.match(/.{4}/g)!.join(' ');
}
