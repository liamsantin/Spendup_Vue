import { beforeEach, describe, expect, it } from 'vitest';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { todayYmd } from '@/features/demo/recurring';
import type { Contract, ContractsListResult, ContractSuggestionsResult } from '@/features/contracts/types';
import type { Tier } from '@/features/tiers/types';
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

    it('revenus liés : création, modification, refus d’un revenu déjà lié', () => {
        const created = call<Contract>('POST', '/api/contracts', {
            name: 'Contrat de travail',
            type: 'other',
            startDate: '2024-01-01',
            recurringExpensePublicIds: [],
            recurringIncomePublicIds: ['RINSAL1']
        });
        expect(created.incomes.map((i) => i.publicId)).toEqual(['RINSAL1']);
        expect(() =>
            call('POST', '/api/contracts', {
                name: 'Doublon',
                type: 'other',
                startDate: '2024-01-01',
                recurringIncomePublicIds: ['RINSAL1']
            })
        ).toThrow(AppError);
        const updated = call<Contract>('PUT', `/api/contracts/${created.publicId}`, {
            name: 'Contrat de travail',
            type: 'other',
            startDate: '2024-01-01',
            recurringExpensePublicIds: [],
            recurringIncomePublicIds: []
        });
        expect(updated.incomes).toEqual([]);
    });

    it('résiliation : revenus liés arrêtés seulement sur demande', () => {
        const linked = (endIncomes: boolean) => {
            const created = call<Contract>('POST', '/api/contracts', {
                name: `Bail ${endIncomes}`,
                type: 'loyer',
                startDate: '2024-01-01',
                noticeValue: 0,
                noticeUnit: 'days',
                noticeTerm: 'anyDay',
                recurringExpensePublicIds: [],
                recurringIncomePublicIds: [endIncomes ? 'RINSAL1' : 'RINALL1']
            });
            return call<Contract>('POST', `/api/contracts/${created.publicId}/cancellation`, { endRecurring: true, endIncomes });
        };
        const kept = linked(false);
        expect(demoDb().recurringIncomes.find((i) => i.publicId === 'RINALL1')?.endDate ?? null).toBeNull();
        expect(kept.cancellationEffectiveOn).toBe(todayYmd());
        const stopped = linked(true);
        expect(demoDb().recurringIncomes.find((i) => i.publicId === 'RINSAL1')?.endDate).toBe(stopped.cancellationEffectiveOn);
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

    it('un tiers lié à un contrat ne se supprime pas ; délié, il se supprime', () => {
        const tier = call<Tier>('POST', '/api/tiers', { name: 'Salle Fitness', nature: 'company', roles: [] });
        const payload = {
            name: 'Fitness',
            type: 'abonnement',
            startDate: '2024-01-01',
            noticeValue: 0,
            noticeUnit: 'days',
            noticeTerm: 'anyDay'
        };
        const contract = call<Contract>('POST', '/api/contracts', { ...payload, tierPublicId: tier.publicId });

        expect(() => call('DELETE', `/api/tiers/${tier.publicId}`)).toThrow('Impossible de supprimer un tier lié à un contrat.');
        expect(call<Contract>('GET', `/api/contracts/${contract.publicId}`).tierName).toBe('Salle Fitness');

        call('PUT', `/api/contracts/${contract.publicId}`, { ...payload, tierPublicId: null });
        call('DELETE', `/api/tiers/${tier.publicId}`);
        expect(demoDb().tiers.some((t) => t.publicId === tier.publicId)).toBe(false);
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

    it('reprise : charges sans contrat proposées, fiche d’assurance reprise, création tout ou rien', () => {
        const { items } = call<ContractSuggestionsResult>('GET', '/api/contracts/suggestions');
        const ids = items.map((s) => s.recurringExpensePublicId);
        expect(ids.length).toBeGreaterThan(0);
        // déjà liées à un contrat de la démo
        expect(ids).not.toContain('REXSWC1');
        expect(ids).not.toContain('REXCSS1');
        expect(items.every((s) => ['assurance', 'abonnement', 'loyer', 'leasing', 'credit'].includes(s.type))).toBe(true);

        call('DELETE', '/api/contracts/CTRLAMA');
        const lamal = call<ContractSuggestionsResult>('GET', '/api/contracts/suggestions').items.find(
            (s) => s.recurringExpensePublicId === 'REXCSS1'
        );
        const sheet = demoDb().recurringExpenses.find((e) => e.publicId === 'REXCSS1')?.insurance;
        expect(lamal?.contractNumber).toBe(sheet?.policyNumber);
        expect(lamal?.renewalAuto).toBe(true);
        expect(lamal?.endDate && sheet?.renewalDate && lamal.endDate < sheet.renewalDate).toBe(true);

        const count = demoDb().contracts.length;
        expect(() => call('POST', '/api/contracts/from-expenses', { recurringExpensePublicIds: ['REXCSS1', 'REXSWC1'] })).toThrow(AppError);
        expect(demoDb().contracts).toHaveLength(count);

        const created = call<ContractsListResult>('POST', '/api/contracts/from-expenses', { recurringExpensePublicIds: ['REXCSS1'] }).items;
        expect(created).toHaveLength(1);
        expect(created[0].type).toBe('assurance');
        expect(created[0].contractNumber).toBe(sheet?.policyNumber);
        expect(created[0].expenses.map((e) => e.publicId)).toEqual(['REXCSS1']);
        expect(
            call<ContractSuggestionsResult>('GET', '/api/contracts/suggestions').items.some((s) => s.recurringExpensePublicId === 'REXCSS1')
        ).toBe(false);
    });
});
