import { describe, expect, it } from 'vitest';
import manifest from './corpus/manifest.json';
import { amountsInLine, parseAmountToken } from '@/features/ocr/parse/amount';
import { addDays, datesIn, isoDate } from '@/features/ocr/parse/date';
import { isQrIban, isValidIban, isValidQrr, isValidScor, mod10Recursive } from '@/features/ocr/parse/iban';
import { parseSwicoS1, parseSwissQr } from '@/features/ocr/parse/swiss-qr';

describe('montants suisses', () => {
    it('lit un morceau de texte de formulaire', () => {
        expect(parseAmountToken("1'234.50")).toBe(1234.5);
        expect(parseAmountToken('1’234')).toBe(1234);
        expect(parseAmountToken('23.-')).toBe(23);
        expect(parseAmountToken('12,50')).toBeNull();
        expect(parseAmountToken('abc')).toBeNull();
    });

    it('trouve les montants d’une ligne', () => {
        expect(amountsInLine("Total CHF 1'234.50")).toEqual([1234.5]);
        expect(amountsInLine('Summe 1 234,50 et 3.-')).toEqual([1234.5, 3]);
        expect(amountsInLine('N° 1234567.89')).toEqual([]);
        expect(amountsInLine('Rente CHF 13"737.97', 1_000_000)).toEqual([13737.97]);
    });
});

describe('dates', () => {
    it('valide le calendrier', () => {
        expect(isoDate(2026, 2, 29)).toBeNull();
        expect(isoDate(2028, 2, 29)).toBe('2028-02-29');
    });

    it('trouve les formats suisses et ISO', () => {
        expect(datesIn('le 07.12.26, ou 2026-12-01, ou 3/4/2026')).toEqual(['2026-12-01', '2026-12-07', '2026-04-03']);
    });

    it('ajoute des jours', () => {
        expect(addDays('2026-12-15', 30)).toBe('2027-01-14');
    });
});

describe('IBAN et références', () => {
    it('contrôle un IBAN et reconnaît un QR-IBAN', () => {
        expect(isValidIban('CH93 0076 2011 6238 5295 7')).toBe(true);
        expect(isValidIban('CH93 0076 2011 6238 5295 8')).toBe(false);
        expect(isValidIban('CH93 0076 2011 6238 529')).toBe(false);
        expect(isQrIban('CH93 0076 2011 6238 5295 7')).toBe(false);
        expect(isQrIban('CH44 3199 9123 0008 8901 2')).toBe(true);
    });

    it('contrôle les références QRR et SCOR', () => {
        expect(mod10Recursive('21000000000313947143000901')).toBe(7);
        expect(isValidQrr('210000000003139471430009017')).toBe(true);
        expect(isValidQrr('210000000003139471430009018')).toBe(false);
        expect(isValidScor('RF18 5390 0754 7034')).toBe(true);
        expect(isValidScor('RF19 5390 0754 7034')).toBe(false);
    });
});

describe('QR-facture', () => {
    const bills = manifest.documents.filter((d) => d.kind === 'qr-factures');

    it('lit exactement les 10 QR-factures du corpus (objectif O2 sur le contenu du QR)', () => {
        for (const document of bills) {
            const expected = document.expected as unknown as Record<string, string | number | null>;
            const read = parseSwissQr(expected.payload as string);
            expect(read.ok, document.id).toBe(true);
            if (!read.ok) continue;
            const bill = read.bill;
            expect(bill.iban).toBe(expected.iban);
            expect(bill.creditor.name).toBe(expected.creditorName);
            expect(bill.amount).toBe(expected.amount);
            expect(bill.currency).toBe(expected.currency);
            expect(bill.referenceType).toBe(expected.referenceType);
            expect(bill.reference).toBe(expected.reference);
            expect(bill.message).toBe(expected.message);
            expect(bill.billInformationRaw).toBe(expected.billInformation);
            expect(bill.debtor?.name).toBe('Camille Exemple');
            if (expected.dueDateSource === 'S1') {
                expect(bill.billInformation).toEqual({
                    invoiceNumber: expected.invoiceNumber,
                    invoiceDate: expected.invoiceDate,
                    paymentDays: expected.paymentDays,
                    dueDate: expected.dueDate
                });
            } else {
                expect(bill.billInformation).toBeNull();
            }
        }
    });

    it('refuse un QR qui n’est pas une QR-facture ou dont un contrôle échoue', () => {
        const payload = (bills[0].expected as { payload: string }).payload;
        const lines = payload.split('\r\n');
        const change = (index: number, value: string) => lines.map((line, i) => (i === index ? value : line)).join('\n');
        expect(parseSwissQr('https://exemple.ch')).toEqual({ ok: false, reason: 'not-swiss-qr' });
        expect(parseSwissQr(change(1, '0100'))).toEqual({ ok: false, reason: 'version' });
        expect(parseSwissQr(change(3, 'CH0000000000000000000'))).toEqual({ ok: false, reason: 'iban' });
        expect(parseSwissQr(change(18, '-5.00'))).toEqual({ ok: false, reason: 'amount' });
        expect(parseSwissQr(change(19, 'USD'))).toEqual({ ok: false, reason: 'currency' });
        expect(parseSwissQr(change(28, '000000000000000000000000001'))).toEqual({ ok: false, reason: 'reference' });
        expect(parseSwissQr(change(27, 'SCOR'))).toEqual({ ok: false, reason: 'reference' });
    });

    it('lit les informations Swico S1, avec escompte et `/` échappé', () => {
        expect(parseSwicoS1('//S1/10/A\\/7/11/261130/40/2:10;0:30')).toEqual({
            invoiceNumber: 'A/7',
            invoiceDate: '2026-11-30',
            paymentDays: 30,
            dueDate: '2026-12-30'
        });
        expect(parseSwicoS1('//S2/10/1')).toBeNull();
    });
});
