/**
 * Contenu du fichier d'export de compte (décision P6) : un ZIP avec le JSON complet, le CSV des transactions, un
 * fichier d'explication et, depuis la V2, les PDF dans `documents/` avec leur index (`documents.ts`).
 */
import type { AccountExport, AccountExportRow } from '@/features/auth/types';
import { buildCsv, type CsvValue } from '@/utils/helpers/csv';
import { createZip, type ZipEntry } from '@/features/user-settings/account-export/zip';

/** Marque d'ordre des octets UTF-8 : le CSV s'ouvre directement dans Excel. */
const BOM = String.fromCharCode(0xfeff);

/** Table des transactions, sortie aussi en CSV. */
export const TRANSACTIONS_TABLE = 'financial_transaction';

export type AccountExportTexts = {
    /** Texte du fichier d'explication (déjà traduit). */
    readme: string;
};

function csvValue(value: unknown): CsvValue {
    if (value == null) return null;
    if (typeof value === 'string' || typeof value === 'number') return value;
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    return JSON.stringify(value);
}

/**
 * CSV d'une table : une colonne par clé rencontrée, dans l'ordre d'apparition.
 * @param rows Lignes de la table.
 * @returns Le CSV (séparateur `;`, BOM UTF-8), ou `null` si la table est vide.
 */
export function tableCsv(rows: readonly AccountExportRow[]): string | null {
    if (!rows.length) return null;
    const header: string[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
        for (const key of Object.keys(row)) {
            if (!seen.has(key)) {
                seen.add(key);
                header.push(key);
            }
        }
    }
    return (
        BOM +
        buildCsv(
            header,
            rows.map((row) => header.map((key) => csvValue(row[key])))
        )
    );
}

/**
 * Nom du fichier téléchargé : `donnees-AAAA-MM-JJ.zip`.
 * @param generatedAt Date de l'export (ISO).
 */
export function exportFileName(generatedAt: string): string {
    const day = /^\d{4}-\d{2}-\d{2}/.exec(generatedAt)?.[0] ?? new Date().toISOString().slice(0, 10);
    return `donnees-${day}.zip`;
}

/**
 * Construit l'archive de l'export.
 * @param data Export déjà déchiffré.
 * @param texts Textes traduits.
 * @param now Date posée sur les fichiers de l'archive.
 * @param documents Fichiers ajoutés après les données (PDF et index de `documents/`).
 * @returns Les octets du ZIP.
 */
export function buildAccountExportZip(
    data: AccountExport,
    texts: AccountExportTexts,
    now = new Date(),
    documents: readonly ZipEntry[] = []
): Uint8Array<ArrayBuffer> {
    const entries: ZipEntry[] = [
        { name: 'LISEZMOI.txt', data: texts.readme },
        { name: 'donnees.json', data: JSON.stringify(data, null, 2) }
    ];
    const transactions = tableCsv(data.tables[TRANSACTIONS_TABLE] ?? []);
    if (transactions) entries.push({ name: 'transactions.csv', data: transactions });
    return createZip([...entries, ...documents], now);
}

/**
 * Propose le ZIP au téléchargement.
 * @param bytes Octets de l'archive.
 * @param fileName Nom du fichier.
 */
export function downloadZip(bytes: Uint8Array<ArrayBuffer>, fileName: string): void {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    // Révocation différée : certains moteurs (Safari / WKWebView) lisent le blob après `click()`.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
