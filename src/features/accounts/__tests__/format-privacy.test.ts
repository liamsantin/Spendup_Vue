import { afterEach, describe, expect, it } from 'vitest';
import {
    formatAccountBalance,
    formatAmountNumber,
    MASKED_AMOUNT,
    resolveAccountBalanceDisplay,
    splitAmountParts,
    withAmountSign
} from '@/features/accounts/format';
import { formatAssetAmount } from '@/features/assets/format';
import { formatBudgetAmount, formatPercentUsed } from '@/features/budgets/format';
import { formatOccurrenceAmount } from '@/features/calendar/occurrences';
import { formatSignedMoney } from '@/features/investments/format';
import { formatPercentRepaid } from '@/features/liabilities/format';
import { formatPercent, formatSignedDelta, splitHeroAmount } from '@/features/net-worth/format';
import { formatSavingsGoalAmount } from '@/features/savings-goals/format';
import { formatSignedAmountDelta } from '@/features/transactions/format';
import { setDisplayPreferences, userListPageSize, userMessageDuration } from '@/features/user-settings/display-preferences';

afterEach(() => setDisplayPreferences(null));

describe('masquage des montants sensibles (centralisé dans les formats)', () => {
    it('affiche les montants quand le réglage est désactivé', () => {
        expect(formatAccountBalance(48688.55, 'CHF')).toBe('48’688.55 CHF');
        expect(splitAmountParts(-1650)).toEqual({ sign: '−', main: '1’650', decimals: '.00' });
        expect(withAmountSign('+', formatAccountBalance(12, 'CHF'))).toBe('+12.00 CHF');
    });

    it('masque tous les formats de montant, sans signe ni décimales', () => {
        setDisplayPreferences({ hideSensitiveAmounts: true });
        expect(formatAccountBalance(48688.55, 'CHF')).toBe(MASKED_AMOUNT);
        expect(formatAmountNumber(10)).toBe(MASKED_AMOUNT);
        expect(splitAmountParts(-1650)).toEqual({ sign: '', main: MASKED_AMOUNT, decimals: null });
        expect(resolveAccountBalanceDisplay(10, 'CHF', false)).toEqual({ text: MASKED_AMOUNT, hidden: false });
        // patrimoine, budgets, objectifs, actifs, placements, transactions, calendrier
        expect(splitHeroAmount(284800, 'CHF')).toEqual({ sign: '', main: MASKED_AMOUNT, decimals: null, currency: 'CHF' });
        expect(formatSignedDelta(-350, 'CHF')).toBe(MASKED_AMOUNT);
        expect(formatBudgetAmount(100, 'CHF')).toBe(MASKED_AMOUNT);
        expect(formatSavingsGoalAmount(100, 'CHF')).toBe(MASKED_AMOUNT);
        expect(formatAssetAmount(100)).toBe(MASKED_AMOUNT);
        expect(formatSignedMoney(-5, 'CHF')).toBe(MASKED_AMOUNT);
        expect(formatSignedAmountDelta(5, 'CHF')).toBe(MASKED_AMOUNT);
        expect(formatOccurrenceAmount(-20, 'CHF')).toBe(MASKED_AMOUNT);
    });

    it('`reveal` garde le montant lisible (saisie, export)', () => {
        setDisplayPreferences({ hideSensitiveAmounts: true });
        expect(formatAccountBalance(1, 'EUR', undefined, { reveal: true })).toBe('1.00 EUR');
        expect(formatAmountNumber(1, { reveal: true })).toBe('1.00');
    });

    it('un champ caché du compte reste un tiret, même sans le réglage', () => {
        expect(resolveAccountBalanceDisplay(10, 'CHF', true)).toEqual({ text: '—', hidden: true });
    });
});

describe('centimes, durée des messages et pagination (réglages d’affichage)', () => {
    it('sans centimes : montants affichés arrondis à l’unité, saisie (`reveal`) inchangée', () => {
        setDisplayPreferences({ showCents: false });
        expect(formatAccountBalance(48688.55, 'CHF')).toBe('48’689 CHF');
        expect(formatAmountNumber(-1650.4)).toBe('−1’650');
        expect(splitAmountParts(1650.75)).toEqual({ sign: '', main: '1’651', decimals: null });
        expect(formatAccountBalance(48688.55, 'CHF', undefined, { reveal: true })).toBe('48’688.55 CHF');
    });

    it('durée des messages en % de la durée normale ; éléments par page des réglages', () => {
        expect(userMessageDuration(8000)).toBe(8000);
        expect(userListPageSize()).toBe(50);
        setDisplayPreferences({ messageDurationPercent: 250, listPageSize: 100 });
        expect(userMessageDuration(8000)).toBe(20000);
        expect(userListPageSize()).toBe(100);
        setDisplayPreferences({ messageDurationPercent: 50 });
        expect(userMessageDuration(8000)).toBe(8000);
    });
});

describe('pourcentages dans la locale complète des réglages', () => {
    it('`fr` de l’interface devient `fr-CH` (région des réglages)', () => {
        setDisplayPreferences({ locale: 'fr-CH' });
        const frCh = new Intl.NumberFormat('fr-CH', { maximumFractionDigits: 2 }).format(1234.5);
        expect(formatPercentUsed(1234.5, 'fr')).toBe(`${frCh} %`);
        expect(formatPercentRepaid(1234.5, 'fr')).toBe(`${frCh} %`);
    });

    it('suit une locale réglée sur `de-CH`', () => {
        setDisplayPreferences({ locale: 'de-CH' });
        expect(formatPercent(12.34, 'de-CH')).toBe('12.3 %');
        expect(formatPercent(12.34)).toBe('12.3 %');
    });
});
