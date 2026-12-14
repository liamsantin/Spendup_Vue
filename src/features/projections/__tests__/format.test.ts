import { describe, expect, it } from 'vitest';
import {
    cadenceText,
    copyLabel,
    horizonOf,
    importLineCount,
    importPayload,
    lineToPayload,
    lineFieldsToPayload,
    lineToFields,
    parseProjectionAmount,
    previewEndDate,
    projectionFormIssue,
    projectionLineIssue,
    splitLines,
    type ProjectionLineFields
} from '@/features/projections/format';
import { PROJECTIONS_PATH, projectionDetailPath, projectionPublicIdFromPath } from '@/features/projections/paths';
import { PROJECTION_LABEL_MAX, type ProjectionImportCandidate, type ProjectionLine } from '@/features/projections/types';

function fields(overrides: Partial<ProjectionLineFields> = {}): ProjectionLineFields {
    return {
        label: 'Loyer',
        amountText: '1850',
        isInflow: false,
        firstDate: '2027-01-01',
        recurrence: 'mensuel',
        intervalText: '2',
        endDate: null,
        isEnabled: true,
        ...overrides
    };
}

function line(overrides: Partial<ProjectionLine>): ProjectionLine {
    return {
        publicId: 'l',
        label: 'L',
        amount: 10,
        isInflow: false,
        firstDate: '2027-01-01',
        recurrence: 'aucun',
        intervalMonths: null,
        endDate: null,
        isEnabled: true,
        origin: 'manual',
        originPublicId: null,
        originLabel: null,
        sortOrder: 0,
        ...overrides
    };
}

describe('saisie d’une projection', () => {
    it('lit les montants suisses et refuse le texte', () => {
        expect(parseProjectionAmount("4'250.50")).toBe(4250.5);
        expect(parseProjectionAmount('12,5')).toBe(12.5);
        expect(parseProjectionAmount('-300')).toBe(-300);
        expect(parseProjectionAmount('')).toBeNull();
        expect(parseProjectionAmount('abc')).toBeNaN();
    });

    it('horizon de 1 à 120 mois entiers', () => {
        expect(horizonOf('6')).toBe(6);
        expect(horizonOf('0')).toBeNull();
        expect(horizonOf('121')).toBeNull();
        expect(horizonOf('2.5')).toBeNull();
    });

    it('contrôle nom, horizon et date', () => {
        expect(projectionFormIssue({ name: ' ', horizonText: '6', startDate: '2027-01-01' })).toBe('nameRequired');
        expect(projectionFormIssue({ name: 'A', horizonText: '200', startDate: '2027-01-01' })).toBe('horizonInvalid');
        expect(projectionFormIssue({ name: 'A', horizonText: '6', startDate: '' })).toBe('startDateRequired');
        expect(projectionFormIssue({ name: 'A', horizonText: '6', startDate: '2027-01-01' })).toBeNull();
    });

    it('affiche la fin pendant la saisie', () => {
        expect(previewEndDate('2027-01-01', '6')).toBe('2027-06-30');
        expect(previewEndDate('2027-01-01', 'x')).toBeNull();
    });
});

describe('ligne d’une projection', () => {
    it('contrôle libellé, montant, intervalle et fin', () => {
        expect(projectionLineIssue(fields())).toBeNull();
        expect(projectionLineIssue(fields({ label: '' }))).toBe('labelRequired');
        expect(projectionLineIssue(fields({ amountText: '0' }))).toBe('amountInvalid');
        expect(projectionLineIssue(fields({ amountText: '-5' }))).toBe('amountInvalid');
        expect(projectionLineIssue(fields({ amountText: '2000000000' }))).toBe('amountTooLarge');
        expect(projectionLineIssue(fields({ recurrence: 'moisPersonnalise', intervalText: '0' }))).toBe('intervalInvalid');
        expect(projectionLineIssue(fields({ endDate: '2026-12-31' }))).toBe('endBeforeFirst');
        // Une ligne ponctuelle ignore la fin.
        expect(projectionLineIssue(fields({ recurrence: 'aucun', endDate: '2026-12-31' }))).toBeNull();
    });

    it('construit le corps envoyé à l’API', () => {
        expect(lineFieldsToPayload(fields({ recurrence: 'moisPersonnalise', intervalText: '3', endDate: '2027-12-31' }))).toEqual({
            label: 'Loyer',
            amount: 1850,
            isInflow: false,
            firstDate: '2027-01-01',
            recurrence: 'moisPersonnalise',
            intervalMonths: 3,
            endDate: '2027-12-31',
            isEnabled: true
        });
        const once = lineFieldsToPayload(fields({ recurrence: 'aucun', endDate: '2027-12-31' }));
        expect(once.endDate).toBeNull();
        expect(once.intervalMonths).toBeNull();
    });

    it('reprend une ligne existante sans perdre son état actif', () => {
        const f = lineToFields(line({ amount: 12.5, recurrence: 'mensuel', isEnabled: false }));
        expect(f.amountText).toBe('12.5');
        expect(f.isEnabled).toBe(false);
        expect(lineFieldsToPayload(f).isEnabled).toBe(false);
    });

    it('groupe Entrées / Sorties dans l’ordre d’affichage', () => {
        const { inflows, outflows } = splitLines([
            line({ publicId: 'b', sortOrder: 2 }),
            line({ publicId: 'a', sortOrder: 1, isInflow: true }),
            line({ publicId: 'c', sortOrder: 0 })
        ]);
        expect(inflows.map((l) => l.publicId)).toEqual(['a']);
        expect(outflows.map((l) => l.publicId)).toEqual(['c', 'b']);
    });
});

