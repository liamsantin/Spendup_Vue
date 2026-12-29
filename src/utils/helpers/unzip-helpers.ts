/**
 * Lecture d'une archive ZIP sur l'appareil (classeur Excel, ZIP de fichiers CSV). L'écriture est dans `zip-helpers.ts`.
 * Le répertoire central fait foi ; pas de ZIP64 ni de chiffrement. La taille décompressée est bornée d'avance, et la
 * décompression s'arrête dès qu'un fichier dépasse la taille qu'il annonce.
 */
import { crc32 } from '@/utils/helpers/zip-helpers';

export type ZipErrorCode = 'invalid' | 'encrypted' | 'tooLarge' | 'unsupported';

export class ZipError extends Error {
    constructor(readonly code: ZipErrorCode) {
        super(`Archive ZIP refusée (${code}).`);
        this.name = 'ZipError';
    }
}

export interface ZipFile {
    /** Chemin dans l'archive, séparé par `/`. */
    name: string;
    size: number;
    read(): Promise<Uint8Array>;
}

export interface ZipLimits {
    maxEntries: number;
    /** Taille décompressée totale. */
    maxBytes: number;
}

const END_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const END_LENGTH = 22;
/** Commentaire d'archive le plus long, placé après la fin du répertoire. */
const MAX_COMMENT = 0xffff;

export function isZip(bytes: Uint8Array): boolean {
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

function endOfDirectory(view: DataView): number {
    const last = view.byteLength - END_LENGTH;
    for (let at = last; at >= Math.max(0, last - MAX_COMMENT); at--) {
        if (view.getUint32(at, true) === END_SIGNATURE) return at;
    }
    throw new ZipError('invalid');
}

async function inflate(data: Uint8Array, size: number): Promise<Uint8Array> {
    const stream = new DecompressionStream('deflate-raw');
    const writer = stream.writable.getWriter();
    // Une erreur d'écriture ressort aussi à la lecture : elle est traitée là.
    void writer
        .write(data as Uint8Array<ArrayBuffer>)
        .then(() => writer.close())
        .catch(() => undefined);
    const reader = stream.readable.getReader();
    const out = new Uint8Array(size);
    let length = 0;
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (length + value.length > size) {
                void reader.cancel().catch(() => undefined);
                throw new ZipError('invalid');
            }
            out.set(value, length);
            length += value.length;
        }
    } catch {
        throw new ZipError('invalid');
    }
    if (length !== size) throw new ZipError('invalid');
    return out;
}

/**
 * Ouvre une archive et liste ses fichiers (dossiers exclus), sans rien décompresser.
 * @throws ZipError archive abîmée, chiffrée, trop grande ou d'un format non pris en charge.
 */
export function openZip(bytes: Uint8Array, limits: ZipLimits): ZipFile[] {
    if (bytes.length < END_LENGTH) throw new ZipError('invalid');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const end = endOfDirectory(view);
    const count = view.getUint16(end + 10, true);
    let at = view.getUint32(end + 16, true);
    if (count === 0xffff || at === 0xffffffff) throw new ZipError('unsupported');
    if (count > limits.maxEntries) throw new ZipError('tooLarge');

    const files: ZipFile[] = [];
    let total = 0;
    for (let i = 0; i < count; i++) {
        if (at + 46 > bytes.length || view.getUint32(at, true) !== CENTRAL_SIGNATURE) throw new ZipError('invalid');
        const flags = view.getUint16(at + 8, true);
        const method = view.getUint16(at + 10, true);
        const crc = view.getUint32(at + 16, true);
        const packed = view.getUint32(at + 20, true);
        const size = view.getUint32(at + 24, true);
        const nameLength = view.getUint16(at + 28, true);
        const local = view.getUint32(at + 42, true);
        const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)).replace(/\\/g, '/');
        at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);

        if (flags & 1) throw new ZipError('encrypted');
        if (packed === 0xffffffff || size === 0xffffffff) throw new ZipError('unsupported');
        if (name.endsWith('/')) continue;
        total += size;
        if (total > limits.maxBytes) throw new ZipError('tooLarge');

        files.push({
            name,
            size,
            async read() {
                if (local + 30 > bytes.length || view.getUint32(local, true) !== LOCAL_SIGNATURE) throw new ZipError('invalid');
                const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
                const data = bytes.subarray(start, start + packed);
                if (data.length !== packed) throw new ZipError('invalid');
                if (method !== 0 && method !== 8) throw new ZipError('unsupported');
                const content = method === 0 ? data : await inflate(data, size);
                if (content.length !== size || crc32(content) !== crc) throw new ZipError('invalid');
                return content;
            }
        });
    }
    return files;
}
