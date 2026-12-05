import { describe, expect, it } from 'vitest';
import { readDate, readReceipt, readTotal } from '@/features/files/ocr/receipt-parse';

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
        expect(readReceipt(text, TODAY)).toEqual({ amount: 4.95, date: '2026-12-04' });
    });

    it('ticket alémanique : apostrophe des milliers, virgule et « Summe »', () => {
        const text = ['Coop Bern', "Zwischensumme 1'180,00", 'MWST 8.1% 95,58', "Summe CHF 1'234,50", '03.12.26'].join('\n');
        expect(readReceipt(text, TODAY)).toEqual({ amount: 1234.5, date: '2026-12-03' });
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