describe('interrupteur et duplication', () => {
    it('renvoie une ligne telle quelle, sans fin ni intervalle inutiles', () => {
        expect(
            lineToPayload(line({ label: 'Loyer', amount: 1850, recurrence: 'mensuel', endDate: '2027-06-30', isEnabled: false }))
        ).toEqual({
            label: 'Loyer',
            amount: 1850,
            isInflow: false,
            firstDate: '2027-01-01',
            recurrence: 'mensuel',
            intervalMonths: null,
            endDate: '2027-06-30',
            isEnabled: false
        });
        const once = lineToPayload(line({ recurrence: 'aucun', endDate: '2027-06-30', intervalMonths: 3 }));
        expect(once.endDate).toBeNull();
        expect(once.intervalMonths).toBeNull();
        expect(lineToPayload(line({ recurrence: 'moisPersonnalise', intervalMonths: 4 })).intervalMonths).toBe(4);
    });

    it('nomme la copie sans dépasser la limite', () => {
        expect(copyLabel(' Loyer ', ' (copie)')).toBe('Loyer (copie)');
        const long = copyLabel('x'.repeat(PROJECTION_LABEL_MAX), ' (copie)');
        expect(long.length).toBe(PROJECTION_LABEL_MAX);
        expect(long.endsWith(' (copie)')).toBe(true);
    });
});

function candidate(overrides: Partial<ProjectionImportCandidate>): ProjectionImportCandidate {
    return {
        kind: 'recurringExpense',
        publicId: 'c',
        name: 'C',
        isInflow: false,
        amount: 10,
        recurrence: 'mensuel',
        intervalMonths: null,
        firstDate: '2027-01-01',
        endDate: null,
        importable: true,
        reason: null,
        isShared: false,
        alreadyImported: false,
        priceChanges: [],
        ...overrides
    };
}

describe('import depuis les récurrences', () => {
    const items = [
        candidate({ kind: 'recurringIncome', publicId: 'sal', isInflow: true }),
        candidate({ publicId: 'loy', priceChanges: [{ effectiveFrom: '2027-04-01', amount: 1900 }] }),
        candidate({ publicId: 'cafe', importable: false, reason: 'dailyCadence' }),
        candidate({ publicId: 'sal' })
    ];

    it('compte une ligne de plus par hausse datée et ignore les non importables', () => {
        expect(importLineCount(items, [])).toBe(0);
        expect(importLineCount(items, ['recurringIncome:sal', 'recurringExpense:loy', 'recurringExpense:cafe'])).toBe(3);
    });

    it('sépare revenus et charges, même avec un identifiant commun', () => {
        expect(importPayload(items, ['recurringIncome:sal', 'recurringExpense:loy', 'recurringExpense:cafe'])).toEqual({
            recurringExpensePublicIds: ['loy'],
            recurringIncomePublicIds: ['sal']
        });
    });

    it('décrit la cadence d’un candidat', () => {
        const t = (key: string, values?: Record<string, unknown>) => `${key}${values ? JSON.stringify(values) : ''}`;
        const text = cadenceText(t, (d) => d, {
            recurrence: 'mensuel',
            intervalMonths: null,
            firstDate: '2027-01-25',
            endDate: '2027-06-25'
        });
        expect(text).toBe('projections.cadence.mensuel{"date":"2027-01-25"}, projections.cadence.until{"date":"2027-06-25"}');
        expect(
            cadenceText(t, (d) => d, { recurrence: 'aucun', intervalMonths: null, firstDate: '2027-02-10', endDate: '2027-06-25' })
        ).toBe('projections.cadence.once{"date":"2027-02-10"}');
    });
});

describe('adresses', () => {
    it('fiche et retour', () => {
        expect(projectionDetailPath('abc')).toBe(`${PROJECTIONS_PATH}/abc`);
        expect(projectionDetailPath(' ')).toBe(PROJECTIONS_PATH);
        expect(projectionPublicIdFromPath('/app/planning/projections/abc')).toBe('abc');
        expect(projectionPublicIdFromPath('/app/planning/projections')).toBeNull();
    });
});
