import { FILE_MAX_BYTES } from '@/features/files/types';
import { FILE_KIND_MIME, headBytes, looksLikeHeic, sniffKind, withKindExtension, type FileKind } from '@/features/files/kinds';

/** `%PDF` — un `.pdf` renommé qui n’est pas un PDF est rejeté. */
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46] as const;

export type PdfValidationCode = 'required' | 'tooLarge' | 'notPdf';

export type PdfValidationResult = { ok: true } | { ok: false; code: PdfValidationCode };

export async function hasPdfMagicBytes(file: Blob): Promise<boolean> {
    const bytes = await headBytes(file, PDF_MAGIC.length);
    if (bytes.length < PDF_MAGIC.length) return false;
    return PDF_MAGIC.every((value, index) => bytes[index] === value);
}

/** Pour les écrans qui lisent le PDF lui-même (import d'une déclaration) : PDF seulement. */
export async function validatePdfFile(file: File | null | undefined): Promise<PdfValidationResult> {
    if (!file || file.size === 0) return { ok: false, code: 'required' };
    if (file.size > FILE_MAX_BYTES) return { ok: false, code: 'tooLarge' };
    if (!(await hasPdfMagicBytes(file))) return { ok: false, code: 'notPdf' };
    return { ok: true };
}

/** Plus grand côté d'une photo envoyée, en pixels : un ticket reste lisible, le quota est épargné. */
export const PHOTO_MAX_SIDE = 2000;
/** Qualité JPEG de la photo réencodée. */
export const PHOTO_QUALITY = 0.85;
/** Taille maximale d'une photo avant réduction (au-delà, le décodage ferait souffrir l'appareil). */
export const PHOTO_SOURCE_MAX_BYTES = 50 * 1024 * 1024;

export type UploadPreparationCode = 'required' | 'tooLarge' | 'unsupported' | 'unreadable';

export type PreparedUpload = { ok: true; file: File; kind: FileKind } | { ok: false; code: UploadPreparationCode };

/** Décode une image et la réencode en JPEG réduit. Injectable pour les tests (jsdom n'a pas de canvas). */
export type PhotoEncoder = (source: Blob) => Promise<Blob>;
/** Convertit une photo HEIC en JPEG pleine taille. */
export type HeicConverter = (source: Blob) => Promise<Blob>;

export type PrepareUploadDeps = {
    encodePhoto?: PhotoEncoder;
    convertHeic?: HeicConverter;
};

/** Dimensions réduites : le plus grand côté ramené à `max`, proportions gardées, jamais agrandi. */
export function fitWithin(width: number, height: number, max = PHOTO_MAX_SIDE): { width: number; height: number } {
    const scale = Math.min(1, max / Math.max(width, height, 1));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Réduction dans le navigateur : orientation EXIF appliquée, fond blanc (PNG transparent), JPEG. Le réencodage retire
 * les métadonnées de la photo (position GPS comprise).
 */
export const encodePhotoInBrowser: PhotoEncoder = async (source) => {
    const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
    try {
        const { width, height } = fitWithin(bitmap.width, bitmap.height);
        if (typeof OffscreenCanvas !== 'undefined') {
            const canvas = new OffscreenCanvas(width, height);
            const context = canvas.getContext('2d');
            if (!context) throw new Error('canvas');
            context.fillStyle = '#fff';
            context.fillRect(0, 0, width, height);
            context.drawImage(bitmap, 0, 0, width, height);
            return await canvas.convertToBlob({ type: FILE_KIND_MIME.jpg, quality: PHOTO_QUALITY });
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('canvas');
        context.fillStyle = '#fff';
        context.fillRect(0, 0, width, height);
        context.drawImage(bitmap, 0, 0, width, height);
        return await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('canvas'))), FILE_KIND_MIME.jpg, PHOTO_QUALITY)
        );
    } finally {
        bitmap.close();
    }
};

/**
 * HEIC : décodage natif d'abord (Safari), sinon `heic2any`, chargé à la demande et exécuté dans l'appareil
 * (aucun envoi : la bibliothèque est servie par Spend.Up et la CSP ferme toute autre adresse).
 */
export const convertHeicInBrowser: HeicConverter = async (source) => {
    try {
        const bitmap = await createImageBitmap(source);
        bitmap.close();
        return source;
    } catch {
        const { default: heic2any } = await import('heic2any');
        const converted = await heic2any({ blob: source, toType: FILE_KIND_MIME.jpg, quality: 0.92 });
        return Array.isArray(converted) ? converted[0] : converted;
    }
};

/**
 * Prépare un fichier choisi pour l'envoi : un PDF passe tel quel ; une photo (JPEG, PNG, HEIC) est réduite à
 * {@link PHOTO_MAX_SIDE} px et réencodée en JPEG. Tout se fait dans l'appareil.
 */
export async function prepareUploadFile(file: File | null | undefined, deps: PrepareUploadDeps = {}): Promise<PreparedUpload> {
    if (!file || file.size === 0) return { ok: false, code: 'required' };
    const head = await headBytes(file);
    const kind = sniffKind(head);
    if (kind === 'pdf') {
        return file.size > FILE_MAX_BYTES ? { ok: false, code: 'tooLarge' } : { ok: true, file, kind };
    }
    const heic = !kind && looksLikeHeic(head);
    if (!kind && !heic) return { ok: false, code: 'unsupported' };
    if (file.size > PHOTO_SOURCE_MAX_BYTES) return { ok: false, code: 'tooLarge' };

    let encoded: Blob;
    try {
        const source = heic ? await (deps.convertHeic ?? convertHeicInBrowser)(file) : file;
        encoded = await (deps.encodePhoto ?? encodePhotoInBrowser)(source);
    } catch {
        return { ok: false, code: 'unreadable' };
    }
    if (encoded.size > FILE_MAX_BYTES) return { ok: false, code: 'tooLarge' };
    const name = withKindExtension(file.name, 'jpg');
    return {
        ok: true,
        kind: 'jpg',
        file: new File([encoded], name, { type: FILE_KIND_MIME.jpg, lastModified: file.lastModified })
    };
}
