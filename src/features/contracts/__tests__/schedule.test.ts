import { describe, expect, it } from 'vitest';
import { addMonths, computeTiming, subtractNotice, type ScheduleInput } from '@/features/contracts/schedule';

/** Mêmes cas que `ContractScheduleTests` (API) : un écart signale une règle changée d'un seul côté. */
function make(overrides: Partial<ScheduleInput> & Pick<ScheduleInput, 'startDate'>): ScheduleInput {
    return {
        endDate: null,
        renewalAuto: false,
        renewalMonths: null,
        noticeValue: null,
        noticeUnit: 'days',
        noticeTerm: null,
        status: 'active',
        cancellationEffectiveOn: null,
        ...overrides
    };
}

describe('computeTiming', () => {
    it('fin fixe : dernier jour = fin − préavis, puis expiré', () => {
        const c = make({ startDate: '2024-01-01', endDate: '2026-12-31', noticeValue: 90 });
        expect(computeTiming(c, '2026-06-01')).toEqual({
            status: 'active',
            termEnd: '2026-12-31',
            nextPossibleEnd: '2026-12-31',
            cancellationDeadline: '2026-10-02'
        });
        expect(computeTiming(c, '2026-11-01').cancellationDeadline).toBeNull();
        expect(computeTiming(c, '2027-01-01').status).toBe('expire');
    });

    it('reconduction tacite : passe à la période suivante une fois le délai dépassé', () => {
        const c = make({ startDate: '2020-04-01', endDate: '2021-03-31', renewalAuto: true, noticeValue: 3, noticeUnit: 'months' });
        const before = computeTiming(c, '2026-12-15');
        expect([before.termEnd, before.nextPossibleEnd, before.cancellationDeadline]).toEqual(['2027-03-31', '2027-03-31', '2026-12-31']);
        const after = computeTiming(c, '2027-01-05');
        expect([after.termEnd, after.nextPossibleEnd, after.cancellationDeadline]).toEqual(['2027-03-31', '2028-03-31', '2027-12-31']);
    });

    it('reconduction sans fin : début + durée', () => {
        const c = make({ startDate: '2025-02-15', renewalAuto: true, renewalMonths: 24, noticeValue: 60 });
        const timing = computeTiming(c, '2026-12-01');
        expect(timing.termEnd).toBe('2027-02-14');
        expect(timing.cancellationDeadline).toBe('2026-12-16');
    });

    it('bail suisse : 3 mois pour la fin d’un mois', () => {
        const lease = make({ startDate: '2023-10-01', noticeValue: 3, noticeUnit: 'months', noticeTerm: 'endOfMonth' });
        const timing = computeTiming(lease, '2026-12-11');
        expect(timing.termEnd).toBeNull();
        expect(timing.nextPossibleEnd).toBe('2027-03-31');
        expect(timing.cancellationDeadline).toBe('2026-12-31');
        const january = computeTiming(lease, '2027-01-31');
        expect([january.nextPossibleEnd, january.cancellationDeadline]).toEqual(['2027-04-30', '2027-01-31']);
    });

    it('fin de trimestre', () => {
        const c = make({ startDate: '2024-01-01', noticeValue: 1, noticeUnit: 'months', noticeTerm: 'endOfQuarter' });
        const timing = computeTiming(c, '2026-12-11');
        expect([timing.nextPossibleEnd, timing.cancellationDeadline]).toEqual(['2027-03-31', '2027-02-28']);
    });

    it('à tout moment : pas de date limite', () => {
        const timing = computeTiming(make({ startDate: '2024-01-01', noticeValue: 30, noticeTerm: 'anyDay' }), '2026-12-11');
        expect(timing.nextPossibleEnd).toBe('2027-01-10');
        expect(timing.cancellationDeadline).toBeNull();
    });

    it('résiliation enregistrée, puis résilié', () => {
        const c = make({
            startDate: '2024-01-01',
            endDate: '2026-12-31',
            renewalAuto: true,
            noticeValue: 30,
            cancellationEffectiveOn: '2026-12-31'
        });
        const timing = computeTiming(c, '2026-12-01');
        expect([timing.status, timing.nextPossibleEnd, timing.cancellationDeadline]).toEqual(['active', '2026-12-31', null]);
        expect(computeTiming(c, '2027-01-01').status).toBe('resilie');
    });

    it('suspendu : pas de date limite', () => {
        const timing = computeTiming(
            make({ startDate: '2024-01-01', endDate: '2026-12-31', noticeValue: 30, status: 'suspendu' }),
            '2026-06-01'
        );
        expect(timing.status).toBe('suspendu');
        expect(timing.cancellationDeadline).toBeNull();
    });
});

describe('dates', () => {
    it('préavis en mois : garde la fin de mois, année bissextile', () => {
        expect(subtractNotice('2028-02-29', 3, 'months')).toBe('2027-11-30');
        expect(subtractNotice('2026-12-31', 3, 'months')).toBe('2026-09-30');
        expect(subtractNotice('2026-12-15', 3, 'months')).toBe('2026-09-15');
    });

    it('addMonths ramène au dernier jour du mois comme DateOnly.AddMonths', () => {
        expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
        expect(addMonths('2026-03-31', -13)).toBe('2025-02-28');
    });
});
