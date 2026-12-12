import { describe, expect, it } from 'vitest';
import {
    horizonOf,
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
import type { ProjectionLine } from '@/features/projections/types';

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

describe('adresses', () => {
    it('fiche et retour', () => {
        expect(projectionDetailPath('abc')).toBe(`${PROJECTIONS_PATH}/abc`);
        expect(projectionDetailPath(' ')).toBe(PROJECTIONS_PATH);
        expect(projectionPublicIdFromPath('/app/planning/projections/abc')).toBe('abc');
        expect(projectionPublicIdFromPath('/app/planning/projections')).toBeNull();
    });
});
