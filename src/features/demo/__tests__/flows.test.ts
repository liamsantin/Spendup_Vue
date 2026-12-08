import { beforeEach, describe, expect, it } from 'vitest';
import type { MonthInsights } from '@/features/dashboard/insights';
import { handleDemoRequest } from '@/features/demo/handle';
import { resetDemoDb } from '@/features/demo/db';
import type { TransactionInternalTransfer } from '@/features/transactions/internal-transfers';
import type { Transaction } from '@/features/transactions/types';

/** Virements internes (C-F2) et remboursements reliés (C-F5) du mode démo : mêmes règles que l'API. */

function call<T>(method: string, path: string, body?: unknown): T {
    return handleDemoRequest(method, path, body) as T;
}

function today(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function tx(type: 'depense' | 'revenu', accountPublicId: string, amount: number, label = 'Virement'): Transaction {
    return call<Transaction>('POST', '/api/transactions', { type, accountPublicId, label, amount, operationDate: today() });
}

function month(): MonthInsights {
    return call<MonthInsights>('GET', '/api/insights/month?currency=CHF');
}

function globalBudget(): () => number {
    const created = call<{ publicId: string }>('POST', '/api/budgets', {
        name: 'Tout',
        limitAmount: 10_000,
        periode: 'mensuel',
        startDate: `${today().slice(0, 7)}-01`,
        currency: 'CHF'
    });
    return () =>
        call<{ items: { publicId: string; spentAmount: number }[] }>('GET', '/api/budgets').items.find(
            (budget) => budget.publicId === created.publicId
        )!.spentAmount;
}

describe('virements internes et remboursements en démo', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('relier les deux jambes les retire du mois et du budget, vers l’épargne c’est de la nouvelle épargne', () => {
        const spent = globalBudget();
        const base = month();
        const baseSpent = spent();
        const debit = tx('depense', 'ACCCOUR', 123.45);
        const credit = tx('revenu', 'ACCSAVE', 123.45);
        expect(month().actual.expense).toBeCloseTo(base.actual.expense + 123.45, 2);

        const candidates = call<TransactionInternalTransfer>('GET', `/api/transactions/${debit.publicId}/internal-transfer`);
        expect(candidates.candidates.map((leg) => leg.publicId)).toContain(credit.publicId);

        const linked = call<TransactionInternalTransfer>('POST', `/api/transactions/${debit.publicId}/internal-transfer`, {
            counterpartPublicId: credit.publicId
        });
        expect(linked.counterpart?.publicId).toBe(credit.publicId);
        const after = month();
        expect(after.actual.expense).toBeCloseTo(base.actual.expense, 2);
        expect(after.actual.income).toBeCloseTo(base.actual.income, 2);
        expect(after.savingsTransfers).toBeCloseTo(base.savingsTransfers + 123.45, 2);
        expect(spent()).toBeCloseTo(baseSpent, 2);
        expect(call<Transaction>('GET', `/api/transactions/${credit.publicId}`).internalTransferPublicId).toBe(debit.publicId);

        call('DELETE', `/api/transactions/${credit.publicId}/internal-transfer`);
        expect(month().actual.expense).toBeCloseTo(base.actual.expense + 123.45, 2);
        expect(spent()).toBeCloseTo(baseSpent + 123.45, 2);
    });

    it('la détection après coup relie une paire sans ambiguïté et refuse une paire incohérente', () => {
        const debit = tx('depense', 'ACCCOUR', 77.77);
        const credit = tx('revenu', 'ACCSAVE', 77.77);

        const { linked } = call<{ linked: number }>('POST', '/api/transactions/internal-transfers/detect', {});

        expect(linked).toBeGreaterThanOrEqual(1);
        expect(call<Transaction>('GET', `/api/transactions/${debit.publicId}`).internalTransferPublicId).toBe(credit.publicId);
        const other = tx('revenu', 'ACCSAVE', 12);
        expect(() =>
            call('POST', `/api/transactions/${tx('depense', 'ACCCOUR', 13).publicId}/internal-transfer`, {
                counterpartPublicId: other.publicId
            })
        ).toThrow();
    });

    it('un remboursement relié réduit la dépense et le budget au lieu de compter comme revenu', () => {
        const spent = globalBudget();
        const invoice = tx('depense', 'ACCCOUR', 200, 'Pharmacie');
        const refund = tx('revenu', 'ACCCOUR', 150, 'Remboursement');
        const before = month();
        const beforeSpent = spent();

        call('POST', `/api/transactions/${refund.publicId}/reimbursements`, { invoicePublicId: invoice.publicId, amount: 150 });

        const after = month();
        expect(after.actual.income).toBeCloseTo(before.actual.income - 150, 2);
        expect(after.actual.expense).toBeCloseTo(before.actual.expense - 150, 2);
        expect(after.actual.count).toBe(before.actual.count);
        expect(spent()).toBeCloseTo(beforeSpent - 150, 2);
    });
});
