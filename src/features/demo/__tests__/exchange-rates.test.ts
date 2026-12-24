import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from '@/features/accounts/types';
import type { Budget } from '@/features/budgets/types';
import type { MonthInsights } from '@/features/dashboard/insights';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import type { ExchangeRates } from '@/features/exchange-rates';
import type { NetWorthOverview } from '@/features/net-worth/types';
import type { SavingsGoal } from '@/features/savings-goals/types';
import type { Transaction } from '@/features/transactions/types';

const get = <T>(url: string) => handleDemoRequest('GET', url) as T;
const balance = (publicId: string) => get<Account>(`/api/accounts/${publicId}`).currentBalance;
const transfer = (extra: Record<string, unknown> = {}) => ({
    type: 'transfert',
    accountPublicId: 'ACCCOUR',
    counterpartyAccountPublicId: 'ACCEURO',
    label: 'Change',
    amount: 105,
    operationDate: '2026-11-13',
    ...extra
});

describe('devises en démo', () => {
    beforeEach(() => {
        // samedi 14 novembre 2026 : mois de référence de la démo, aucune date ne glisse
        vi.useFakeTimers({ now: new Date(2026, 10, 14, 12), toFake: ['Date'] });
        resetDemoDb();
    });
    afterEach(() => vi.useRealTimers());

    it('donne des cours figés, sans citer la BCE, au dernier jour ouvré', () => {
        const result = get<ExchangeRates>('/api/exchange-rates?base=CHF&date=2026-11-14');
        expect(result.rates.map((row) => row.currency)).toEqual(['EUR', 'GBP', 'USD']);
        expect(result.rates[0]).toEqual({ currency: 'EUR', rate: 0.93, rateDate: '2026-11-13', source: 'demo' });
        expect(() => get('/api/exchange-rates?base=CHF&date=2026-11-15')).toThrow('futur');
        expect(() => get('/api/exchange-rates?base=JPY')).toThrow('Devise non prise en charge');
    });

    it('exige le montant reçu d’un transfert entre devises et n’écrit rien sans lui', () => {
        const before = balance('ACCCOUR');
        expect(() => handleDemoRequest('POST', '/api/transactions', transfer())).toThrow('exige le montant reçu');
        expect(() => handleDemoRequest('POST', '/api/transactions', transfer({ counterpartyAmount: 107, feeAmount: 105 }))).toThrow(
            'inférieurs au montant débité'
        );
        expect(() =>
            handleDemoRequest('POST', '/api/transactions', transfer({ counterpartyAccountPublicId: 'ACCSAVE', counterpartyAmount: 105 }))
        ).toThrow('que pour un transfert entre devises');
        expect(balance('ACCCOUR')).toBe(before);
    });

    it('débite et crédite chaque compte dans sa devise, à la création, à la modification et à la suppression', () => {
        const [francs, euros] = [balance('ACCCOUR')!, balance('ACCEURO')!];
        const created = handleDemoRequest(
            'POST',
            '/api/transactions',
            transfer({ counterpartyAmount: 107.5, feeAmount: 5 })
        ) as Transaction;
        expect(created.exchange).toEqual({ counterpartyAmount: 107.5, counterpartyCurrency: 'EUR', feeAmount: 5, rate: 1.075 });
        expect(balance('ACCCOUR')).toBeCloseTo(francs - 105, 2);
        expect(balance('ACCEURO')).toBeCloseTo(euros + 107.5, 2);

        handleDemoRequest('PUT', `/api/transactions/${created.publicId}`, { ...created, amount: 210, counterpartyAmount: 215 });
        expect(balance('ACCCOUR')).toBeCloseTo(francs - 210, 2);
        expect(balance('ACCEURO')).toBeCloseTo(euros + 215, 2);

        handleDemoRequest('DELETE', `/api/transactions/${created.publicId}`);
        expect(balance('ACCCOUR')).toBeCloseTo(francs, 2);
        expect(balance('ACCEURO')).toBeCloseTo(euros, 2);
    });

    it('compte l’achat en euros et les frais du change dans le mois', () => {
        const month = get<MonthInsights>('/api/insights/month?month=2026-11&currency=CHF');
        expect(month.otherCurrencies).toEqual([]);
        expect(month.convertedCurrencies).toEqual([
            {
                original: { currency: 'EUR', actualIncome: 0, actualExpense: 38.2, plannedIncome: 0, plannedExpense: 0 },
                converted: { currency: 'CHF', actualIncome: 0, actualExpense: 35.53, plannedIncome: 0, plannedExpense: 0 }
            }
        ]);
        expect(month.expenseByCategory.find((row) => row.categoryPublicId === 'CATMRKT')?.amount).toBe(35.53);
        // les frais n'ont pas de catégorie
        expect(month.expenseByCategory.find((row) => row.categoryPublicId === null)?.amount).toBeGreaterThanOrEqual(5);
    });

    it('convertit la dépense dans le budget de sa catégorie, avec son montant d’origine', () => {
        const budget = get<Budget>('/api/budgets/BDGFOOD');
        expect(budget.otherCurrencies).toEqual([{ currency: 'EUR', amount: 38.2, convertedAmount: 35.53 }]);
        expect(budget.spentAmount).toBe(86.4 + 35.53);
        expect(get<Budget>('/api/budgets/BDGFUN1').otherCurrencies).toBeNull();
    });

    it('convertit le compte en euros dans le patrimoine, au cours du jour', () => {
        const worth = get<NetWorthOverview>('/api/net-worth');
        expect(worth.excluded).toEqual([]);
        expect(worth.converted).toEqual([
            {
                currency: 'EUR',
                rate: 0.93,
                rateDate: '2026-11-13',
                source: 'demo',
                accountsCount: 1,
                assetsCount: 0,
                liabilitiesCount: 0,
                amount: 412.5,
                convertedAmount: 383.63
            }
        ]);
        const francs = demoDb()
            .accounts.filter((item) => item.currency === 'CHF' && !item.isFamily)
            .reduce((sum, item) => sum + (item.currentBalance ?? 0), 0);
        expect(worth.totalAccounts).toBeCloseTo(francs + 383.63, 2);
    });

    it('compte dans un objectif ce qui est arrivé sur son compte, dans sa devise', () => {
        const goal = handleDemoRequest('POST', '/api/savings-goals', {
            name: 'Voyage',
            targetAmount: 1000,
            currency: 'EUR',
            accountPublicId: 'ACCEURO'
        }) as SavingsGoal;
        handleDemoRequest(
            'POST',
            '/api/transactions',
            transfer({ counterpartyAmount: 107.5, feeAmount: 5, savingsGoalPublicId: goal.publicId })
        );
        expect(get<SavingsGoal>(`/api/savings-goals/${goal.publicId}`).contributedAmount).toBe(107.5);
    });
});
