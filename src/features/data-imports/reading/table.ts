import type { ImportRow } from '@/features/imports/reading/csv';

/** Plafonds d'un import de données. La lecture se fait dans la mémoire de l'onglet. */
export const DATA_FILE_MAX_BYTES = 5 * 1024 * 1024;
export const DATA_FILE_MAX_UNPACKED_BYTES = 40 * 1024 * 1024;
export const DATA_FILE_MAX_ENTRIES = 1000;
export const DATA_TABLE_MAX_ROWS = 2000;
export const DATA_TABLE_MAX_COLUMNS = 100;
/** Lignes de titre, d'en-tête et vides tolérées en plus des lignes de données. */
export const DATA_TABLE_EXTRA_ROWS = 200;
/** Assez pour la plus longue note d'un tiers. */
export const DATA_CELL_MAX_LENGTH = 4100;

/** Feuille d'un classeur, ou fichier CSV. */
export interface SourceTable {
    /** Rang dans le fichier : identifie la feuille pendant tout l'import. */
    id: number;
    /** Nom de la feuille, ou du fichier CSV sans son extension. */
    name: string;
    kind: 'csv' | 'excel';
    rows: ImportRow[];
    encoding: string | null;
    separator: string | null;
    /** CSV : contenu brut, pour le relire avec un autre encodage ou un autre séparateur. */
    bytes: Uint8Array | null;
}

export interface SourceFile {
    name: string;
    tables: SourceTable[];
}
