import { describe, expect, it } from 'vitest';
import manifest from './corpus/manifest.json';
import { pageLines } from '@/features/ocr/document';
import { parseSwissQr } from '@/features/ocr/parse/swiss-qr';
import { dueDateFromText, invoiceNumberFromText, readBillQr, readBillText } from '@/features/ocr/readers/bill';
import { readPolicyText } from '@/features/ocr/readers/insurance-policy';

const qrBills = manifest.documents.filter((d) => d.kind === 'qr-factures');

describe('lignes d’une page', () => {
    it('regroupe les mots par ligne, de haut en bas et de gauche à droite', () => {
        const lines = pageLines({
            page: 1,
            tokens: [
                { text: '12.50', x: 300, w: 30, y: 700, h: 10 },
                { text: 'Total', x: 50, w: 30, y: 702, h: 10 },
                { text: 'Garage', x: 50, w: 40, y: 800, h: 12 }
            ]
        });
        expect(lines).toEqual(['Garage', 'Total 12.50']);
    });
});

describe('lecteur de factures', () => {
    it('prend l’échéance S1 du QR quand elle existe', () => {
        const document = qrBills.find((d) => (d.expected as { dueDateSource: string }).dueDateSource === 'S1')!;
        const expected = document.expected as { payload: string; dueDate: string; amount: number; invoiceNumber: string };
        const read = parseSwissQr(expected.payload);
        if (!read.ok) throw new Error('QR attendu');
        expect(readBillQr(read.bill)).toMatchObject({
            source: 'qr',
            amount: expected.amount,
            dueDate: expected.dueDate,
            dueDateSource: 'S1',
            invoiceNumber: expected.invoiceNumber
        });
    });

    it('sans S1, lit l’échéance sur le texte de la facture', () => {
        const document = qrBills.find((d) => (d.expected as { dueDateSource: string }).dueDateSource === 'texte')!;
        const expected = document.expected as { payload: string; dueDate: string };
        const [y, m, d] = expected.dueDate.split('-');
        const read = parseSwissQr(expected.payload);
        if (!read.ok) throw new Error('QR attendu');
        const bill = readBillQr(read.bill, ['Facture F-123456', `Payable jusqu'au ${d}.${m}.${y} (30 jours net)`]);
        expect(bill).toMatchObject({ dueDate: expected.dueDate, dueDateSource: 'text', invoiceNumber: 'F-123456' });
    });

    it('calcule l’échéance depuis la date de facture et le délai net', () => {
        expect(dueDateFromText(['Rechnungsdatum: 01.11.2026', 'Zahlbar innert 30 Tagen netto'])).toBe('2026-12-01');
        expect(dueDateFromText(['Scadenza 15.12.2026'])).toBe('2026-12-15');
        expect(dueDateFromText(['Merci'])).toBeNull();
    });

    it('lit une facture sans QR : créancier, IBAN, référence, total, échéance, numéro', () => {
        const bill = readBillText([
            'Cabinet Modèle',
            'Rue du Marché 31, 1950 Sion',
            'Facture n° 2026-118',
            'Date : 03.11.2026',
            'Consultation 150.00',
            'Total CHF 180.00',
            'Payable jusqu’au 03.12.2026',
            'IBAN CH93 0076 2011 6238 5295 7',
            'Référence RF18 5390 0754 7034'
        ]);
        expect(bill).toEqual({
            source: 'text',
            creditorName: 'Cabinet Modèle',
            iban: 'CH9300762011623852957',
            amount: 180,
            currency: 'CHF',
            reference: 'RF18539007547034',
            referenceType: 'SCOR',
            message: null,
            invoiceNumber: '2026-118',
            dueDate: '2026-12-03',
            dueDateSource: 'text'
        });
    });

    it('ne prend pas un mot quelconque pour un numéro de facture', () => {
        expect(invoiceNumberFromText(['Facture pour vos services'])).toBeNull();
    });
});

describe('lecteur de polices', () => {
    it('lit les valeurs d’une police du corpus (texte)', () => {
        for (const document of manifest.documents.filter((d) => d.kind === 'polices')) {
            const expected = document.expected as {
                insurer: string;
                policyNumber: string;
                annualPremium: number;
                start: string;
                end: string;
                deductible: number;
            };
            const date = (iso: string) => iso.split('-').reverse().join('.');
            const amount = (value: number) => value.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
            const lines = [
                expected.insurer,
                'Camille Exemple',
                'Police Assurance ménage',
                `Numéro de police ${expected.policyNumber}`,
                `Début du contrat ${date(expected.start)}`,
                `Échéance du contrat ${date(expected.end)}`,
                `Franchise ${expected.deductible ? `CHF ${amount(expected.deductible)}` : 'aucune'}`,
                `Prime annuelle (timbre compris) CHF ${amount(expected.annualPremium)}`,
                'Délai de résiliation : 3 mois avant l’échéance'
            ];
            expect(readPolicyText(lines), document.id).toMatchObject({
                insurer: expected.insurer,
                policyNumber: expected.policyNumber,
                premium: expected.annualPremium,
                frequency: 'annuel',
                startDate: expected.start,
                endDate: expected.end,
                deductible: expected.deductible,
                noticeMonths: 3
            });
        }
    });

    it('lit une prime mensuelle en allemand', () => {
        expect(
            readPolicyText(['Versicherung Beispiel AG', 'Policennummer: 77.123.4', 'Monatsprämie CHF 42.50', 'Selbstbehalt keine'])
        ).toMatchObject({
            policyNumber: '77.123.4',
            premium: 42.5,
            frequency: 'mensuel',
            deductible: 0
        });
    });
});
