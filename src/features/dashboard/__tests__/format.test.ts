import { describe, expect, it } from 'vitest';
import type { Account } from '@/features/accounts/types';
import {
    greetingPeriod,
    pickPrimaryCurrency,
    sumVisibleBalances,
    monthToDateRanges,
    percentChange,
    summarizeFlows,
    topExpenseCategories,
    upcomingDues,
    splitHeroAmount,
    formatShortDayMonth,
    selectMonthBudgets,
    summarizeBudgets
} from '@/features/dashboard/format';

function account(partial: Partial<Account> = {}): Account {
    return {
        publicId: 'acc-1',
        name: 'Compte',
        type: 'courant',
        currency: 'CHF',
        initialBalance: 0,
        currentBalance: 100,
        iban: null,
        accountNumber: null,
        color: null,
        institutionTierPublicId: null,
        institutionName: null,
        bank: null,
        isPrimary: false,
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: null,
        isOwned: true,
        myRole: 'owner',
        hiddenFields: [],
        ...partial
    };
}

describe('dashboard format', () => {
    it('somme les soldes visibles par devise', () => {
        const totals = sumVisibleBalances([
            account({ publicId: 'a', currentBalance: 100, currency: 'CHF', isPrimary: true }),
            account({ publicId: 'b', currentBalance: 50, currency: 'CHF' }),
            account({ publicId: 'c', currentBalance: 20, currency: 'EUR' }),
            account({ publicId: 'd', currentBalance: 999, isActive: false }),
            account({ publicId: 'e', currentBalance: 40, hiddenFields: ['balance'] }),
            account({ publicId: 'f', currentBalance: null })
        ]);
        expect(totals).toEqual([
            { currency: 'CHF', amount: 150 },
            { currency: 'EUR', amount: 20 }
        ]);
    });

    it('privilégie la devise du compte principal', () => {
        const accounts = [
            account({ publicId: 'eur', currency: 'EUR', currentBalance: 80, isPrimary: false }),
            account({ publicId: 'chf', currency: 'CHF', currentBalance: 10, isPrimary: true })
        ];
        expect(pickPrimaryCurrency(accounts, sumVisibleBalances(accounts))).toBe('CHF');
    });

    it('découpe la journée pour le salut', () => {
        expect(greetingPeriod(new Date(2026, 8, 9, 8))).toBe('morning');
        expect(greetingPeriod(new Date(2026, 8, 9, 15))).toBe('afternoon');
        expect(greetingPeriod(new Date(2026, 8, 9, 21))).toBe('evening');
    });
});

describe('dashboard : chiffres du mois', () => {
    const tx = (type: string, amount: number | null, categoryPublicId: string | null = null, currency = 'CHF') => ({
        type,
        amount,
        currency,
        categoryPublicId
    });

    it('compare au même jour du mois précédent, borné à sa fin', () => {
        expect(monthToDateRanges(new Date(2026, 9, 10))).toEqual({
            current: { from: '2026-10-01', to: '2026-10-10' },
            previous: { from: '2026-09-01', to: '2026-09-10' }
        });
        expect(monthToDateRanges(new Date(2026, 2, 31)).previous).toEqual({ from: '2026-02-01', to: '2026-02-28' });
        expect(monthToDateRanges(new Date(2026, 0, 15)).previous).toEqual({ from: '2025-12-01', to: '2025-12-15' });
    });

    it('somme revenus et dépenses de la devise, sans transferts ni montants masqués', () => {
        const flows = summarizeFlows(
            [
                tx('revenu', 6250),
                tx('depense', 1890),
                tx('depense', 45.5),
                tx('transfert', 500),
                tx('depense', null),
                tx('depense', 99, null, 'EUR')
            ],
            'CHF'
        );
        expect(flows).toEqual({ income: 6250, expense: 1935.5, net: 4314.5, count: 3 });
    });

    it('variation en % ; null sans base', () => {
        expect(percentChange(120, 100)).toBe(20);
        expect(percentChange(80, 100)).toBe(-20);
        expect(percentChange(50, 0)).toBeNull();
    });

    it('top catégories avec regroupement « Autres »', () => {
        const rows = topExpenseCategories(
            [tx('depense', 50, 'a'), tx('depense', 30, 'b'), tx('depense', 10, 'c'), tx('depense', 10, null), tx('revenu', 999, 'a')],
            'CHF',
            2
        );
        expect(rows.map((row) => [row.categoryPublicId, row.amount, row.share])).toEqual([
            ['a', 50, 0.5],
            ['b', 30, 0.3],
            ['other', 20, 0.2]
        ]);
        expect(topExpenseCategories([], 'CHF')).toEqual([]);
    });

    it('échéances actives de la période, triées, charges en négatif', () => {
        const template = (publicId: string, nextDueDate: string | null, isActive = true) => ({
            publicId,
            name: publicId,
            plannedAmount: 100,
            currency: 'CHF',
            nextDueDate,
            isActive
        });
        const dues = upcomingDues(
            [template('loyer', '2026-11-01'), template('vieux', '2026-09-01'), template('off', '2026-10-20', false)],
            [template('salaire', '2026-10-25')],
            { from: '2026-10-04', to: '2026-11-03' }
        );
        expect(dues.map((due) => [due.publicId, due.amount])).toEqual([
            ['salaire', 100],
            ['loyer', -100]
        ]);
    });
});

