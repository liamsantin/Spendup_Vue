/**
 * PDF de l'export de compte (roadmap Conformité, phase 7 V2) : le contenu de chaque fichier actif de la table `file`
 * est chargé comme pour l'ouvrir (copie locale de l'app de bureau, sinon téléchargement, puis déchiffrement du Coffre)
 * et rangé dans `documents/`. Un index (`documents/index.csv`) relie chaque fichier de l'archive à sa ligne et dit
 * pourquoi un document manque.
 */
import type { AccountExport, AccountExportRow } from '@/features/auth/types';
import { FileContentElsewhereError, FileContentLockedError, readableKind } from '@/features/files/content';
import type { FileKind } from '@/features/files/kinds';
import { isCipher } from '@/features/vault/crypto';
import type { ZipEntry } from '@/features/user-settings/account-export/zip';
import { buildCsv } from '@/utils/helpers/csv';
import { AppError } from '@/utils/errors/app-error';

/** Dossier des documents (PDF et photos) dans l'archive. */
export const DOCUMENTS_DIR = 'documents';

/** Index des documents, toujours écrit quand la table `file` a des lignes. */
export const DOCUMENTS_INDEX = `${DOCUMENTS_DIR}/index.csv`;

/** Table des fichiers (nom SQL ; l'export démo la reprend sous le même nom). */
export const FILE_TABLE = 'file';

/** Longueur maximale d'un nom de fichier dans l'archive, extension comprise. */
const MAX_NAME_LENGTH = 120;

const BOM = String.fromCharCode(0xfeff);

/**
 * Raison d'un document absent de l'archive :
 * - `notActive` : dans la corbeille ou archivé (l'API ne sert que les fichiers actifs) ;
 * - `elsewhere` : contenu gardé seulement sur un autre poste (app de bureau) ;
 * - `locked` : chiffré par le Coffre et illisible avec la clé de cet appareil ;
 * - `missing` : contenu introuvable sur le serveur ;
 * - `error` : chargement impossible (réseau, serveur).
 */
export type DocumentSkipReason = 'notActive' | 'elsewhere' | 'locked' | 'missing' | 'error';

export type ExportDocument = {
    publicId: string;
    /** Nom affiché (déjà déchiffré), ou vide s'il est illisible. */
    name: string;
    /** Chemin dans l'archive, ou `null` si le document n'y est pas. */
    path: string | null;
    reason: DocumentSkipReason | null;
    /** Poste qui garde le contenu (`elsewhere`). */
    device?: string;
};

/** Chargement d'un fichier lisible, PDF ou photo (`loadReadableFile` sans garde locale). */
export type DocumentLoader = (publicId: string) => Promise<Blob>;

export type DocumentProgress = (done: number, total: number) => void;

export type DocumentsIndexTexts = {
    /** En-têtes de l'index : fichier dans l'archive, identifiant, nom, état. */
    header: readonly [string, string, string, string];
    /** État d'une ligne (inclus ou raison de l'absence). */
    status: (document: ExportDocument) => string;
};

export type CollectedDocuments = { entries: ZipEntry[]; documents: ExportDocument[] };

/** Colonne SQL (export de l'API) ou propriété camelCase (export démo). */
function field(row: AccountExportRow, snake: string, camel: string): unknown {
    return row[snake] ?? row[camel];
}

function text(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

/** Actif : statut `Active` (`active` en démo) et pas dans la corbeille. */
export function isActiveFile(row: AccountExportRow): boolean {
    const status = text(field(row, 'status', 'status')).toLowerCase();
    return (status === '' || status === 'active') && field(row, 'deleted_at', 'deletedAt') == null;
}

/**
 * Nom sûr pour l'archive : sans dossier ni caractère interdit sous Windows, terminé par l'extension du contenu.
 * @param name Nom d'origine.
 * @param fallback Nom de repli (identifiant public) si le nom est vide ou illisible.
 * @param kind Type du contenu : `.pdf`, `.jpg` ou `.png`.
 */
export function safeDocumentName(name: string, fallback: string, kind: FileKind = 'pdf'): string {
    const cleaned = name.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_').replace(/^[\s.]+|[\s.]+$/g, '');
    const base = (cleaned || fallback).replace(/\.(pdf|jpe?g|png|heic|heif)$/i, '');
    return `${base.slice(0, MAX_NAME_LENGTH - 4)}.${kind}`;
}

/** Ajoute « (2) », « (3) »… si le nom est déjà pris (comparaison sans casse, comme Windows et macOS). */
function uniquePath(used: Set<string>, name: string): string {
    const dot = name.lastIndexOf('.');
    const base = name.slice(0, dot);
    const extension = name.slice(dot);
    let candidate = `${DOCUMENTS_DIR}/${name}`;
    for (let n = 2; used.has(candidate.toLowerCase()); n += 1) candidate = `${DOCUMENTS_DIR}/${base} (${n})${extension}`;
    used.add(candidate.toLowerCase());
    return candidate;
}

function skipReason(e: unknown): Pick<ExportDocument, 'reason' | 'device'> {
    if (e instanceof FileContentElsewhereError) return { reason: 'elsewhere', device: e.deviceName };
    if (e instanceof FileContentLockedError) return { reason: 'locked' };
    if (AppError.fromUnknown(e).status === 404) return { reason: 'missing' };
    return { reason: 'error' };
}

/**
 * Charge le contenu des fichiers de l'export, un par un. Un échec n'arrête pas l'export : le document est noté
 * absent avec sa raison (l'export de l'heure est déjà consommé).
 * @param data Export déjà déchiffré (noms lisibles).
 * @param load Chargement d'un fichier lisible (PDF ou photo).
 * @param unreadableLabel Marqueur d'un champ illisible : un tel nom est remplacé par l'identifiant public.
 * @param onProgress Avancement (documents traités, total à charger).
 */
export async function collectDocuments(
    data: AccountExport,
    load: DocumentLoader,
    unreadableLabel: string,
    onProgress?: DocumentProgress
): Promise<CollectedDocuments> {
    const rows = data.tables[FILE_TABLE] ?? [];
    const entries: ZipEntry[] = [];
    const documents: ExportDocument[] = [];
    const used = new Set<string>();
    const total = rows.filter(isActiveFile).length;
    let done = 0;
    if (total) onProgress?.(0, total);

    for (const row of rows) {
        const publicId = text(field(row, 'public_id', 'publicId'));
        const rawName = text(field(row, 'name_original', 'nameOriginal'));
        const name = rawName === unreadableLabel || isCipher(rawName) ? '' : rawName;
        if (!publicId || !isActiveFile(row)) {
            documents.push({ publicId, name, path: null, reason: 'notActive' });
            continue;
        }
        try {
            const blob = await load(publicId);
            const path = uniquePath(used, safeDocumentName(name, publicId, readableKind(blob)));
            entries.push({ name: path, data: new Uint8Array(await blob.arrayBuffer()) });
            documents.push({ publicId, name, path, reason: null });
        } catch (e: unknown) {
            documents.push({ publicId, name, path: null, ...skipReason(e) });
        }
        done += 1;
        onProgress?.(done, total);
    }
    return { entries, documents };
}

/**
 * Index des documents : une ligne par fichier de la table `file`, présent ou non dans l'archive.
 * @returns Le CSV (séparateur `;`, BOM UTF-8).
 */
export function documentsIndexCsv(documents: readonly ExportDocument[], texts: DocumentsIndexTexts): string {
    return (
        BOM +
        buildCsv(
            texts.header,
            documents.map((document) => [document.path ?? '', document.publicId, document.name, texts.status(document)])
        )
    );
}
