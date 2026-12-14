/**
 * Relevé PDF (lot 4, phase 6) : le PDF est lu sur l'appareil, ses opérations deviennent un CSV fabriqué en mémoire,
 * envoyé à `POST /api/imports` avec un mapping fixe. Le PDF lui-même n'est jamais envoyé ; les lignes passent ensuite
 * par la même revue qu'un import CSV ou XLSX (doublons, règles, annulation). Aucun nouvel endpoint.
 */
import type { StatementReading } from '@/features/ocr/readers/account-statement';
import type { ImportMapping } from '@/features/imports/types';

/** Taille maximale d'un relevé PDF lu sur l'appareil. */
export const IMPORT_PDF_MAX_BYTES = 20 * 1024 * 1024;

export const IMPORT_PDF_ACCEPT = '.pdf,application/pdf';

export function isPdfFileName(name: string): boolean {
    return /\.pdf$/i.test(name.trim());
}

/** Mapping du CSV fabriqué : colonnes par index, dates ISO, point décimal, montant déjà signé. */
export function pdfStatementMapping(withBalance: boolean, withCurrency = false): ImportMapping {
    return {
        separator: ';',
        headerRow: 1,
        dateFormat: 'yyyy-MM-dd',
        decimalSeparator: '.',
        invertSign: false,
        columns: {
            operationDate: '#0',
            label: '#1',
            amount: '#2',
            balance: withBalance ? '#3' : null,
            valueDate: null,
            debit: null,
            credit: null,
            currency: withCurrency ? (withBalance ? '#4' : '#3') : null,
            category: null,
            tier: null,
            paymentMethod: null
        }
    };
}

/** Champ CSV : guillemets doublés, champ entre guillemets s'il contient `;`, `"` ou un saut de ligne. */
function csvField(value: string): string {
    const flat = value.replace(/[\r\n]+/g, ' ');
    return /[;"]/.test(flat) ? `"${flat.replace(/"/g, '""')}"` : flat;
}

/**
 * Texte CSV des opérations lues (`date;label;amount[;balance][;currency]`). La devise n'est écrite que si au moins une
 * ligne en porte une : la revue d'import signale alors une ligne dans une autre devise que le compte.
 */
export function pdfStatementCsvText(reading: StatementReading): string {
    const withBalance = reading.rows.some((row) => row.balance !== null);
    const withCurrency = reading.rows.some((row) => !!row.currency);
    const header = ['date', 'label', 'amount', ...(withBalance ? ['balance'] : []), ...(withCurrency ? ['currency'] : [])];
    const lines = [header.join(';')];
    for (const row of reading.rows) {
        const fields = [row.date, csvField(row.label), row.amount.toFixed(2)];
        if (withBalance) fields.push(row.balance === null ? '' : row.balance.toFixed(2));
        if (withCurrency) fields.push(row.currency ?? '');
        lines.push(fields.join(';'));
    }
    return lines.join('\r\n') + '\r\n';
}

/** Le CSV fabriqué comme fichier d'import (même nom que le PDF, extension `.csv`) et son mapping. */
export function pdfStatementImportFile(reading: StatementReading, pdfName: string): { file: File; mapping: ImportMapping } {
    const withBalance = reading.rows.some((row) => row.balance !== null);
    const withCurrency = reading.rows.some((row) => !!row.currency);
    const base = pdfName.trim().replace(/\.pdf$/i, '') || 'releve';
    const file = new File(['﻿' + pdfStatementCsvText(reading)], `${base}.csv`, { type: 'text/csv' });
    return { file, mapping: pdfStatementMapping(withBalance, withCurrency) };
}
