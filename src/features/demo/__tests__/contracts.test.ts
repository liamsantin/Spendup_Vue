import { beforeEach, describe, expect, it } from 'vitest';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { todayYmd } from '@/features/demo/recurring';
import type { Contract, ContractsListResult } from '@/features/contracts/types';
import { AppError } from '@/utils/errors/app-error';

const call = <T>(method: string, url: string, body?: unknown) => handleDemoRequest(method, url, body) as T;

describe('contrats de la démo (API simulée)', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('liste : bail et LAMal à résilier bientôt, Swisscom lié à sa charge, un abonnement résilié', () => {
        const { items } = call<ContractsListResult>('GET', '/api/contracts');
        expect(items).toHaveLength(4);
        const byId = Object.fromEntries(items.map((c) => [c.publicId, c]));
        expect(byId.CTRBAIL.effectiveNoticeTerm).toBe('endOfMonth');
        expect(byId.CTRBAIL.daysToDeadline).toBeGreaterThanOrEqual(0);
        expect(byId.CTRBAIL.daysToDeadline).toBeLessThanOrEqual(31);
        expect(byId.CTRLAMA.cancellationDeadline).not.toBeNull();
        expect(byId.CTRSWC1.expenses.map((e) => e.publicId)).toEqual(['REXSWC1']);
        expect(byId.CTRSWC1.tierName).toBeTruthy();
        expect(byId.CTRFIT1.status).toBe('resilie');
    });

    it('création liée à une charge, refus d’une charge déjà liée', () => {
        const created = call<Contract>('POST', '/api/contracts', {
            name: 'Abonnement Netflix',
            type: 'abonnement',
            startDate: '2024-01-01',
            renewalAuto: false,
            noticeValue: 0,
            noticeUnit: 'days',
            noticeTerm: 'anyDay',
            recurringExpensePublicIds: ['REXNFL1']
        });
        expect(created.expenses.map((e) => e.publicId)).toEqual(['REXNFL1']);
        expect(created.nextPossibleEnd).toBe(todayYmd());
        expect(() =>
            call('POST', '/api/contracts', {
                name: 'Doublon',
                type: 'abonnement',
                startDate: '2024-01-01',
                recurringExpensePublicIds: ['REXSWC1']
            })
        ).toThrow(AppError);
    });

    it('résiliation : fin à la prochaine fin possible, charge arrêtée, puis annulation', () => {
        const before = call<Contract>('GET', '/api/contracts/CTRSWC1');
        const cancelled = call<Contract>('POST', '/api/contracts/CTRSWC1/cancellation', {
            sentOn: null,
            effectiveOn: null,
            endRecurring: true
        });
        expect(cancelled.cancellationEffectiveOn).toBe(before.nextPossibleEnd);
        expect(cancelled.cancellationDeadline).toBeNull();
        expect(demoDb().recurringExpenses.find((e) => e.publicId === 'REXSWC1')?.endDate).toBe(before.nextPossibleEnd);

        const undone = call<Contract>('DELETE', '/api/contracts/CTRSWC1/cancellation');
        expect(undone.cancellationEffectiveOn).toBeNull();
        expect(undone.cancellationDeadline).toBe(before.cancellationDeadline);
    });

    it('suspension, reprise et suppression', () => {
        expect(call<Contract>('POST', '/api/contracts/CTRBAIL/suspend').status).toBe('suspendu');
        expect(() => call('POST', '/api/contracts/CTRBAIL/suspend')).toThrow(AppError);
        expect(call<Contract>('POST', '/api/contracts/CTRBAIL/resume').status).toBe('active');
        expect(call('DELETE', '/api/contracts/CTRBAIL')).toBeUndefined();
        expect(() => call('GET', '/api/contracts/CTRBAIL')).toThrow(AppError);
    });
});

describe('contrats dans le calendrier de la démo', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('dernier jour pour résilier à l’échéance, sans montant ; rien pour le bail résiliable chaque fin de mois', () => {
        const { items } = call<{
            items: { sourceKey: string; entityPublicId: string; title: string; amount: number | null; startDate: string }[];
        }>('GET', `/api/calendar/occurrences?from=${todayYmd()}&to=2027-12-31`);
        const lease = items.filter((o) => o.sourceKey === 'contract' && o.entityPublicId === 'CTRBAIL');
        expect(lease.map((o) => o.title)).toEqual([]);
        const swisscom = items.filter((o) => o.sourceKey === 'contract' && o.entityPublicId === 'CTRSWC1');
        expect(swisscom.map((o) => o.title)).toContain('Dernier jour pour résilier : Abonnement mobile');
        expect(swisscom.every((o) => o.amount === null)).toBe(true);
    });
});
