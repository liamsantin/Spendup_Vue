/**
 * Chiffrement du contenu d’un fichier — PDF ou photo (périmètre étendu) : AES-256-GCM avec la DEK, format binaire brut
 * `iv[12] || chiffré || tag[16]` (pas de base64, pas de préfixe : le serveur range des octets opaques,
 * `file.encrypted` dit qu’il faut déchiffrer). AAD `file:content:<publicId>` : le client choisit le
 * `publicId` avant l’upload. Les PDF envoyés avant cette règle sont sous `file:content` : la lecture
 * tente les deux.
 */
import { VAULT_FILE_CONTENT_AAD, fileContentAad } from '@/features/vault/catalog';
import { FILE_KIND_MIME, sniffKind } from '@/features/files/kinds';

const IV_BYTES = 12;
const TAG_BITS = 128;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46]; // %PDF

const encoder = new TextEncoder();

function asBuffer(bytes: Uint8Array): ArrayBuffer {
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** Octets d’un blob (`arrayBuffer()` n’existe pas dans tous les environnements de test : repli FileReader). */
export async function blobBytes(blob: Blob): Promise<Uint8Array> {
    if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer());
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
        reader.onerror = () => reject(reader.error ?? new Error('Lecture du blob impossible.'));
        reader.readAsArrayBuffer(blob);
    });
}

/**
 * Chiffre les octets d’un fichier.
 * @param dek Clé de données du Coffre.
 * @param plain Octets du PDF.
 * @param aad AAD du contenu (`fileContentAad(publicId)`).
 * @returns `iv || chiffré || tag`.
 */
export async function encryptFileBytes(dek: CryptoKey, plain: Uint8Array, aad: string): Promise<Uint8Array<ArrayBuffer>> {
    const iv = new Uint8Array(new ArrayBuffer(IV_BYTES));
    globalThis.crypto.getRandomValues(iv);
    const sealed = new Uint8Array(
        await globalThis.crypto.subtle.encrypt(
            { name: 'AES-GCM', iv, tagLength: TAG_BITS, additionalData: encoder.encode(aad) },
            dek,
            asBuffer(plain)
        )
    );
    const out = new Uint8Array(new ArrayBuffer(iv.length + sealed.length));
    out.set(iv, 0);
    out.set(sealed, iv.length);
    return out;
}

/**
 * Déchiffre les octets d’un fichier chiffré par `encryptFileBytes`.
 * @param dek Clé de données du Coffre.
 * @param sealed `iv || chiffré || tag`.
 * @param aad AAD attendue.
 * @returns Les octets en clair, ou `null` si la clé, le format ou l’AAD ne correspondent pas.
 */
export async function decryptFileBytes(dek: CryptoKey, sealed: Uint8Array, aad: string): Promise<Uint8Array<ArrayBuffer> | null> {
    if (sealed.length < IV_BYTES + TAG_BITS / 8 + 1) return null;
    try {
        const plain = await globalThis.crypto.subtle.decrypt(
            {
                name: 'AES-GCM',
                iv: asBuffer(sealed.subarray(0, IV_BYTES)),
                tagLength: TAG_BITS,
                additionalData: encoder.encode(aad)
            },
            dek,
            asBuffer(sealed.subarray(IV_BYTES))
        );
        return new Uint8Array(plain);
    } catch {
        return null;
    }
}

/** Vrai si les octets commencent par `%PDF` (contenu en clair). */
export function looksLikePdf(bytes: Uint8Array): boolean {
    return bytes.length >= PDF_MAGIC.length && PDF_MAGIC.every((byte, index) => bytes[index] === byte);
}

/**
 * Chiffre un `File` (PDF ou photo) pour `POST /api/files` (`encrypted=true`, `publicId` choisi par le client).
 * @param dek Clé de données.
 * @param file Fichier choisi par l’utilisateur, déjà préparé (photo réduite).
 * @param publicId Identifiant public choisi pour le fichier (AAD `file:content:<publicId>`).
 * @param sentName Nom de fichier envoyé dans le multipart (le nom réel déjà chiffré `enc:v1:`).
 */
export async function encryptUploadFile(dek: CryptoKey, file: File, publicId: string, sentName: string): Promise<File> {
    const plain = await blobBytes(file);
    const sealed = await encryptFileBytes(dek, plain, fileContentAad(publicId));
    return new File([sealed], sentName, { type: 'application/octet-stream', lastModified: file.lastModified });
}

/**
 * Rend lisible un blob téléchargé. Un PDF en clair est renvoyé tel quel. Sinon, avec la clé, le déchiffrement est
 * essayé d’abord (AAD `file:content:<publicId>` puis l’AAD historique `file:content`) : quelques octets chiffrés au
 * hasard peuvent ressembler à l’en-tête d’une image. À défaut, une photo en clair (JPEG, PNG) est renvoyée telle quelle.
 * Le blob renvoyé porte le type MIME de son contenu.
 * @param dek Clé de données, ou `null` (Coffre fermé).
 * @param blob Contenu renvoyé par `GET /api/files/{id}/content`.
 * @param publicId Identifiant public du fichier.
 * @returns Le contenu en clair, ou `null` si chiffré et indéchiffrable (Coffre fermé, autre clé).
 */
export async function decryptFileBlob(dek: CryptoKey | null, blob: Blob, publicId: string): Promise<Blob | null> {
    const bytes = await blobBytes(blob);
    const clear = sniffKind(bytes);
    if (clear === 'pdf') return blob;
    if (dek) {
        const plain =
            (await decryptFileBytes(dek, bytes, fileContentAad(publicId))) ?? (await decryptFileBytes(dek, bytes, VAULT_FILE_CONTENT_AAD));
        if (plain) return new Blob([plain], { type: FILE_KIND_MIME[sniffKind(plain) ?? 'pdf'] });
    }
    if (clear) return blob.type === FILE_KIND_MIME[clear] ? blob : new Blob([blob], { type: FILE_KIND_MIME[clear] });
    return null;
}
