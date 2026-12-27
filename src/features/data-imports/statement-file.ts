/**
 * Transactions d'un import de données : un CSV par compte, fabriqué en mémoire et confié à l'import de relevés, qui repère
 * les doublons, applique les règles et peut être annulé. Même principe que pour un relevé PDF (`imports/pdf-statement.ts`).
 */
import type { TransactionBatch } from '@/features/data-imports/plan';
import type { ImportMapping } from '@/features/imports/types';
import { buildCsv } from '@/utils/helpers/csv';

const COLUMNS = ['operationDate', 'valueDate', 'label', 'amount', 'category', 'tier', 'paymentMethod'] as const;

/** Colonnes par rang, dates ISO, point décimal, montant déjà signé. */
function statementMapping(): ImportMapping {
    return {
        encoding: 'utf-8',
        separator: ';',
        headerRow: 1,
        dateFormat: 'yyyy-MM-dd',
        decimalSeparator: '.',
        invertSign: false,
        columns: {
            ...Object.fromEntries(COLUMNS.map((column, index) => [column, `#${index}`])),
            debit: null,
            credit: null,
            currency: null,
            balance: null
        }
    };
}

export function statementImportFile(batch: TransactionBatch, sourceName: string): { file: File; mapping: ImportMapping } {
    const rows = batch.rows.map((row) => [
        row.date,
        row.valueDate,
        row.label,
        row.amount.toFixed(2),
        row.category,
        row.tier,
        row.paymentMethod
    ]);
    const base = sourceName.replace(/\.[^.]+$/, '').slice(0, 120);
    // Un nom de compte peut contenir un caractère interdit dans un nom de fichier.
    const account = batch.accountName.replace(/[\\/:*?"<>|]+/g, ' ').trim();
    const file = new File(['\uFEFF', buildCsv(COLUMNS, rows)], `${base} - ${account}.csv`, { type: 'text/csv' });
    return { file, mapping: statementMapping() };
}
