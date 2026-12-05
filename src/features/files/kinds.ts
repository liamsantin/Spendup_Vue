/**
 * Types de fichiers acceptés : PDF et photos de justificatifs (JPEG, PNG). Le type stocké est l'extension de l'API
 * (`file.extension`) ; un contenu chiffré par le Coffre est opaque pour le serveur, son type est déclaré à l'envoi.
 */

export type FileKind = 'pdf' | 'jpg' | 'png';

export const FILE_KIND_MIME: Record<FileKind, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    png: 'image/png'
};

/** Attribut `accept` des sélecteurs de fichiers : PDF et photos (HEIC converti en JPEG avant l'envoi). */
export const FILE_UPLOAD_ACCEPT = 'application/pdf,.pdf,image/jpeg,image/png,image/heic,image/heif,.jpg,.jpeg,.png,.heic,.heif';

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Marques ISO-BMFF des images HEIC / HEIF (`ftyp` à l'octet 4). */
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1', 'avif']);

function startsWith(bytes: Uint8Array, magic: readonly number[]): boolean {
    return bytes.length >= magic.length && magic.every((byte, index) => bytes[index] === byte);
}

/** Type reconnu par les premiers octets d'un contenu en clair, ou `null`. */
export function sniffKind(bytes: Uint8Array): FileKind | null {
    if (startsWith(bytes, PDF_MAGIC)) return 'pdf';
    if (startsWith(bytes, JPEG_MAGIC)) return 'jpg';
    if (startsWith(bytes, PNG_MAGIC)) return 'png';
    return null;
}

/** Vrai pour une image HEIC / HEIF (photo d'iPhone) : marque `ftyp` lue dans les octets. */
export function looksLikeHeic(bytes: Uint8Array): boolean {
    if (bytes.length < 12) return false;
    const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    if (ftyp !== 'ftyp') return false;
    return HEIC_BRANDS.has(String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]));
}

/** Type d'un fichier d'après son extension API ; inconnue ou absente : `pdf` (fichiers d'avant les photos). */
export function kindOfExtension(extension: string | null | undefined): FileKind {
    const value = (extension ?? '').trim().toLowerCase();
    if (value === 'jpg' || value === 'jpeg') return 'jpg';
    if (value === 'png') return 'png';
    return 'pdf';
}

/** Type d'un blob d'après son MIME, ou `null`. */
export function kindOfMime(type: string | null | undefined): FileKind | null {
    const mime = (type ?? '').split(';')[0].trim().toLowerCase();
    if (mime === FILE_KIND_MIME.pdf) return 'pdf';
    if (mime === FILE_KIND_MIME.jpg || mime === 'image/jpg') return 'jpg';
    if (mime === FILE_KIND_MIME.png) return 'png';
    return null;
}

export function isImageKind(kind: FileKind | null | undefined): kind is 'jpg' | 'png' {
    return kind === 'jpg' || kind === 'png';
}

/** Vrai si le fichier décrit par l'API est une photo. */
export function isImageFile(file: { extension?: string | null; mimeType?: string | null }): boolean {
    return isImageKind(kindOfExtension(file.extension)) || isImageKind(kindOfMime(file.mimeType));
}

const KNOWN_SUFFIX = /\.(pdf|jpe?g|png|heic|heif)$/i;

/** Remplace l'extension connue d'un nom par celle du type (`photo.HEIC` → `photo.jpg`). */
export function withKindExtension(name: string, kind: FileKind): string {
    const base = name.replace(KNOWN_SUFFIX, '');
    return `${base || 'document'}.${kind}`;
}

/** Octets de tête d'un blob (16 suffisent pour reconnaître le type). */
export async function headBytes(blob: Blob, count = 16): Promise<Uint8Array> {
    const slice = blob.slice(0, count);
    if (typeof slice.arrayBuffer === 'function') return new Uint8Array(await slice.arrayBuffer());
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
        reader.onerror = () => reject(reader.error ?? new Error('Lecture du fichier impossible.'));
        reader.readAsArrayBuffer(slice);
    });
}

/** Type d'un fichier à envoyer : son MIME, sinon ses premiers octets ; `pdf` à défaut. */
export async function uploadKindOf(file: Blob): Promise<FileKind> {
    return kindOfMime(file.type) ?? sniffKind(await headBytes(file)) ?? 'pdf';
}
