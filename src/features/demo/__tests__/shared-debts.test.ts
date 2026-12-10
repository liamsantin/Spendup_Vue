import { beforeEach, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '@/features/demo/handle';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import type { SharedDebt } from '@/features/shared-debts/types';

/** Roadmap Échanges, phase 1 : signaux de dette rejoués en mémoire. */
describe('démo — signaux de dette', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('sert la dette de Marc avec un remboursement déclaré et un justificatif lisible', async () => {
        const debt = handleDemoRequest('GET', '/api/shared-debts/SHDMARC') as SharedDebt;
        expect(debt.declaredRepayment).toMatchObject({ amount: 20 });
        expect(debt.attachment?.name).toBe('ticket-restaurant.pdf');

        const content = handleDemoRequest('GET', '/api/shared-debts/SHDMARC/attachment/content') as Blob;
        expect(content.type).toBe('application/pdf');
        expect(content.size).toBeGreaterThan(0);
    });

    it('confirme le remboursement déclaré comme un remboursement, puis limite le rappel', () => {
        const confirmed = handleDemoRequest('POST', '/api/shared-debts/SHDMARC/declared-repayment/confirm') as SharedDebt;
        expect(confirmed).toMatchObject({
            repaidAmount: 20,
            remainingAmount: 25,
            status: 'partiellementRemboursee',
            declaredRepayment: null
        });
        expect(() => handleDemoRequest('POST', '/api/shared-debts/SHDMARC/declared-repayment/contest')).toThrow(/Aucun/);

        const reminded = handleDemoRequest('POST', '/api/shared-debts/SHDMARC/remind') as SharedDebt;
        expect(reminded.canRemind).toBe(false);
        expect(reminded.nextReminderAt).not.toBeNull();
        expect(() => handleDemoRequest('POST', '/api/shared-debts/SHDMARC/remind')).toThrow(/rappel/);
    });

    it('conteste, déclare côté débiteur et retire le justificatif', () => {
        const contested = handleDemoRequest('POST', '/api/shared-debts/SHDMARC/declared-repayment/contest') as SharedDebt;
        expect(contested.declaredRepayment).toBeNull();
        expect(() => handleDemoRequest('POST', '/api/shared-debts/SHDMARC/declare-repayment', { amount: 10 })).toThrow(/débiteur/);

        demoDb().sharedDebts[0].role = 'debtor';
        expect(() => handleDemoRequest('POST', '/api/shared-debts/SHDMARC/declare-repayment', { amount: 99 })).toThrow(/dépasse/);
        const declared = handleDemoRequest('POST', '/api/shared-debts/SHDMARC/declare-repayment', { amount: 10 }) as SharedDebt;
        expect(declared.declaredRepayment?.amount).toBe(10);

        const removed = handleDemoRequest('DELETE', '/api/shared-debts/SHDMARC/attachment') as SharedDebt;
        expect(removed.attachment).toBeNull();
        expect(() => handleDemoRequest('GET', '/api/shared-debts/SHDMARC/attachment/content')).toThrow(/introuvable/);
    });
});
