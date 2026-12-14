import { describe, expect, it } from 'vitest';
import { readDate, readLines, readMerchant, readPaymentKind, readReceipt, readTotal, readVat } from '@/features/ocr/receipt-parse';

const TODAY = '2026-12-05';

describe('lecture d’un ticket', () => {
    it('ticket romand : total après le sous-total et la TVA', () => {
        const text = [
            'MIGROS Lausanne',
            'Pain complet 3.20',
            'Lait 1.75',
            'Sous-total 4.95',
            'TVA 2.6% 0.13',
            'TOTAL CHF 4.95',
            'Carte 4.95',
            '04.12.2026 18:32'
        ].join('\n');
        expect(readReceipt(text, TODAY)).toMatchObject({ amount: 4.95, date: '2026-12-04' });
    });

    it('ticket alémanique : apostrophe des milliers, virgule et « Summe »', () => {
        const text = ['Coop Bern', "Zwischensumme 1'180,00", 'MWST 8.1% 95,58', "Summe CHF 1'234,50", '03.12.26'].join('\n');
        expect(readReceipt(text, TODAY)).toMatchObject({ amount: 1234.5, date: '2026-12-03' });
    });

    it('scontrino ticinese : « Totale » et « .- »', () => {
        expect(readTotal('Caffè 4.50\nTotale 12.-\nResto 8.00')).toBe(12);
        expect(readDate('Lugano, 1/12/2026', TODAY)).toBe('2026-12-01');
    });

    it('sans ligne de total, aucun montant plutôt qu’un montant au hasard', () => {
        expect(readTotal('Article 12.50\nArticle 7.80')).toBeNull();
        expect(readTotal('Total 0.00')).toBeNull();
    });

    it('écarte les dates impossibles, futures ou anciennes de plus de dix ans', () => {
        expect(readDate('31.02.2026', TODAY)).toBeNull();
        expect(readDate('06.12.2026', TODAY)).toBeNull();
        expect(readDate('01.01.2010', TODAY)).toBeNull();
        expect(readDate('Date 2026-11-30 Caisse 3', TODAY)).toBe('2026-11-30');
        expect(readDate('Commande 06.12.2026 livrée 02.12.2026', TODAY)).toBe('2026-12-02');
    });
});

describe('ticket enrichi (phase 3)', () => {
    const cash = [
        'Boulangerie du Château',
        'Rue du Marché 5, 2800 Delémont',
        'Date 04.12.2026 08:12',
        'Croissant 2.40',
        'Pain 1l 4.80',
        'Sous-total 7.20',
        'Montant à payer 7.20',
        'dont TVA 2.6% 0.18',
        'Espèces 20.00',
        'Rendu 12.80'
    ].join('\n');

    it('en espèces, le montant remis n’est pas le total', () => {
        expect(readReceipt(cash, TODAY)).toEqual({
            amount: 7.2,
            date: '2026-12-04',
            merchant: 'Boulangerie du Château',
            paymentKind: 'cash',
            lines: [
                { label: 'Croissant', amount: 2.4 },
                { label: 'Pain 1l', amount: 4.8 }
            ],
            vat: [{ rate: 2.6, amount: 0.18 }]
        });
        expect(readTotal('Kaffee 4.50\nKarte 4.50')).toBe(4.5);
    });

    it('moyen de paiement : TWINT avant carte, sinon rien', () => {
        expect(readPaymentKind('Total 12.00\nTWINT 12.00')).toBe('twint');
        expect(readPaymentKind('Summe 9.90\nKarte Maestro 9.90')).toBe('carte');
        expect(readPaymentKind('Total 3.00')).toBeNull();
    });

    it('commerçant : saute un en-tête générique, une adresse ou une ligne chiffrée', () => {
        expect(readMerchant('QUITTUNG\nCoop Pronto\nBahnhofstr. 1')).toBe('Coop Pronto');
        expect(readMerchant('12.50\n04.12.2026')).toBeNull();
    });

    it('lignes gardées seulement si la somme tombe juste', () => {
        expect(readLines('Pain 3.20\nLait 1.75\nTotal 4.95', 4.95)).toHaveLength(2);
        expect(readLines('Pain 3.20\nLait 1.70\nTotal 4.95', 4.95)).toEqual([]);
        expect(readLines('Pain 4.95\nTotal 4.95', 4.95)).toEqual([]);
    });
});

describe('TVA du ticket (lot 4, phase 3)', () => {
    it('lit un taux par ligne nommée ou sous un titre de TVA, taux suisses seulement', () => {
        const text = [
            'Migros',
            'Pain 3.20',
            'Vin 18.50',
            'Total 21.70',
            'MWST  Satz  Basis  MWST',
            'A  2.6%  3.20  0.08',
            'B  8.1%  18.50  1.39'
        ].join('\n');
        expect(readVat(text, 21.7)).toEqual([
            { rate: 2.6, amount: 0.08 },
            { rate: 8.1, amount: 1.39 }
        ]);
        expect(readVat('TVA 8.1% incluse 0.36\nTotal 4.80', 4.8)).toEqual([{ rate: 8.1, amount: 0.36 }]);
        expect(readVat('Rabais 10.0% 1.20\nTotal 12.00', 12)).toEqual([]);
        expect(readVat('TVA 19.0% 1.90', 11.9)).toEqual([]);
    });
});
