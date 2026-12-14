import { describe, expect, it } from 'vitest';
import { isPdfFileName, pdfStatementCsvText, pdfStatementImportFile, pdfStatementMapping } from '@/features/imports/pdf-statement';
import type { StatementReading } from '@/features/ocr/readers/account-statement';

const reading = (withBalance: boolean): StatementReading => ({
    card: false,
    source: 'text',
    rows: [
        {
            date: '2026-12-02',
            label: 'Achat; "carte"',
            amount: -64.35,
            balance: withBalance ? 3135.65 : null,
            currency: null,
            doubtful: false
        },
        { date: '2026-12-05', label: 'Salaire', amount: 5400, balance: withBalance ? 8535.65 : null, currency: null, doubtful: true }
    ]
});

describe('relevé PDF → import CSV (phase 6)', () => {
    it('reconnaît un PDF par son nom', () => {
        expect(isPdfFileName('releve.PDF')).toBe(true);
        expect(isPdfFileName('releve.csv')).toBe(false);
    });

    it('CSV : dates ISO, montant signé au point, solde, champs entre guillemets si besoin', () => {
        expect(pdfStatementCsvText(reading(true))).toBe(
            'date;label;amount;balance\r\n2026-12-02;"Achat; ""carte""";-64.35;3135.65\r\n2026-12-05;Salaire;5400.00;8535.65\r\n'
        );
        expect(pdfStatementCsvText(reading(false)).split('\r\n')[0]).toBe('date;label;amount');
    });

    it('mapping fixe par index : jamais débit / crédit avec un montant signé', () => {
        const mapping = pdfStatementMapping(true);
        expect(mapping).toMatchObject({ separator: ';', headerRow: 1, dateFormat: 'yyyy-MM-dd', decimalSeparator: '.', invertSign: false });
        expect(mapping.columns).toMatchObject({ operationDate: '#0', label: '#1', amount: '#2', balance: '#3', debit: null, credit: null });
        expect(pdfStatementMapping(false).columns?.balance).toBeNull();
    });

    it('fichier CSV nommé comme le PDF', async () => {
        const { file, mapping } = pdfStatementImportFile(reading(false), 'Releve-12.pdf');
        expect(file.name).toBe('Releve-12.csv');
        expect(file.type).toBe('text/csv');
        expect((await file.text()).replace(/^﻿/, '')).toContain('2026-12-05;Salaire;5400.00');
        expect(mapping.columns?.balance).toBeNull();
    });
});

describe('relevé PDF multi-devises → colonne devise', () => {
    it('ajoute la colonne devise (mappée) seulement si une ligne en porte une', async () => {
        const multi: StatementReading = {
            card: false,
            source: 'text',
            rows: [
                { date: '2026-12-02', label: 'Hôtel', amount: -120, balance: null, currency: 'EUR', doubtful: false },
                { date: '2026-12-03', label: 'Migros', amount: -30, balance: null, currency: null, doubtful: false }
            ]
        };
        expect(pdfStatementCsvText(multi)).toBe(
            'date;label;amount;currency\r\n2026-12-02;Hôtel;-120.00;EUR\r\n2026-12-03;Migros;-30.00;\r\n'
        );
        const { mapping } = pdfStatementImportFile(multi, 'r.pdf');
        expect(mapping.columns?.currency).toBe('#3');
        expect(pdfStatementMapping(true, true).columns?.currency).toBe('#4');
        expect(pdfStatementMapping(true).columns?.currency).toBeNull();
    });
});
