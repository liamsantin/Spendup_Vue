import { describe, expect, it } from 'vitest';
import {
    isImageFile,
    kindOfExtension,
    kindOfMime,
    looksLikeHeic,
    sniffKind,
    uploadKindOf,
    withKindExtension
} from '@/features/files/kinds';

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new TextEncoder().encode(text);

describe('types de fichiers', () => {
    it('reconnaît PDF, JPEG et PNG par leurs premiers octets, rien d’autre', () => {
        expect(sniffKind(ascii('%PDF-1.7'))).toBe('pdf');
        expect(sniffKind(bytes(0xff, 0xd8, 0xff, 0xe1))).toBe('jpg');
        expect(sniffKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('png');
        expect(sniffKind(ascii('GIF89a'))).toBeNull();
        expect(sniffKind(ascii('<svg'))).toBeNull();
    });

    it('reconnaît une photo HEIC d’iPhone par sa marque ftyp', () => {
        expect(looksLikeHeic(new Uint8Array([0, 0, 0, 24, ...ascii('ftypheic'), 0, 0]))).toBe(true);
        expect(looksLikeHeic(new Uint8Array([0, 0, 0, 24, ...ascii('ftypmif1'), 0, 0]))).toBe(true);
        expect(looksLikeHeic(new Uint8Array([0, 0, 0, 24, ...ascii('ftypisom'), 0, 0]))).toBe(false);
    });

    it('lit le type d’un fichier de l’API ; sans extension, c’est un PDF', () => {
        expect(kindOfExtension('jpg')).toBe('jpg');
        expect(kindOfExtension('JPEG')).toBe('jpg');
        expect(kindOfExtension(null)).toBe('pdf');
        expect(kindOfMime('image/png; charset=binary')).toBe('png');
        expect(isImageFile({ extension: 'jpg', mimeType: 'application/octet-stream' })).toBe(true);
        expect(isImageFile({ extension: 'pdf', mimeType: 'application/pdf' })).toBe(false);
    });

    it('remplace l’extension connue d’un nom', () => {
        expect(withKindExtension('IMG_1234.HEIC', 'jpg')).toBe('IMG_1234.jpg');
        expect(withKindExtension('ticket.migros', 'jpg')).toBe('ticket.migros.jpg');
        expect(withKindExtension('.png', 'jpg')).toBe('document.jpg');
    });

    it('type d’envoi : le MIME, sinon les octets', async () => {
        expect(await uploadKindOf(new Blob([bytes(0xff, 0xd8, 0xff)], { type: 'image/jpeg' }))).toBe('jpg');
        expect(await uploadKindOf(new Blob([bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)]))).toBe('png');
        expect(await uploadKindOf(new Blob([ascii('?')]))).toBe('pdf');
    });
});
