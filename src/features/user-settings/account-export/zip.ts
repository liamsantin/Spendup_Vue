/**
 * Archive ZIP minimale, sans compression (méthode « stored ») : assez pour l'export de compte, sans dépendance.
 * Noms de fichiers en UTF-8 (bit 11), dates DOS de l'instant de création.
 */

export type ZipEntry = { name: string; data: Uint8Array | string };

const encoder = new TextEncoder();

/** Limites d'une archive ZIP sans extension ZIP64 : 65 535 fichiers, 4 Gio. */
export const ZIP_MAX_ENTRIES = 0xffff;
export const ZIP_MAX_BYTES = 0xffffffff;

export class ZipTooLargeError extends Error {
    constructor() {
        super("L'export est trop volumineux pour une seule archive. Écrivez-nous pour le recevoir autrement.");
        this.name = 'ZipTooLargeError';
    }
}

let crcTable: Uint32Array | null = null;

function table(): Uint32Array {
    if (crcTable) return crcTable;
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
        let c = n;
        for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
    }
    return crcTable;
}

/** CRC-32 (polynôme IEEE) d'un tableau d'octets. */
export function crc32(bytes: Uint8Array): number {
    const t = table();
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) crc = t[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; day: number } {
    const year = Math.max(1980, date.getFullYear());
    return {
        time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
        day: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
    };
}

/**
 * Construit une archive ZIP.
 * @param entries Fichiers (nom avec `/` pour les dossiers, contenu texte en UTF-8 ou octets).
 * @param now Date posée sur chaque fichier.
 * @returns Les octets de l'archive.
 * @throws ZipTooLargeError au-delà des limites d'une archive sans ZIP64.
 */
export function createZip(entries: readonly ZipEntry[], now = new Date()): Uint8Array<ArrayBuffer> {
    if (entries.length > ZIP_MAX_ENTRIES) throw new ZipTooLargeError();
    const { time, day } = dosDateTime(now);
    const locals: Uint8Array[] = [];
    const centrals: Uint8Array[] = [];
    let offset = 0;

    for (const entry of entries) {
        const name = encoder.encode(entry.name);
        const data = typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
        const crc = crc32(data);

        const local = new Uint8Array(30 + name.length);
        const lv = new DataView(local.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(6, 0x0800, true);
        lv.setUint16(8, 0, true);
        lv.setUint16(10, time, true);
        lv.setUint16(12, day, true);
        lv.setUint32(14, crc, true);
        lv.setUint32(18, data.length, true);
        lv.setUint32(22, data.length, true);
        lv.setUint16(26, name.length, true);
        lv.setUint16(28, 0, true);
        local.set(name, 30);

        const central = new Uint8Array(46 + name.length);
        const cv = new DataView(central.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(8, 0x0800, true);
        cv.setUint16(10, 0, true);
        cv.setUint16(12, time, true);
        cv.setUint16(14, day, true);
        cv.setUint32(16, crc, true);
        cv.setUint32(20, data.length, true);
        cv.setUint32(24, data.length, true);
        cv.setUint16(28, name.length, true);
        cv.setUint32(42, offset, true);
        central.set(name, 46);

        locals.push(local, data);
        centrals.push(central);
        offset += local.length + data.length;
    }

    const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
    if (offset + centralSize > ZIP_MAX_BYTES) throw new ZipTooLargeError();
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    const out = new Uint8Array(offset + centralSize + end.length);
    let position = 0;
    for (const part of [...locals, ...centrals, end]) {
        out.set(part, position);
        position += part.length;
    }
    return out;
}
