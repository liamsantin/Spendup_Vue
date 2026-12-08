import { beforeEach, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '@/features/demo/handle';
import { resetDemoDb } from '@/features/demo/db';
import { budgetAvailable } from '@/features/budgets/format';
import {
    budgetToFormFields,
    buildCreateBudgetPayload,
    buildUpdateBudgetPayload,
    emptyBudgetFormFields,
    isBudgetFormDirty
} from '@/features/budgets/payload';
import type { Budget, BudgetRollover } from '@/features/budgets/types';

function fields(rollover: BudgetRollover = 'aucun') {
    return {
        ...emptyBudgetFormFields({ periode: 'mensuel', currency: 'CHF', startDate: '2026-07-01' }),
        name: 'Courses',
        limitAmount: '400',
        rollover
    };
}

const existing: Budget = {
    publicId: 'b-1',
    name: 'Courses',
    limitAmount: 400,
    currency: 'CHF',
    periode: 'mensuel',
    startDate: '2026-07-01',
    endDate: null,
    isActive: true,
    categoryPublicId: null,
    periodStart: '2026-07-01',
    periodEnd: '2026-07-31',
    spentAmount: 100,
    remainingAmount: 350,
    percentUsed: 22.22,
    isCurrent: true,
    createdAt: '2026-07-01T00:00:00Z',
    updatedAt: null,
    rollover: 'reliquat',
    carriedAmount: 50,
    availableAmount: 450,
    rolloverSince: '2026-05-01'
};

describe('report des budgets (lot 3d)', () => {
    beforeEach(() => resetDemoDb());

    it('envoie le mode de report en création et en modification', () => {
        const created = buildCreateBudgetPayload(fields('integral'));
        expect(created.ok && created.payload.rollover).toBe('integral');
        const updated = buildUpdateBudgetPayload(budgetToFormFields(existing), { lockedCurrency: 'CHF' });
        expect(updated.ok && updated.payload.rollover).toBe('reliquat');
        expect(buildCreateBudgetPayload({ ...fields(), rollover: 'toujours' as BudgetRollover })).toEqual({
            ok: false,
            code: 'rolloverInvalid',
            field: 'rollover'
        });
    });

    it('voit un changement de report comme une modification', () => {
        const same = budgetToFormFields(existing);
        expect(isBudgetFormDirty(existing, same)).toBe(false);
        expect(isBudgetFormDirty(existing, { ...same, rollover: 'aucun' })).toBe(true);
    });

    it('prend le disponible (limite + report) pour la période en cours seulement', () => {
        expect(budgetAvailable(existing)).toBe(450);
        expect(budgetAvailable({ ...existing, isCurrent: false })).toBe(400);
        expect(budgetAvailable({ limitAmount: 400, isCurrent: true })).toBe(400);
    });

    it('fait partir le report de la période en cours dans la démo et garde son départ entre deux modes', () => {
        const created = handleDemoRequest('POST', '/api/budgets', {
            ...(buildCreateBudgetPayload(fields('reliquat')) as { payload: object }).payload
        }) as Budget;
        expect(created.rollover).toBe('reliquat');
        expect(created.rolloverSince).toBe(created.periodStart);
        expect(created.availableAmount).toBe(400);

        const body = (
            buildUpdateBudgetPayload({ ...budgetToFormFields(created), rollover: 'integral' }, { lockedCurrency: 'CHF' }) as {
                payload: object;
            }
        ).payload;
        const full = handleDemoRequest('PUT', `/api/budgets/${created.publicId}`, body) as Budget;
        expect(full.rollover).toBe('integral');
        expect(full.rolloverSince).toBe(created.periodStart);

        const off = handleDemoRequest('PUT', `/api/budgets/${created.publicId}`, { ...body, rollover: 'aucun' }) as Budget;
        expect(off.rolloverSince).toBeNull();
    });
});
