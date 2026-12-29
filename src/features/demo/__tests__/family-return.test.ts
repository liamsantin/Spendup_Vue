import { beforeEach, describe, expect, it } from 'vitest';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import type { Account } from '@/features/accounts/types';
import type { Asset } from '@/features/assets/types';
import type { Budget } from '@/features/budgets/types';
import type { Category } from '@/features/categories/types';
import type { Contract } from '@/features/contracts/types';
import type { Liability } from '@/features/liabilities/types';
import type { RecurringExpense, RecurringIncome, RecurringTemplateList } from '@/features/recurring-payments/types';
import type { SavingsGoal } from '@/features/savings-goals/types';
import type { Tier } from '@/features/tiers/types';
import type { Transaction } from '@/features/transactions/types';

const get = <T>(url: string) => handleDemoRequest('GET', url) as T;
const post = <T>(url: string, body?: unknown) => handleDemoRequest('POST', url, body) as T;

const family = true;
const account = (name: string) => post<Account>('/api/accounts', { name, type: 'courant', initialBalance: 1000, family });
const expense = (name: string, accountPublicId: string, more: object = {}) =>
    post<RecurringExpense>('/api/recurring-expenses', {
        name,
        expenseType: 'loyer',
        frequency: 'mensuel',
        plannedAmount: 100,
        startDate: '2026-07-01',
        accountPublicId,
        family,
        ...more
    });

