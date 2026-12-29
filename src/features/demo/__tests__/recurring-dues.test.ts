import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { displayDueStatus } from '@/features/recurring-payments/format';
import type {
    RecurringDue,
    RecurringDueList,
    RecurringExpense,
    RecurringIncome,
    RecurringTemplateList
} from '@/features/recurring-payments/types';
import type { Transaction } from '@/features/transactions/types';
import { AppError } from '@/utils/errors/app-error';

const call = <T>(method: string, url: string, body?: unknown) => handleDemoRequest(method, url, body) as T;

const EXPENSE = {
    name: 'Salle de sport',
    expenseType: 'abonnement',
    frequency: 'mensuel',
    plannedAmount: 80,
    startDate: '2027-01-10',
    endDate: null,
    isActive: true,
    accountPublicId: 'ACCCOUR',
    paymentMethodPublicId: null,
    categoryPublicId: 'CATFUN1',
    tierPublicId: null,
    tagPublicIds: [],
    notes: null
};

const INCOME = {
    name: 'Loyer encaissé',
    incomeType: 'loyerEncaisse',
    frequency: 'mensuel',
    plannedAmount: 900,
    startDate: '2027-01-05',
    endDate: null,
    isActive: true,
    accountPublicId: 'ACCCOUR',
    paymentMethodPublicId: null,
    categoryPublicId: null,
    tierPublicId: null,
    paymentDay: 5,
    notes: null
};

const createExpense = (extra: object = {}) => call<RecurringExpense>('POST', '/api/recurring-expenses', { ...EXPENSE, ...extra });
const dues = (id: string, query = '', kind = 'expenses') =>
    call<RecurringDueList>('GET', `/api/recurring-${kind}/${id}/dues?pageSize=50${query}`).items;
const balance = (id = 'ACCCOUR') => demoDb().accounts.find((item) => item.publicId === id)?.currentBalance ?? 0;
const confirm = (id: string, due: RecurringDue, body: object = {}, kind = 'expenses') =>
    call<RecurringDue>('POST', `/api/recurring-${kind}/${id}/dues/${due.publicId}/confirm`, body);
const transaction = (id: string | null) => call<Transaction>('GET', `/api/transactions/${id}`);

const SPENT = {
    label: 'Sport',
    amount: 80,
    operationDate: '2027-01-12',
    valueDate: null,
    paymentMethodPublicId: null,
    categoryPublicId: 'CATFUN1',
    tierPublicId: null,
    savingsGoalPublicId: null,
    assetPublicId: null,
    tagPublicIds: []
};
const spend = (extra: object = {}) =>
    call<Transaction>('POST', '/api/transactions', { ...SPENT, type: 'depense', accountPublicId: 'ACCCOUR', ...extra });
const edit = (id: string, extra: object) => call<Transaction>('PUT', `/api/transactions/${id}`, { ...SPENT, ...extra });

