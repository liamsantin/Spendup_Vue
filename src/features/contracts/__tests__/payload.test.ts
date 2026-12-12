import { describe, expect, it } from 'vitest';
import {
    buildCancellationPayload,
    buildContractPayload,
    contractToFormFields,
    emptyContractFormFields,
    isContractFormDirty
} from '@/features/contracts/payload';
import {
    compareContracts,
    contractTypeForExpense,
    contractTypeForIncome,
    deadlineTone,
    monthlyCostOf,
    monthlySummaryOf
} from '@/features/contracts/format';
import { contractDetailPath, contractPublicIdFromPath } from '@/features/contracts/paths';
import type { Contract } from '@/features/contracts/types';
import { idsFromPath } from '@/layouts/shell/composables/useShellNav';

const valid = () =>
    emptyContractFormFields({ name: ' Bail ', type: 'loyer', startDate: '2021-04-01', noticeValue: '3', noticeUnit: 'months' });

describe('buildContractPayload', () => {
    it('nettoie et convertit', () => {
        const built = buildContractPayload({ ...valid(), expensePublicIds: ['A', 'A', ''], noticeTerm: 'endOfMonth' }, { create: true });
        expect(built).toEqual({
            ok: true,
            payload: expect.objectContaining({
                name: 'Bail',
                noticeValue: 3,
                noticeUnit: 'months',
                noticeTerm: 'endOfMonth',
                renewalMonths: null,
                recurringExpensePublicIds: ['A'],
                family: false
            })
        });
    });

    it('refuse les saisies hors bornes, comme l’API', () => {
        expect(buildContractPayload({ ...valid(), name: '' }, { create: true })).toMatchObject({ ok: false, code: 'nameRequired' });
        expect(buildContractPayload({ ...valid(), type: '' }, { create: true })).toMatchObject({ ok: false, code: 'typeInvalid' });
        expect(buildContractPayload({ ...valid(), endDate: '2020-01-01' }, { create: true })).toMatchObject({ code: 'endDateBeforeStart' });
        expect(buildContractPayload({ ...valid(), noticeValue: '25' }, { create: true })).toMatchObject({ code: 'noticeMonthsOutOfRange' });
        expect(buildContractPayload({ ...valid(), noticeValue: '2.5' }, { create: true })).toMatchObject({ code: 'noticeInvalid' });
        expect(buildContractPayload({ ...valid(), renewalAuto: true, renewalMonths: '0' }, { create: true })).toMatchObject({
            code: 'renewalMonthsInvalid'
        });
    });

    it('reconduction : 12 mois par défaut ; préavis vide = inconnu ; pas de « family » en modification', () => {
        const built = buildContractPayload({ ...valid(), renewalAuto: true, renewalMonths: '', noticeValue: '' }, { create: false });
        expect(built.ok && built.payload.renewalMonths).toBe(12);
        expect(built.ok && built.payload.noticeValue).toBeNull();
        expect(built.ok && 'family' in built.payload).toBe(false);
    });

    it('revenus liés : envoyés sans doublon, modification détectée', () => {
        const built = buildContractPayload({ ...valid(), incomePublicIds: ['R1', 'R1', ''] }, { create: true });
        expect(built.ok && built.payload.recurringIncomePublicIds).toEqual(['R1']);
        expect(built.ok && built.payload.recurringExpensePublicIds).toEqual([]);

        const linked = {
            publicId: 'R1',
            name: 'Sous-location',
            amount: 400,
            currency: 'CHF',
            frequency: 'monthly',
            endDate: null,
            isActive: true
        };
        const contract = {
            publicId: 'C1',
            name: 'Bail',
            type: 'loyer',
            startDate: '2021-04-01',
            endDate: null,
            renewalAuto: false,
            renewalMonths: null,
            noticeValue: 3,
            noticeUnit: 'months',
            noticeTerm: null,
            tierPublicId: null,
            contractNumber: null,
            reminderDaysBefore: null,
            notes: null,
            isFamily: false,
            expenses: [],
            incomes: [linked]
        } as unknown as Contract;
        const fields = contractToFormFields(contract);
        expect(fields.incomePublicIds).toEqual(['R1']);
        expect(isContractFormDirty(contract, fields)).toBe(false);
        expect(isContractFormDirty(contract, { ...fields, incomePublicIds: [] })).toBe(true);
    });
});