/** Mêmes règles que `FamilyAccountReturnTests` de l'API. */
describe('retrait d’un partage du foyer (démo)', () => {
    beforeEach(() => resetDemoDb());

    it('emmène les récurrences du compte et recopie leur classement dans le plan personnel', () => {
        const joint = account('Commun');
        const parent = post<Category>('/api/categories', { name: 'Maison', type: 'depense', family });
        const housing = post<Category>('/api/categories', { name: 'Toit', type: 'depense', parentPublicId: parent.publicId, family });
        const agency = post<Tier>('/api/tiers', { name: 'Régie des Alpes', nature: 'company', family });
        const rent = expense('Loyer du ménage', joint.publicId, { categoryPublicId: housing.publicId, tierPublicId: agency.publicId });
        const allowance = post<RecurringIncome>('/api/recurring-incomes', {
            name: 'Allocations du ménage',
            incomeType: 'allocation',
            frequency: 'mensuel',
            plannedAmount: 200,
            startDate: '2026-07-01',
            accountPublicId: joint.publicId,
            family
        });
        const paid = post<Transaction>('/api/transactions', {
            type: 'depense',
            accountPublicId: joint.publicId,
            label: 'Loyer',
            amount: 100,
            operationDate: '2026-07-01',
            categoryPublicId: housing.publicId,
            tierPublicId: agency.publicId
        });

        const returned = post<Account>(`/api/accounts/${joint.publicId}/personal`);

        expect(returned).toMatchObject({ isFamily: false, isOwned: true, familyCanManage: false });
        const mine = get<RecurringTemplateList<RecurringExpense>>(`/api/recurring-expenses?accountPublicId=${joint.publicId}`).items;
        expect(mine.map((item) => [item.publicId, item.isFamily])).toEqual([[rent.publicId, false]]);
        const received = get<RecurringTemplateList<RecurringIncome>>(`/api/recurring-incomes?accountPublicId=${joint.publicId}`).items;
        expect(received.map((item) => [item.publicId, item.isFamily])).toEqual([[allowance.publicId, false]]);

        const transaction = get<Transaction>(`/api/transactions/${paid.publicId}`);
        expect([transaction.categoryPublicId, transaction.tierPublicId]).toEqual([mine[0].categoryPublicId, mine[0].tierPublicId]);
        const root = demoDb().categories.find((item) => item.name === 'Maison' && !item.isFamily);
        expect(root?.children.map((item) => [item.publicId, item.name])).toEqual([[transaction.categoryPublicId, 'Toit']]);
        expect(demoDb().tiers.find((item) => item.publicId === transaction.tierPublicId)).toMatchObject({
            name: 'Régie des Alpes',
            isFamily: false
        });
        // Les originaux restent au foyer.
        expect(demoDb().categories.find((item) => item.publicId === parent.publicId)?.isFamily).toBe(true);
        expect(demoDb().tiers.find((item) => item.publicId === agency.publicId)?.isFamily).toBe(true);
    });

    it('laisse au foyer ce qui n’est pas sur ce compte, sans lien avec ce qui part', () => {
        const joint = account('Commun');
        const reserve = account('Réserve');
        const outgoing = expense('Vers la réserve', joint.publicId, { expenseType: 'virement', targetAccountPublicId: reserve.publicId });
        const incoming = expense('Depuis la réserve', reserve.publicId, { expenseType: 'virement', targetAccountPublicId: joint.publicId });
        const debt = post<Liability>('/api/liabilities', {
            name: 'Crédit auto',
            type: 'credit',
            initialAmount: 5000,
            recurringExpensePublicId: outgoing.publicId,
            family
        });
        const contract = post<Contract>('/api/contracts', {
            name: 'Location',
            type: 'loyer',
            startDate: '2026-07-01',
            recurringExpensePublicIds: [outgoing.publicId],
            family
        });
        const goal = post<SavingsGoal>('/api/savings-goals', {
            name: 'Voiture',
            targetAmount: 5000,
            accountPublicId: joint.publicId,
            family
        });
        const pillar = post<Asset>('/api/assets', {
            name: 'Épargne',
            type: 'compteEpargne',
            estimatedValue: 1,
            savingsAccount: { savingsType: 'pilier3a', accountPublicId: joint.publicId },
            family
        });
        const received = post<Transaction>('/api/transactions', {
            type: 'transfert',
            accountPublicId: reserve.publicId,
            counterpartyAccountPublicId: joint.publicId,
            label: 'Complément',
            amount: 200,
            operationDate: '2026-07-01',
            categoryPublicId: post<Category>('/api/categories', { name: 'Équilibre', type: 'transfert', family }).publicId
        });

        post(`/api/accounts/${joint.publicId}/personal`);

        const byId = (id: string) => demoDb().recurringExpenses.find((item) => item.publicId === id);
        expect(byId(outgoing.publicId)).toMatchObject({ isFamily: false, targetAccountPublicId: null });
        expect(byId(incoming.publicId)).toMatchObject({ isFamily: true, targetAccountPublicId: null });
        expect(get<Liability>(`/api/liabilities/${debt.publicId}`)).toMatchObject({ isFamily: true, recurringExpensePublicId: null });
        expect(get<Contract>(`/api/contracts/${contract.publicId}`)).toMatchObject({ isFamily: true, expenses: [] });
        expect(get<SavingsGoal>(`/api/savings-goals/${goal.publicId}`)).toMatchObject({ isFamily: true, accountPublicId: null });
        // Le bien garde le dernier solde du compte (1000 + 200), pas sa valeur de création.
        const asset = get<Asset>(`/api/assets/${pillar.publicId}`);
        expect([asset.estimatedValue, asset.isValueFromAccount, asset.savingsAccount?.accountPublicId]).toEqual([1200, false, null]);
        // Un virement appartient à son compte source : il garde la catégorie du foyer.
        expect(get<Transaction>(`/api/transactions/${received.publicId}`).categoryPublicId).toBe(received.categoryPublicId);
    });

    it('rend un budget avec la copie de sa catégorie, et un objectif sans son compte commun', () => {
        const joint = account('Commun');
        const shared = post<Category>('/api/categories', { name: 'Courses du ménage', type: 'depense', family });
        const budget = post<Budget>('/api/budgets', {
            name: 'Ménage',
            limitAmount: 600,
            periode: 'mensuel',
            startDate: '2026-07-01',
            categoryPublicId: shared.publicId,
            family
        });
        const goal = post<SavingsGoal>('/api/savings-goals', {
            name: 'Voiture',
            targetAmount: 5000,
            accountPublicId: joint.publicId,
            family
        });

        const mine = post<Budget>(`/api/budgets/${budget.publicId}/personal`);
        expect(mine.isFamily).toBe(false);
        expect(demoDb().categories.find((item) => item.publicId === mine.categoryPublicId)).toMatchObject({
            name: 'Courses du ménage',
            isFamily: false
        });
        expect(post<SavingsGoal>(`/api/savings-goals/${goal.publicId}/personal`)).toMatchObject({ isFamily: false, accountPublicId: null });
    });

    it.each(['accounts', 'savings-goals'])('laisse son montant à l’objectif séparé de son compte (%s)', (list) => {
        const joint = account('Commun');
        const goal = post<SavingsGoal>('/api/savings-goals', {
            name: 'Voiture',
            targetAmount: 5000,
            openingAmount: 50,
            accountPublicId: joint.publicId,
            family
        });
        const linked = (type: string, amount: number) =>
            post<Transaction>('/api/transactions', {
                type,
                accountPublicId: joint.publicId,
                label: 'Voiture',
                amount,
                operationDate: '2026-07-01',
                savingsGoalPublicId: goal.publicId
            }).publicId;
        const ids = [linked('revenu', 300), linked('depense', 100)];
        const read = () => get<SavingsGoal>(`/api/savings-goals/${goal.publicId}`);
        // Comme l'API : ce qui entre sur le compte s'ajoute, ce qui en sort se déduit.
        expect(read()).toMatchObject({ openingAmount: 50, contributedAmount: 200, currentAmount: 250 });

        post(`/api/${list}/${list === 'accounts' ? joint.publicId : goal.publicId}/personal`);

        expect(read()).toMatchObject({ accountPublicId: null, openingAmount: 250, contributedAmount: 0, currentAmount: 250 });
        expect(ids.map((id) => get<Transaction>(`/api/transactions/${id}`).savingsGoalPublicId)).toEqual([null, null]);
    });

    it('refuse de retirer ce qui est déjà personnel', () => {
        const own = demoDb().accounts[0];
        expect(() => post(`/api/accounts/${own.publicId}/personal`)).toThrow("Ce compte n'est pas un compte du foyer.");
    });
});