describe('dashboard : affichage éditorial', () => {
    it('découpe un montant formaté en entier / décimales / devise', () => {
        expect(splitHeroAmount('48 688,55 CHF')).toEqual({ currency: 'CHF', main: '48 688', decimals: ',55' });
        expect(splitHeroAmount('CHF 48’688.55')).toEqual({ currency: 'CHF', main: '48’688', decimals: '.55' });
        expect(splitHeroAmount('1 234,50 €')).toEqual({ currency: '€', main: '1 234', decimals: ',50' });
        expect(splitHeroAmount('••••')).toEqual({ currency: null, main: '••••', decimals: null });
        expect(splitHeroAmount('-12,00 CHF')).toEqual({ currency: 'CHF', main: '-12', decimals: ',00' });
    });

    it('date courte jj.mm', () => {
        expect(formatShortDayMonth('2026-10-23')).toBe('23.10');
        expect(formatShortDayMonth('n/a')).toBe('n/a');
    });

    it('budget global : devise majoritaire, pourcentage et carrés de jauge', () => {
        const budget = (currency: string, spentAmount: number, limitAmount: number, isCurrent = true) => ({
            isActive: true,
            isCurrent,
            currency,
            spentAmount,
            limitAmount
        });
        expect(summarizeBudgets([])).toBeNull();
        expect(summarizeBudgets([budget('CHF', 100, 200, false)])).toBeNull();
        expect(summarizeBudgets([budget('CHF', 3412.6, 4500), budget('EUR', 10, 20)])).toEqual({
            currency: 'CHF',
            spent: 3412.6,
            limit: 4500,
            remaining: 1087.4,
            percent: 76,
            segments: 15
        });
        expect(summarizeBudgets([budget('CHF', 300, 200)])?.segments).toBe(20);
        expect(summarizeBudgets([budget('CHF', 300, 200)])?.percent).toBe(150);
    });

    it('budget du mois : le global seul, sans double comptage des catégories (V5.3)', () => {
        const row = (spentAmount: number, limitAmount: number, periode: string, categoryPublicId: string | null, currency = 'CHF') => ({
            isActive: true,
            isCurrent: true,
            currency,
            spentAmount,
            limitAmount,
            periode,
            categoryPublicId
        });
        // Global mensuel 3 000 (dépensé 1 500) + « Courses » 600 (dépensé 400) : 50 %, pas 1 900 / 3 600.
        expect(summarizeBudgets([row(400, 600, 'mensuel', 'cat-1'), row(1500, 3000, 'mensuel', null)])).toMatchObject({
            spent: 1500,
            limit: 3000,
            percent: 50
        });
        // Le global mensuel passe avant un global annuel.
        expect(selectMonthBudgets([row(9000, 36000, 'annuel', null), row(1500, 3000, 'mensuel', null)])?.budgets[0].limitAmount).toBe(3000);
    });

    it('budget du mois : le report de la période précédente compte, une sous-catégorie déjà dans son parent non', () => {
        const row = (spentAmount: number, limitAmount: number, categoryPublicId: string | null, availableAmount = limitAmount) => ({
            isActive: true,
            isCurrent: true,
            currency: 'CHF',
            periode: 'mensuel',
            spentAmount,
            limitAmount,
            availableAmount,
            categoryPublicId
        });
        // 1 000 de limite + 300 reportés, 1 100 dépensés : 85 %, il reste 200.
        expect(summarizeBudgets([row(1100, 1000, null, 1300)])).toMatchObject({ limit: 1300, remaining: 200, percent: 85 });
        // « Alimentation » (600 / 800) comprend déjà « Restaurants » (250 / 300).
        const parentOf = (id: string) => (id === 'resto' ? 'food' : null);
        const budgets = [row(600, 800, 'food'), row(250, 300, 'resto'), row(50, 100, 'fun')];
        expect(summarizeBudgets(budgets, 'CHF', parentOf)).toMatchObject({ spent: 650, limit: 900 });
        // sans budget sur le parent, la sous-catégorie compte seule
        expect(summarizeBudgets(budgets.slice(1), 'CHF', parentOf)).toMatchObject({ spent: 300, limit: 400 });
    });

    it('budget du mois sans global : seuls les mensuels, dans une seule devise (V5.3)', () => {
        const row = (spentAmount: number, limitAmount: number, periode: string, currency = 'CHF') => ({
            isActive: true,
            isCurrent: true,
            currency,
            spentAmount,
            limitAmount,
            periode,
            categoryPublicId: 'cat'
        });
        const budgets = [row(6000, 12000, 'annuel'), row(250, 500, 'mensuel'), row(50, 100, 'hebdo'), row(100, 900, 'mensuel', 'EUR')];
        expect(summarizeBudgets(budgets, 'CHF')).toMatchObject({ currency: 'CHF', spent: 250, limit: 500, percent: 50 });
        // Sans devise préférée présente : la plus représentée par plafond.
        expect(selectMonthBudgets(budgets, 'USD')).toMatchObject({ currency: 'EUR', aggregate: true });
        // Que de l’annuel : rien à comparer à un mois.
        expect(summarizeBudgets([row(6000, 12000, 'annuel')])).toBeNull();
    });
});
