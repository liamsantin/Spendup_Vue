import { beforeEach, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '@/features/demo/handle';
import { resetDemoDb } from '@/features/demo/db';
import { buildUpdatePaymentMethodPayload, type PaymentMethodFormFields } from '@/features/payment-methods/payload';
import type { PaymentMethod } from '@/features/payment-methods/types';
import { computeExpenseWatch, recurringAnnualAmount, recurringWatchAlerts } from '@/features/recurring-payments/watch';
import type { RecurringDue, RecurringExpense } from '@/features/recurring-payments/types';

function due(scheduledAt: string, status: string, plannedAmount = 17.9, actualAmount: number | null = null): RecurringDue {
    return {
        publicId: scheduledAt,
        scheduledAt,
        plannedAmount,
        actualAmount,
        status,
        transactionPublicId: null,
        notes: null
    } as RecurringDue;
}

const streaming = {
    publicId: 'rec-1',
    name: 'Streaming',
    expenseType: 'abonnement',
    frequency: 'mensuel',
    plannedAmount: 17.9,
    currency: 'CHF',
    startDate: '2026-01-01',
    endDate: null,
    nextDueDate: '2026-08-01',
    isActive: true,
    priceChanges: [{ effectiveFrom: '2026-09-01', amount: 19.9 }]
} as unknown as RecurringExpense;

describe('suivi des abonnements (lot 3e)', () => {
    beforeEach(() => resetDemoDb());

    it('chiffre le coût sur un an au tarif de la prochaine échéance', () => {
        expect(computeExpenseWatch(streaming, [], '2026-07-18').annualAmount).toBe(214.8);
        expect(computeExpenseWatch({ ...streaming, nextDueDate: '2026-09-01' }, [], '2026-07-18').annualAmount).toBe(238.8);
        expect(recurringAnnualAmount({ plannedAmount: 100, frequency: 'trimestriel' })).toBe(400);
    });

    it('compte les échéances non vues d’affilée et repère une hausse sur la dernière échéance payée', () => {
        const dues = [
            due('2026-04-01', 'payee', 17.9, 19.9),
            due('2026-05-01', 'prevue'),
            due('2026-06-01', 'enRetard'),
            due('2026-07-01', 'prevue')
        ];
        const watch = computeExpenseWatch(streaming, dues, '2026-07-18');
        expect(watch).toMatchObject({ missedDues: 3, lastPaidAmount: 19.9, priceIncreased: true });
        expect(recurringWatchAlerts({ ...streaming, ...watch })).toEqual([
            { kind: 'priceIncrease', paid: 19.9 },
            { kind: 'missed', count: 3 }
        ]);
        // un virement permanent n'est pas suivi ; une seule échéance manquée ne se signale pas
        expect(computeExpenseWatch({ ...streaming, expenseType: 'virement' }, dues, '2026-07-18').missedDues).toBe(0);
        expect(recurringWatchAlerts({ ...streaming, missedDues: 1, priceIncreased: false })).toEqual([]);
    });

    it('expose le suivi dans la liste des charges de la démo', () => {
        const list = handleDemoRequest('GET', '/api/recurring-expenses?isActive=true') as { items: RecurringExpense[] };
        expect(list.items.length).toBeGreaterThan(0);
        for (const item of list.items) {
            expect(item.annualAmount).toBeGreaterThan(0);
            expect(item.missedDues).toBeGreaterThanOrEqual(0);
        }
    });

    it('laisse modifier une carte expirée restée active sans corriger sa date (C-F9)', () => {
        const card = {
            publicId: 'pm-1',
            accountPublicId: 'acc-1',
            label: 'Visa',
            type: 'carte',
            expirationDate: '2026-07-31',
            isActive: true
        } as PaymentMethod;
        const fields: PaymentMethodFormFields = {
            accountPublicId: 'acc-1',
            type: 'carte',
            label: 'Visa perso',
            reference: '',
            lastFourDigits: '',
            expirationDate: '2026-07-31',
            isActive: true
        } as PaymentMethodFormFields;
        const now = new Date('2026-08-10T12:00:00Z');
        expect(buildUpdatePaymentMethodPayload(fields, [card], 'pm-1', now).ok).toBe(true);
        expect(buildUpdatePaymentMethodPayload({ ...fields, expirationDate: '2026-08-01' }, [card], 'pm-1', now)).toMatchObject({
            ok: false,
            code: 'expirationPast'
        });
        expect(buildUpdatePaymentMethodPayload(fields, [{ ...card, isActive: false }], 'pm-1', now)).toMatchObject({ ok: false });
    });
});