describe('buildCancellationPayload', () => {
    it('refuse un envoi futur ou une fin avant l’envoi', () => {
        expect(
            buildCancellationPayload({ sentOn: '2026-12-12', effectiveOn: null, endRecurring: true, endIncomes: false }, '2026-12-11')
        ).toMatchObject({
            code: 'sentOnInvalid'
        });
        expect(
            buildCancellationPayload(
                { sentOn: '2026-12-10', effectiveOn: '2026-12-01', endRecurring: true, endIncomes: false },
                '2026-12-11'
            )
        ).toMatchObject({
            code: 'effectiveOnInvalid'
        });
        expect(buildCancellationPayload({ sentOn: null, effectiveOn: null, endRecurring: false, endIncomes: true }, '2026-12-11')).toEqual({
            ok: true,
            payload: { sentOn: null, effectiveOn: null, endRecurring: false, endIncomes: true }
        });
    });
});

describe('format', () => {
    const contract = (overrides: Partial<Contract>): Contract =>
        ({
            name: 'X',
            status: 'active',
            cancellationDeadline: null,
            nextPossibleEnd: null,
            daysToDeadline: null,
            expenses: [],
            ...overrides
        }) as Contract;

    it('tri : en cours, dernier jour le plus proche, puis terminés', () => {
        const items = [
            contract({ name: 'C', status: 'resilie' }),
            contract({ name: 'B', cancellationDeadline: '2027-01-01' }),
            contract({ name: 'A', cancellationDeadline: '2026-12-20' }),
            contract({ name: 'D' })
        ].sort(compareContracts);
        expect(items.map((c) => c.name)).toEqual(['A', 'B', 'D', 'C']);
    });

    it('urgence, coût mensuel, type depuis une charge, chemins', () => {
        expect(deadlineTone(contract({ daysToDeadline: 10 }))).toBe('danger');
        expect(deadlineTone(contract({ daysToDeadline: 45 }))).toBe('warn');
        expect(deadlineTone(contract({ daysToDeadline: 120 }))).toBeNull();
        expect(
            monthlyCostOf(
                contract({
                    expenses: [
                        { publicId: 'a', name: 'a', amount: 79.9, currency: 'CHF', frequency: 'mensuel', endDate: null, isActive: true },
                        { publicId: 'b', name: 'b', amount: 120, currency: 'CHF', frequency: 'annuel', endDate: null, isActive: true }
                    ]
                })
            )
        ).toEqual({ amount: 89.9, currency: 'CHF' });
        expect(contractTypeForExpense('loyer')).toBe('loyer');
        expect(contractTypeForExpense('impot')).toBe('other');
        expect(contractTypeForIncome('loyerEncaisse')).toBe('loyer');
        expect(contractTypeForIncome('salaire')).toBe('other');
    });

    it('montant mensuel : coût, revenu seul, ou net quand charges et revenus sont liés', () => {
        const rent = { publicId: 'r', name: 'Loyer', amount: 1700, currency: 'CHF', frequency: 'mensuel', endDate: null, isActive: true };
        const share = {
            publicId: 's',
            name: 'Colocataire',
            amount: 850,
            currency: 'CHF',
            frequency: 'mensuel',
            endDate: null,
            isActive: true
        };
        expect(monthlySummaryOf(contract({ expenses: [rent], incomes: [] }))).toMatchObject({ kind: 'cost', amount: 1700 });
        expect(monthlySummaryOf(contract({ expenses: [], incomes: [share] }))).toMatchObject({ kind: 'income', amount: 850 });
        expect(monthlySummaryOf(contract({ expenses: [rent], incomes: [share] }))).toEqual({
            kind: 'netCost',
            amount: 850,
            currency: 'CHF',
            cost: 1700,
            income: 850
        });
        expect(monthlySummaryOf(contract({ expenses: [share], incomes: [rent] }))).toMatchObject({ kind: 'netIncome', amount: 850 });
        expect(monthlySummaryOf(contract({ expenses: [], incomes: [{ ...share, isActive: false }] }))).toBeNull();
        expect(contractPublicIdFromPath(contractDetailPath('ABC'))).toBe('ABC');
        expect(contractPublicIdFromPath('/app/gestion/contrats')).toBeNull();
        expect(idsFromPath('/app/gestion/contrats/ABC')).toEqual({ openId: 'gestion', activeId: 'contracts' });
    });
});