describe('échéances de la démo (R10)', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 11, 28, 12));
        resetDemoDb();
    });
    afterEach(() => vi.useRealTimers());

    it('confirmer une échéance crée l’opération, le mouvement et la date de paiement', () => {
        const expense = createExpense();
        const [first] = dues(expense.publicId);
        const before = balance();
        const settled = confirm(expense.publicId, first, { amount: 85, paymentDate: '2026-12-27', notes: ' Janvier ' });
        expect(settled).toMatchObject({ status: 'payee', actualAmount: 85, paymentDate: '2026-12-27', notes: 'Janvier' });
        expect(transaction(settled.transactionPublicId)).toMatchObject({
            type: 'depense',
            source: 'recurrence',
            label: 'Salle de sport',
            amount: 85,
            operationDate: '2026-12-27',
            categoryPublicId: 'CATFUN1',
            recurringExpensePublicId: expense.publicId,
            duePublicId: first.publicId,
            duePlannedAmount: 80
        });
        expect(balance()).toBeCloseTo(before - 85, 2);
        expect(() => confirm(expense.publicId, first)).toThrow('Cette échéance ne peut plus être confirmée.');
        expect(() => call('POST', `/api/recurring-expenses/${expense.publicId}/dues/${first.publicId}/skip`)).toThrow(AppError);

        const income = call<RecurringIncome>('POST', '/api/recurring-incomes', INCOME);
        const [expected] = dues(income.publicId, '', 'incomes');
        const received = confirm(income.publicId, expected, { amount: 700 }, 'incomes');
        expect(received.status).toBe('partiel');
        expect(transaction(received.transactionPublicId)).toMatchObject({ type: 'revenu', recurringIncomePublicId: income.publicId });
    });

    it('confirmer un virement permanent crée un virement entre les deux comptes', () => {
        const expense = createExpense({ expenseType: 'virement', targetAccountPublicId: 'ACCSAVE', categoryPublicId: null });
        const [first] = dues(expense.publicId);
        const saved = balance('ACCSAVE');
        const settled = confirm(expense.publicId, first);
        expect(balance('ACCSAVE')).toBeCloseTo(saved + 80, 2);
        // le formulaire d'un virement n'envoie pas la récurrence : l'échéance reste réglée
        edit(settled.transactionPublicId!, {
            amount: 90,
            categoryPublicId: null,
            recurringExpensePublicId: null,
            recurringIncomePublicId: null
        });
        expect(dues(expense.publicId)[0]).toMatchObject({ status: 'payee', actualAmount: 90 });
    });

    it('aucune échéance du jeu d’exemple ne s’affiche en retard', () => {
        for (const kind of ['expense', 'income'] as const) {
            const all = kind === 'expense' ? demoDb().expenseDues : demoDb().incomeDues;
            const shown = Object.values(all).flatMap((rows) => rows.map((due) => displayDueStatus(due, kind)));
            expect(shown).not.toContain('enRetard');
            expect(shown).not.toContain('retard');
        }
        const rent = dues('REXLOYR').filter((due) => due.status === 'payee');
        expect(rent.map((due) => transaction(due.transactionPublicId).label)).toEqual(['Loyer', 'Loyer']);
    });

    it('suit les cadences quotidienne et hebdomadaire, la date de fin et la pause', () => {
        const weekly = createExpense({ frequency: 'hebdomadaire', startDate: '2026-12-29', endDate: '2027-01-13' });
        expect(dues(weekly.publicId).map((due) => due.scheduledAt)).toEqual(['2026-12-29', '2027-01-05', '2027-01-12']);
        const daily = createExpense({ frequency: 'quotidien', startDate: '2024-01-01' });
        expect(dues(daily.publicId).map((due) => due.scheduledAt)).toHaveLength(12);
        expect(dues(daily.publicId)[1].scheduledAt).toBe('2026-12-29');
        expect(dues(createExpense({ isActive: false }).publicId)).toEqual([]);

        call('PUT', '/api/recurring-expenses/REXNFL1', { ...EXPENSE, startDate: '2024-01-12', endDate: '2027-02-28' });
        expect(dues('REXNFL1').map((due) => due.scheduledAt)).toEqual(['2027-01-12', '2027-02-12']);
    });

    it('modifier une charge garde les échéances réglées et ignorées', () => {
        const expense = createExpense();
        const [first, second] = dues(expense.publicId);
        confirm(expense.publicId, first);
        call('POST', `/api/recurring-expenses/${expense.publicId}/dues/${second.publicId}/skip`);
        call('PUT', `/api/recurring-expenses/${expense.publicId}`, { ...EXPENSE, plannedAmount: 95 });
        const after = dues(expense.publicId);
        expect(after[0]).toMatchObject({ publicId: first.publicId, status: 'payee', actualAmount: 80 });
        expect(after[1]).toMatchObject({ publicId: second.publicId, status: 'canceled' });
        expect(after[2]).toMatchObject({ status: 'prevue', plannedAmount: 95 });
        expect(call<RecurringExpense>('GET', `/api/recurring-expenses/${expense.publicId}`).nextDueDate).toBe('2027-03-10');
        expect(() => call('PUT', `/api/recurring-expenses/${expense.publicId}`, { ...EXPENSE, accountPublicId: 'ACCSAVE' })).toThrow(
            'ne peuvent plus être modifiés après une échéance payée'
        );
    });

    it('une récurrence est dans la devise de son compte', () => {
        const euro = demoDb().accounts.find((item) => item.currency === 'EUR')!;
        expect(createExpense({ accountPublicId: euro.publicId }).currency).toBe('EUR');
        const income = call<RecurringIncome>('POST', '/api/recurring-incomes', { ...INCOME, accountPublicId: euro.publicId });
        expect(income.currency).toBe('EUR');
        const list = call<RecurringTemplateList<RecurringIncome>>('GET', '/api/recurring-incomes?pageSize=50').items;
        expect(list.find((item) => item.publicId === income.publicId)?.nextDueDate).toBe('2027-01-05');
    });

    it('`order=desc` renvoie les échéances les plus récentes d’abord', () => {
        const { publicId } = createExpense();
        const ascending = dues(publicId).map((due) => due.scheduledAt);
        expect(dues(publicId, '&order=desc').map((due) => due.scheduledAt)).toEqual([...ascending].reverse());
    });

    it('une opération règle l’échéance la plus proche, la suit, puis la rouvre', () => {
        const { publicId } = createExpense();
        const created = spend({ operationDate: '2027-02-08', recurringExpensePublicId: publicId });
        const paid = () => dues(publicId).filter((due) => due.status === 'payee');
        expect(paid()).toMatchObject([{ scheduledAt: '2027-02-10', actualAmount: 80, paymentDate: '2027-02-08' }]);
        expect(transaction(created.publicId)).toMatchObject({ source: 'recurrence', duePlannedAmount: 80 });

        const link = { recurringExpensePublicId: publicId, recurringIncomePublicId: null };
        edit(created.publicId, { ...link, amount: 82, operationDate: '2027-02-11' });
        expect(paid()).toMatchObject([{ scheduledAt: '2027-02-10', actualAmount: 82, paymentDate: '2027-02-11' }]);

        edit(created.publicId, { recurringExpensePublicId: null, recurringIncomePublicId: null });
        expect(paid()).toEqual([]);
        expect(transaction(created.publicId)).toMatchObject({ source: 'manuelle', recurringExpensePublicId: null, duePublicId: null });

        edit(created.publicId, link);
        expect(paid()).toMatchObject([{ scheduledAt: '2027-01-10' }]);
        call('DELETE', `/api/transactions/${created.publicId}`);
        expect(paid()).toEqual([]);
        expect(dues(publicId)[0]).toMatchObject({ status: 'prevue', actualAmount: null, transactionPublicId: null });
    });
});
