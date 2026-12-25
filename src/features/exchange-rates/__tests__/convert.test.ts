import { describe, expect, it } from 'vitest';
import {
    amountIn,
    convertAmount,
    convertedTotal,
    findRate,
    formatRate,
    obtainedRate,
    proposedReceived,
    roundCents
} from '@/features/exchange-rates/convert';
import type { ExchangeRate } from '@/features/exchange-rates/types';

const eur: ExchangeRate = { currency: 'EUR', rate: 0.9281, rateDate: '2026-12-18', source: 'ecb' };

describe('total de soldes', () => {
    const rates = [
        { currency: 'EUR', rate: 0.9277, rateDate: '2026-12-23', source: 'ecb' as const },
        { currency: 'GBP', rate: 1.1077940843, rateDate: '2026-12-23', source: 'ecb' as const }
    ];

    it('convertit chaque solde puis additionne, et dit quels cours ont servi', () => {
        const rows = [
            { amount: 100, currency: 'CHF' },
            { amount: 10.05, currency: 'EUR' },
            { amount: 10.05, currency: 'EUR' }
        ];
        // deux fois 9.323385, arrondi à 9.32 : 18.64, et non 18.64677 arrondi à 18.65
        expect(convertedTotal('CHF', rows, rates)).toEqual({ total: 118.64, rates: [rates[0]], missing: [] });
        expect(amountIn('CHF', rows[1], rates)).toBe(9.32);
    });

    it('laisse hors du total une devise sans cours connu, et la rend à part', () => {
        const rows = [
            { amount: 100, currency: 'CHF' },
            { amount: 10, currency: 'USD' },
            { amount: 5.5, currency: 'USD' }
        ];
        expect(convertedTotal('CHF', rows, rates)).toEqual({ total: 100, rates: [], missing: [{ currency: 'USD', amount: 15.5 }] });
        expect(amountIn('CHF', rows[1], rates)).toBeNull();
    });

    it('tombe au centime sur un gros solde', () => {
        // 0.9277 / 0.83743 × 1 234 567.89, calculé sans arrondi intermédiaire
        expect(amountIn('CHF', { amount: 1_234_567.89, currency: 'GBP' }, rates)).toBe(1_367_647.01);
    });
});

describe('cours de change', () => {
    it('arrondit au centime, la moitié s’éloignant de zéro', () => {
        expect(roundCents(0.005)).toBe(0.01);
        expect(roundCents(-0.005)).toBe(-0.01);
        expect(roundCents(1.005)).toBe(1.01);
        expect(roundCents(2.675)).toBe(2.68);
        expect(roundCents(10.49499)).toBe(10.49);
        expect(Object.is(roundCents(-0.001), 0)).toBe(true);
    });

    it('convertit un montant en une seule fois', () => {
        expect(convertAmount(60, 0.9281)).toBe(55.69);
        expect(convertAmount(-60, 0.9281)).toBe(-55.69);
    });

    it('ne donne aucun cours pour une devise absente, jamais 0 ni 1', () => {
        const rates = { base: 'CHF', date: '2026-12-20', rates: [eur] };
        expect(findRate(rates, 'EUR')).toBe(eur);
        expect(findRate(rates, 'USD')).toBeNull();
        expect(findRate(null, 'EUR')).toBeNull();
    });

    it('déduit le taux obtenu hors frais', () => {
        expect(obtainedRate(105, 5, 107.45)).toBe(1.0745);
        expect(obtainedRate(100, null, 107.45)).toBe(1.0745);
        expect(obtainedRate(300, 0, 100)).toBe(0.333333);
        expect(obtainedRate(5, 5, 10)).toBeNull();
        expect(obtainedRate(null, 0, 10)).toBeNull();
        expect(obtainedRate(100, 0, null)).toBeNull();
        expect(obtainedRate(100, 0, 0)).toBeNull();
    });

    it('propose le montant reçu sur ce qui est changé, frais retirés', () => {
        expect(proposedReceived(105, 5, eur)).toBe(92.81);
        expect(proposedReceived(5, 5, eur)).toBeNull();
        expect(proposedReceived(100, 0, null)).toBeNull();
        expect(proposedReceived(null, 0, eur)).toBeNull();
    });

    it('affiche un taux avec 4 à 6 décimales', () => {
        expect(formatRate(0.9281)).toBe('0.9281');
        expect(formatRate(1.5)).toBe('1.5000');
        expect(formatRate(1.0745612)).toBe('1.074561');
    });
});
