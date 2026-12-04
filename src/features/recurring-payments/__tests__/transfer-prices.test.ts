import { beforeEach, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '@/features/demo/handle';
import { resetDemoDb } from '@/features/demo/db';
import {
    buildCreateExpensePayload,
    emptyRecurringForm,
    isExpenseFormDirty,
    priceChangeRows,
    type RecurringTemplateFormFields
} from '@/features/recurring-payments/payload';
import { nextPriceChange, recurringAmountAt } from '@/features/recurring-payments/price-changes';
import type { RecurringExpense } from '@/features/recurring-payments/types';
import type { Account } from '@/features/accounts/types';

const ctx = {
    accounts: [
        { publicId: 'acc-1', isActive: true, myRole: 'owner' },
        { publicId: 'acc-2', isActive: true, myRole: 'owner' }
    ] as Pick<Account, 'publicId' | 'isActive' | 'myRole'>[],
    now: new Date('2026-07-18T10:00:00Z')
};

function fields(partial: Partial<RecurringTemplateFormFields> = {}): RecurringTemplateFormFields {
    return {
        ...emptyRecurringForm('expense', 'acc-1'),
        name: 'Loyer',
        expenseType: 'loyer',
        plannedAmount: '1500',
        startDate: '2026-08-01',
        ...partial
    };
}

describe('virements permanents et tarifs datés (lot 3c)', () => {
    beforeEach(() => resetDemoDb());

    it('chiffre une échéance avec le dernier tarif en vigueur', () => {
        const changes = [
            { effectiveFrom: '2027-01-01', amount: 1700 },
            { effectiveFrom: '2026-10-01', amount: 1650 }
        ];
        expect(recurringAmountAt(1500, changes, '2026-09-01')).toBe(1500);
        expect(recurringAmountAt(1500, changes, '2026-10-01')).toBe(1650);
        expect(recurringAmountAt(1500, changes, '2027-03-01')).toBe(1700);
        expect(recurringAmountAt(1500, undefined, '2027-03-01')).toBe(1500);
        expect(nextPriceChange(changes, '2026-10-01')).toEqual({ effectiveFrom: '2027-01-01', amount: 1700 });
        expect(nextPriceChange(changes, '2027-01-01')).toBeNull();
    });

    it('envoie le compte crédité d’un virement, jamais celui d’une autre charge', () => {
        const transfer = buildCreateExpensePayload(fields({ expenseType: 'virement', targetAccountPublicId: 'acc-2' }), ctx);
        expect(transfer.ok && transfer.payload.targetAccountPublicId).toBe('acc-2');
        const rent = buildCreateExpensePayload(fields({ targetAccountPublicId: 'acc-2' }), ctx);
        expect(rent.ok && rent.payload.targetAccountPublicId).toBeNull();

        expect(buildCreateExpensePayload(fields({ expenseType: 'virement' }), ctx)).toEqual({
            ok: false,
            code: 'targetRequired',
            field: 'targetAccountPublicId'
        });
        expect(buildCreateExpensePayload(fields({ expenseType: 'virement', targetAccountPublicId: 'acc-1' }), ctx)).toEqual({
            ok: false,
            code: 'targetSame',
            field: 'targetAccountPublicId'
        });
    });

    it('valide et trie les tarifs datés', () => {
        const built = buildCreateExpensePayload(
            fields({
                priceChanges: [
                    { effectiveFrom: '2027-01-01', amount: '1700' },
                    { effectiveFrom: '2026-10-01', amount: '1650.50' }
                ]
            }),
            ctx
        );
        expect(built.ok && built.payload.priceChanges).toEqual([
            { effectiveFrom: '2026-10-01', amount: 1650.5 },
            { effectiveFrom: '2027-01-01', amount: 1700 }
        ]);

        const code = (priceChanges: RecurringTemplateFormFields['priceChanges'], endDate: string | null = null) => {
            const result = buildCreateExpensePayload(fields({ priceChanges, endDate }), ctx);
            return result.ok ? null : result.code;
        };
        expect(code([{ effectiveFrom: '2026-08-01', amount: '1600' }])).toBe('priceDateInvalid');
        expect(code([{ effectiveFrom: '2027-02-01', amount: '1600' }], '2026-12-31')).toBe('priceDateInvalid');
        expect(code([{ effectiveFrom: '2026-10-01', amount: '0' }])).toBe('priceAmountInvalid');
        expect(
            code([
                { effectiveFrom: '2026-10-01', amount: '1600' },
                { effectiveFrom: '2026-10-01', amount: '1700' }
            ])
        ).toBe('priceDuplicate');
    });

    it('voit un changement de compte crédité ou de tarif comme une modification', () => {
        const current = {
            name: 'Épargne',
            expenseType: 'virement',
            frequency: 'mensuel',
            plannedAmount: 500,
            startDate: '2026-08-01',
            endDate: null,
            isActive: true,
            accountPublicId: 'acc-1',
            paymentMethodPublicId: null,
            categoryPublicId: null,
            tierPublicId: null,
            tagPublicIds: [],
            notes: null,
            targetAccountPublicId: 'acc-2',
            priceChanges: [{ effectiveFrom: '2027-01-01', amount: 600 }]
        };
        const same = fields({
            name: 'Épargne',
            expenseType: 'virement',
            plannedAmount: '500',
            targetAccountPublicId: 'acc-2',
            priceChanges: priceChangeRows(current.priceChanges)
        });
        expect(isExpenseFormDirty(current, same)).toBe(false);
        expect(isExpenseFormDirty(current, { ...same, targetAccountPublicId: 'acc-3' })).toBe(true);
        expect(isExpenseFormDirty(current, { ...same, priceChanges: [{ effectiveFrom: '2027-01-01', amount: '650' }] })).toBe(true);
        expect(isExpenseFormDirty(current, { ...same, priceChanges: [] })).toBe(true);
    });

    it('chiffre les échéances de la démo avec les tarifs datés et garde le compte crédité', () => {
        const today = new Date().toISOString().slice(0, 10);
        const nextMonth = new Date();
        nextMonth.setDate(1);
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        const from = nextMonth.toISOString().slice(0, 10);
        const start = `${today.slice(0, 7)}-01`;
        const created = handleDemoRequest('POST', '/api/recurring-expenses', {
            ...buildPayload(start, from)
        }) as RecurringExpense;
        expect(created.targetAccountPublicId).toBe('acc-2');
        for (const due of created.upcomingDues) {
            expect(due.plannedAmount).toBe(due.scheduledAt >= from ? 600 : 500);
        }
    });
});

function buildPayload(startDate: string, effectiveFrom: string) {
    return {
        name: 'Épargne',
        expenseType: 'virement',
        frequency: 'mensuel',
        plannedAmount: 500,
        startDate,
        endDate: null,
        isActive: true,
        accountPublicId: 'acc-1',
        paymentMethodPublicId: null,
        categoryPublicId: null,
        tierPublicId: null,
        notes: null,
        tagPublicIds: [],
        targetAccountPublicId: 'acc-2',
        priceChanges: [{ effectiveFrom, amount: 600 }]
    };
}
