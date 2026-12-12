import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/projections/api', () => ({
    projectionsApi: {
        updateLine: vi.fn(async () => ({ publicId: 'P1' })),
        addLine: vi.fn(async () => ({ publicId: 'P1' })),
        duplicate: vi.fn(async () => ({ publicId: 'P2' })),
        create: vi.fn(async () => ({ publicId: 'P3' })),
        captureStartBalance: vi.fn(async () => ({ publicId: 'P1' })),
        importLines: vi.fn(async () => ({ publicId: 'P1' }))
    }
}));

import { projectionsApi } from '@/features/projections/api';
import { useProjectionsStore } from '@/features/projections/stores/projections-store';
import type { ProjectionLine } from '@/features/projections/types';
import { AppError } from '@/utils/errors/app-error';

const loyer: ProjectionLine = {
    publicId: 'loy',
    label: 'Loyer',
    amount: 1850,
    isInflow: false,
    firstDate: '2027-01-01',
    recurrence: 'mensuel',
    intervalMonths: null,
    endDate: null,
    isEnabled: true,
    origin: 'recurringExpense',
    originPublicId: 'R1',
    originLabel: 'Loyer',
    sortOrder: 1
};

describe('useProjectionsStore (phase 4)', () => {
    beforeEach(() => setActivePinia(createPinia()));

    it('désactive une ligne en renvoyant ses autres champs', async () => {
        const store = useProjectionsStore();
        await store.toggleLine('P1', loyer);
        expect(projectionsApi.updateLine).toHaveBeenCalledWith(
            'P1',
            'loy',
            expect.objectContaining({ label: 'Loyer', amount: 1850, isEnabled: false })
        );
    });

    it('duplique une ligne sous un autre libellé', async () => {
        const store = useProjectionsStore();
        await store.duplicateLine('P1', loyer, 'Loyer (copie)');
        expect(projectionsApi.addLine).toHaveBeenCalledWith(
            'P1',
            expect.objectContaining({ label: 'Loyer (copie)', recurrence: 'mensuel', isEnabled: true })
        );
    });

    it('ouvre la copie après duplication', async () => {
        const store = useProjectionsStore();
        const copy = await store.duplicate('P1');
        expect(copy.publicId).toBe('P2');
        expect(store.detail?.publicId).toBe('P2');
    });

    it('reprend le solde et importe, puis montre la fiche recalculée', async () => {
        const store = useProjectionsStore();
        await store.captureStartBalance('P1', ['A1']);
        expect(projectionsApi.captureStartBalance).toHaveBeenCalledWith('P1', ['A1']);
        await store.importLines('P1', { recurringExpensePublicIds: ['R1'], recurringIncomePublicIds: [] });
        expect(projectionsApi.importLines).toHaveBeenCalledWith('P1', { recurringExpensePublicIds: ['R1'], recurringIncomePublicIds: [] });
        expect(store.detail?.publicId).toBe('P1');
        expect(store.acting).toBe(false);
    });

    it('offre (D10) : un refus PLAN_REQUIRED à la création est retenu, puis effacé par la création suivante', async () => {
        const store = useProjectionsStore();
        const refusal = new AppError('Les projections font partie des Outils.', 403, 'PLAN_REQUIRED', {
            featureCode: 'tools',
            requiredPlanCode: 'solo'
        });
        vi.mocked(projectionsApi.create).mockRejectedValueOnce(refusal);
        await expect(store.create({ name: 'X', horizonMonths: 6 })).rejects.toBe(refusal);
        expect(store.planRequired).toEqual({ featureCode: 'tools', requiredPlanCode: 'solo' });

        await store.create({ name: 'X', horizonMonths: 6 });
        expect(store.planRequired).toBeNull();
        vi.mocked(projectionsApi.duplicate).mockRejectedValueOnce(new AppError('Autre', 400));
        await expect(store.duplicate('P1')).rejects.toThrow('Autre');
        expect(store.planRequired).toBeNull();
    });
});
