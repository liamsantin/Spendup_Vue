import { describe, expect, it } from 'vitest';
import { VAULT_FILE_CONTENT_AAD, fileContentAad } from '@/features/vault/catalog';
import { decryptField, generateDekBytes, importVaultKeys } from '@/features/vault/crypto';
import {
    blobBytes,
    decryptFileBytes,
    decryptFileBlob,
    encryptFileBytes,
    encryptUploadFile,
    looksLikePdf
} from '@/features/vault/file-content';

const PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF');
const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('contenu de PDF chiffré (périmètre étendu)', () => {
    it('chiffre en iv || chiffré || tag avec l’AAD file:content:<publicId> ; autre DEK ou autre AAD échouent', async () => {
        const keys = await importVaultKeys(generateDekBytes());
        const aad = fileContentAad(ID);
        expect(aad).toBe(`file:content:${ID}`);
        const sealed = await encryptFileBytes(keys.dek, PDF, aad);
        expect(sealed.length).toBe(12 + PDF.length + 16);
        expect(looksLikePdf(sealed)).toBe(false);
        expect(Array.from((await decryptFileBytes(keys.dek, sealed, aad)) ?? [])).toEqual(Array.from(PDF));
        expect(await decryptFileBytes(keys.dek, sealed, fileContentAad('autre'))).toBeNull();

        const other = await importVaultKeys(generateDekBytes());
        expect(await decryptFileBytes(other.dek, sealed, aad)).toBeNull();
        expect(await decryptFileBytes(keys.dek, sealed.subarray(0, 20), aad)).toBeNull();
    });

    it('encryptUploadFile porte le nom déjà chiffré et un type opaque ; decryptFileBlob rend un PDF lisible', async () => {
        const keys = await importVaultKeys(generateDekBytes());
        const file = new File([PDF], 'facture-dentiste.pdf', { type: 'application/pdf' });
        const sealed = await encryptUploadFile(keys.dek, file, ID, 'enc:v1:nom-chiffre');
        expect(sealed.name).toBe('enc:v1:nom-chiffre');
        expect(sealed.type).toBe('application/octet-stream');

        const readable = await decryptFileBlob(keys.dek, sealed, ID);
        expect(readable).not.toBeNull();
        expect(readable?.type).toBe('application/pdf');
        expect(looksLikePdf(await blobBytes(readable as Blob))).toBe(true);
        expect(await decryptFileBlob(keys.dek, sealed, 'autre-id')).toBeNull();
    });

    it('repli : un PDF chiffré avant le publicId (AAD historique file:content) reste lisible', async () => {
        const keys = await importVaultKeys(generateDekBytes());
        const legacy = new Blob([await encryptFileBytes(keys.dek, PDF, VAULT_FILE_CONTENT_AAD)]);
        const readable = await decryptFileBlob(keys.dek, legacy, ID);
        expect(readable).not.toBeNull();
        expect(looksLikePdf(await blobBytes(readable as Blob))).toBe(true);
    });

    it('un PDF en clair passe tel quel, un chiffré sans clé (Coffre fermé) donne null', async () => {
        const keys = await importVaultKeys(generateDekBytes());
        const plain = new Blob([PDF], { type: 'application/pdf' });
        expect(await decryptFileBlob(null, plain, ID)).toBe(plain);
        const sealed = new Blob([await encryptFileBytes(keys.dek, PDF, fileContentAad(ID))]);
        expect(await decryptFileBlob(null, sealed, ID)).toBeNull();
        // Le module crypto reste indépendant : un champ n’est pas lisible avec l’AAD d’un contenu.
        expect((await decryptField(keys.dek, 'file', 'content', ID, 'enc:v1:AAAA')).ok).toBe(false);
    });
});

describe('photos de justificatifs (JPEG, PNG)', () => {
    const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);

    it('une photo chiffrée redevient une image/jpeg lisible', async () => {
        const keys = await importVaultKeys(generateDekBytes());
        const sealed = await encryptUploadFile(keys.dek, new File([JPEG], 'ticket.jpg', { type: 'image/jpeg' }), ID, 'enc:v1:x');
        const readable = await decryptFileBlob(keys.dek, sealed, ID);
        expect(readable?.type).toBe('image/jpeg');
        expect(Array.from(await blobBytes(readable as Blob))).toEqual(Array.from(JPEG));
    });

    it('une photo en clair passe telle quelle, Coffre ouvert ou fermé, avec son type MIME', async () => {
        const keys = await importVaultKeys(generateDekBytes());
        const clear = new Blob([JPEG]);
        expect((await decryptFileBlob(null, clear, ID))?.type).toBe('image/jpeg');
        expect((await decryptFileBlob(keys.dek, clear, ID))?.type).toBe('image/jpeg');
        expect(await decryptFileBlob(null, new Blob([new Uint8Array(40)]), ID)).toBeNull();
    });
});
