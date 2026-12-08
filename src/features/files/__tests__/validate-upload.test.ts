import { describe, expect, it, vi } from 'vitest';
import { FILE_MAX_BYTES } from '@/features/files/types';
import { fitWithin, hasPdfMagicBytes, prepareUploadFile, validatePdfFile } from '@/features/files/validate-upload';

function fileFromBytes(bytes: number[], name = 'doc.pdf', type = 'application/pdf', size?: number): File {
    const body = new Uint8Array(bytes);
    const blob = new Blob([body], { type });
    const file = new File([blob], name, { type });
    if (size != null) {
        Object.defineProperty(file, 'size', { value: size });
    }
    return file;
}

describe('validatePdfFile', () => {
    it('accepte un PDF dont les magic bytes sont %PDF', async () => {
        const file = fileFromBytes([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
        expect(await hasPdfMagicBytes(file)).toBe(true);
        expect(await validatePdfFile(file)).toEqual({ ok: true });
    });

    it('refuse un .pdf qui n’est pas un PDF', async () => {
        const file = fileFromBytes([0x89, 0x50, 0x4e, 0x47], 'fake.pdf');
        expect(await validatePdfFile(file)).toEqual({ ok: false, code: 'notPdf' });
    });

    it('refuse un fichier vide ou absent', async () => {
        expect(await validatePdfFile(null)).toEqual({ ok: false, code: 'required' });
        expect(await validatePdfFile(fileFromBytes([], 'empty.pdf'))).toEqual({ ok: false, code: 'required' });
    });

    it('refuse au-delà de 10 Mo', async () => {
        const file = fileFromBytes([0x25, 0x50, 0x44, 0x46], 'big.pdf', 'application/pdf', FILE_MAX_BYTES + 1);
        expect(await validatePdfFile(file)).toEqual({ ok: false, code: 'tooLarge' });
    });
});

describe('prepareUploadFile (PDF et photos)', () => {
    const jpegBytes = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10];
    const encoded = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 1, 2, 3])], { type: 'image/jpeg' });

    it('laisse passer un PDF tel quel, sans le réencoder', async () => {
        const pdf = fileFromBytes([0x25, 0x50, 0x44, 0x46, 0x2d]);
        const encodePhoto = vi.fn();
        const result = await prepareUploadFile(pdf, { encodePhoto });
        expect(result).toEqual({ ok: true, kind: 'pdf', file: pdf });
        expect(encodePhoto).not.toHaveBeenCalled();
    });

    it('réduit une photo JPEG ou PNG et la renvoie en JPEG renommé', async () => {
        const encodePhoto = vi.fn(async () => encoded);
        const png = fileFromBytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'Capture.PNG', 'image/png');
        const result = await prepareUploadFile(png, { encodePhoto });
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.kind).toBe('jpg');
        expect(result.file.name).toBe('Capture.jpg');
        expect(result.file.type).toBe('image/jpeg');
        expect(result.file.size).toBe(encoded.size);
        expect(encodePhoto).toHaveBeenCalledWith(png);
    });

    it('convertit une photo HEIC avant de la réduire', async () => {
        const heic = fileFromBytes([0, 0, 0, 24, ...new TextEncoder().encode('ftypheic'), 0, 0], 'IMG_0001.HEIC', 'image/heic');
        const converted = new Blob([new Uint8Array(jpegBytes)], { type: 'image/jpeg' });
        const convertHeic = vi.fn(async () => converted);
        const encodePhoto = vi.fn(async () => encoded);
        const result = await prepareUploadFile(heic, { convertHeic, encodePhoto });
        expect(result.ok && result.file.name).toBe('IMG_0001.jpg');
        expect(convertHeic).toHaveBeenCalledWith(heic);
        expect(encodePhoto).toHaveBeenCalledWith(converted);
    });

    it('refuse un autre format, une photo illisible ou trop grande après réduction', async () => {
        const gif = fileFromBytes([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 'a.gif', 'image/gif');
        expect(await prepareUploadFile(gif)).toEqual({ ok: false, code: 'unsupported' });

        const jpeg = fileFromBytes(jpegBytes, 'a.jpg', 'image/jpeg');
        const broken = await prepareUploadFile(jpeg, { encodePhoto: async () => Promise.reject(new Error('decode')) });
        expect(broken).toEqual({ ok: false, code: 'unreadable' });

        const huge = { size: FILE_MAX_BYTES + 1 } as Blob;
        expect(await prepareUploadFile(jpeg, { encodePhoto: async () => huge })).toEqual({ ok: false, code: 'tooLarge' });
        expect(await prepareUploadFile(null)).toEqual({ ok: false, code: 'required' });
    });

    it('fitWithin ramène le plus grand côté à 2000 px sans jamais agrandir', () => {
        expect(fitWithin(4032, 3024)).toEqual({ width: 2000, height: 1500 });
        expect(fitWithin(3024, 4032)).toEqual({ width: 1500, height: 2000 });
        expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    });
});
