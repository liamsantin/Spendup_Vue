import { describe, expect, it } from 'vitest';
import { demoOcrSampleFile, demoOcrSamplePages } from '@/features/demo/ocr-samples/documents';
import { textPdf } from '@/features/demo/ocr-samples/pdf-writer';
import { demoSampleStatementRows } from '@/features/demo/imports/sample';
import { pageLines } from '@/features/ocr/document';
import { readStatementPages } from '@/features/ocr/readers/account-statement';
import { readLoanText } from '@/features/ocr/readers/loan-contract';
import { readSecuritiesText } from '@/features/ocr/readers/securities';
import { readLeaseText } from '@/features/ocr/readers/lease';

const today = new Date(2026, 11, 8);
const lines = (kind: Parameters<typeof demoOcrSamplePages>[0]) => demoOcrSamplePages(kind, today).flatMap((page) => pageLines(page));

describe('documents d’exemple de la démo (lot 4, phase 6)', () => {
    it('PDF valide : en-tête, table des renvois exacte, accents en WinAnsi', () => {
        const bytes = textPdf([{ lines: [{ cells: [[0, 'Régie (exemple) d’essai']] }] }]);
        const text = String.fromCharCode(...bytes);
        expect(text.startsWith('%PDF-1.4')).toBe(true);
        expect(text).toContain('(R\xe9gie \\(exemple\\) d\x92essai) Tj');
        const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
        expect(text.slice(xref, xref + 4)).toBe('xref');
        const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]));
        offsets.forEach((offset, index) => expect(text.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true));
    });

    it('fichier PDF nommé', () => {
        const file = demoOcrSampleFile('loan', 'contrat.pdf', today);
        expect(file.name).toBe('contrat.pdf');
        expect(file.type).toBe('application/pdf');
        expect(file.size).toBeGreaterThan(500);
    });

    it('relevé : les opérations du CSV d’exemple, soldes cohérents, report et total ignorés', () => {
        const reading = readStatementPages(demoOcrSamplePages('statement', today));
        const expected = demoSampleStatementRows(today);
        expect(reading.card).toBe(false);
        expect(reading.rows.map((row) => [row.label, row.amount, row.balance])).toEqual(
            expected.map((row) => [row.label, row.amount, row.balance])
        );
        expect(reading.rows.every((row) => !row.doubtful)).toBe(true);
        expect(reading.rows[0].date).toBe('2026-11-20');
    });

    it('crédit privé : banque de démo, montant, taux, durée, mensualité', () => {
        expect(readLoanText(lines('loan'))).toEqual({
            kind: 'loan',
            lender: 'UBS',
            amount: 25000,
            interestRate: 5.9,
            startDate: '2027-01-01',
            endDate: '2031-12-31',
            durationMonths: 60,
            monthlyPayment: 482.15,
            yearlyAmortization: null,
            tranches: []
        });
    });

    it('avis d’exécution : instrument de démo par ISIN, frais additionnés', () => {
        expect(readSecuritiesText(lines('execution'))).toEqual({
            kind: 'execution',
            side: 'buy',
            isin: 'CH0237935652',
            name: 'iShares Core SPI ETF',
            quantity: 10,
            price: 141.5,
            fees: 10.06,
            total: 1425.06,
            date: '2026-12-05',
            currency: 'CHF'
        });
    });

    it('bail : régie de démo, loyer net + charges, début, préavis', () => {
        expect(readLeaseText(lines('lease'))).toEqual({
            kind: 'lease',
            landlord: 'Régie du Lac',
            rent: 150,
            netRent: 140,
            charges: 10,
            startDate: '2027-01-01',
            noticeMonths: 1,
            newRent: null,
            effectiveFrom: null
        });
    });

    it('avis de hausse : loyer de démo actuel, nouveau loyer, date d’effet', () => {
        expect(readLeaseText(lines('rentIncrease'))).toMatchObject({
            kind: 'increase',
            landlord: 'Régie du Lac',
            rent: 1850,
            newRent: 1895,
            effectiveFrom: '2027-04-01'
        });
    });
});
