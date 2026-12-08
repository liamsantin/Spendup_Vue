/**
 * Texte des documents gardé sur l'appareil pour la recherche (lot 4, décision D2) : il suit le fichier, donc il est
 * compris dans l'export de compte, lisible (déchiffré sur l'appareil pour un fichier du Coffre).
 */
import type { ZipEntry } from '@/features/user-settings/account-export/zip';
import { DOCUMENTS_DIR } from '@/features/user-settings/account-export/documents';

export const CONTENT_INDEX_FILE = `${DOCUMENTS_DIR}/recherche.json`;

export type ExportedIndexEntry = { publicId: string; kind: string | null; unread: boolean; text: string };

/** Entrée de l'archive, ou `null` si rien n'est indexé sur cet appareil. */
export function contentIndexEntry(entries: readonly ExportedIndexEntry[]): ZipEntry | null {
    if (!entries.length) return null;
    const rows = entries.map(({ publicId, kind, unread, text }) => ({ publicId, kind, unread, text }));
    return { name: CONTENT_INDEX_FILE, data: `${JSON.stringify(rows, null, 2)}\n` };
}
