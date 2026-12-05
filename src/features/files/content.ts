import { FILE_PDF_MIME } from '@/features/files/types';
import { isImageKind, kindOfMime, type FileKind } from '@/features/files/kinds';
import { filesApi } from '@/features/files/api';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { useFileSyncStore } from '@/features/files/sync/sync-store';
import { AppError } from '@/utils/errors/app-error';
import { isTauri } from '@/utils/helpers/platform-helpers';

/** Message quand un PDF chiffré ne peut pas être ouvert sur cet appareil (Coffre fermé ou autre clé). */
export const FILE_CONTENT_LOCKED_MESSAGE = 'Ce document est chiffré par votre Coffre et ne peut pas être ouvert sur cet appareil.';

export class FileContentLockedError extends Error {
    constructor() {
        super(FILE_CONTENT_LOCKED_MESSAGE);
        this.name = 'FileContentLockedError';
    }
}

/** Le contenu n'est que sur un autre poste (synchro de l'app de bureau) : le fichier est affiché grisé. */
export class FileContentElsewhereError extends Error {
    constructor(readonly deviceName: string) {
        super(`Ce document est seulement sur « ${deviceName} ».`);
        this.name = 'FileContentElsewhereError';
    }
}

/** Raison du 409 de `GET /api/files/{id}/content` quand le contenu n'est que sur un poste. */
export const CONTENT_LOCAL_ONLY_REASON = 'content_local_only';

function elsewhereFrom(e: unknown): FileContentElsewhereError | null {
    const err = AppError.fromUnknown(e);
    const details = err.details as { reason?: string; device?: { name?: string } | null } | undefined;
    if (err.status !== 409 || details?.reason !== CONTENT_LOCAL_ONLY_REASON) return null;
    return new FileContentElsewhereError(details.device?.name ?? 'un autre appareil');
}

export type LoadContentOptions = {
    /** `false` : ne pas garder dans le dossier local un fichier téléchargé (export de compte). Vrai par défaut. */
    keep?: boolean;
};

/**
 * Contenu tel que stocké (scellé si chiffré) : copie du dossier local d'abord (app de bureau), sinon téléchargement.
 * Un fichier en ligne ouvert depuis l'app de bureau est gardé dans le dossier (« fichier à la demande »), sauf avec
 * `keep: false`.
 * @throws FileContentElsewhereError si le contenu n'est que sur un autre poste.
 */
export async function loadStoredContent(publicId: string, options: LoadContentOptions = {}): Promise<Blob> {
    const sync = isTauri() ? useFileSyncStore() : null;
    const local = await sync?.readLocal(publicId);
    if (local) return local;
    let raw: Blob;
    try {
        raw = await filesApi.getContent(publicId);
    } catch (e: unknown) {
        throw elsewhereFrom(e) ?? e;
    }
    const known = options.keep === false ? undefined : sync?.remote.get(publicId);
    if (sync && known) await sync.keepDownloaded(known, raw).catch(() => undefined);
    return raw;
}

/**
 * Charge un fichier (copie locale ou téléchargement) et le déchiffre si le Coffre l’a chiffré. Le blob renvoyé porte
 * le type MIME de son contenu : `application/pdf`, `image/jpeg` ou `image/png`.
 * @param publicId Identifiant public du fichier.
 * @param options Voir `loadStoredContent`.
 * @throws FileContentLockedError si le contenu est chiffré et indéchiffrable ici.
 * @throws FileContentElsewhereError si le contenu n'est que sur un autre poste.
 */
export async function loadReadableFile(publicId: string, options: LoadContentOptions = {}): Promise<Blob> {
    const raw = await loadStoredContent(publicId, options);
    const readable = await useVaultStore().decryptFile(raw, publicId);
    if (!readable) throw new FileContentLockedError();
    return isImageKind(kindOfMime(readable.type)) ? readable : asPdfBlob(readable);
}

/**
 * Charge un PDF pour un lecteur qui en a besoin (zones d’une déclaration). Le blob renvoyé a toujours le MIME PDF.
 * @param publicId Identifiant public du fichier.
 * @param options Voir `loadStoredContent`.
 */
export async function loadReadablePdf(publicId: string, options: LoadContentOptions = {}): Promise<Blob> {
    return asPdfBlob(await loadReadableFile(publicId, options));
}

function pdfMime(type: string): boolean {
    return type.split(';')[0].trim().toLowerCase() === FILE_PDF_MIME;
}

/** Le viewer natif n’affiche un blob dans l’iframe que si le MIME est `application/pdf`. */
export function asPdfBlob(blob: Blob): Blob {
    if (pdfMime(blob.type)) return blob;
    return new Blob([blob], { type: FILE_PDF_MIME });
}

/** Extension d’un contenu lisible, pour nommer un fichier exporté. */
export function readableKind(blob: Blob): FileKind {
    return kindOfMime(blob.type) ?? 'pdf';
}
