import { describe, expect, it } from 'vitest';
import golden from './fixtures/engine-cases.golden.json';
import {
    addMonths,
    computeProjection,
    lineDates,
    projectionEndDate,
    toCents,
    type ProjectionEngineLine
} from '@/features/projections/engine';
import type { ProjectionRecurrence } from '@/features/projections/types';

/**
 * Parité avec `ProjectionEngine` (API) : `fixtures/engine-cases.golden.json` est écrit par l'API
 * (`ProjectionEngineGoldenTests`, `SPENDUP_UPDATE_GOLDEN=1`) puis copié ici. Un écart signale une règle changée d'un seul côté.
 */
const RECURRENCES: Record<string, ProjectionRecurrence> = {
    AUCUN: 'aucun',
    HEBDOMADAIRE: 'hebdomadaire',
    MENSUEL: 'mensuel',
    TRIMESTRIEL: 'trimestriel',
    SEMESTRIEL: 'semestriel',
    ANNUEL: 'annuel',
    MOIS_PERSONNALISE: 'moisPersonnalise'
};

type GoldenLine = {
    id: string | null;
    label: string;
    amount: number;
    isInflow: boolean;
    firstDate: string;
    recurrence?: string;
    intervalMonths?: number;
    endDate?: string;
    isEnabled?: boolean;
};

type GoldenCase = {
    name: string;
    input: { startDate: string; horizonMonths: number; startBalance: number; lines: GoldenLine[] };
    expected: unknown;
};

function run(input: GoldenCase['input']) {
    const lines: ProjectionEngineLine[] = input.lines.map((line) => ({
        id: line.id,
        label: line.label,
        amount: line.amount,
        isInflow: line.isInflow,
        firstDate: line.firstDate,
        recurrence: RECURRENCES[line.recurrence ?? 'AUCUN'],
        intervalMonths: line.intervalMonths ?? null,
        endDate: line.endDate ?? null,
        isEnabled: line.isEnabled ?? true
    }));
    const result = computeProjection({ ...input, lines });
    // Même forme que le fichier : occurrences réduites à date, ligne et montant.
    return {
        endDate: result.endDate,
        finalBalance: result.finalBalance,
        totalInflows: result.totalInflows,
        totalOutflows: result.totalOutflows,
        net: result.net,
        lowestBalance: result.lowestBalance,
        lowestDate: result.lowestDate,
        firstNegativeDate: result.firstNegativeDate,
        months: result.months.map((m) => ({
            year: m.year,
            month: m.month,
            from: m.from,
            to: m.to,
            openingBalance: m.openingBalance,
            inflows: m.inflows,
            outflows: m.outflows,
            net: m.net,
            closingBalance: m.closingBalance,
            lowestBalance: m.lowestBalance,
            lowestDate: m.lowestDate,
            occurrences: m.occurrences.map((o) => ({ date: o.date, lineId: o.linePublicId, amount: o.amount }))
        }))
    };
}

describe('moteur des projections : parité avec l’API', () => {
    const cases = (golden as { cases: GoldenCase[] }).cases;

    it('le jeu de parité n’est pas vide', () => {
        expect(cases.length).toBeGreaterThanOrEqual(5);
    });

    it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
        expect(run(c.input)).toEqual(c.expected);
    });
});

describe('moteur des projections : règles', () => {
    it('arrondit au centime, 0.5 loin de zéro, sans erreur de virgule flottante', () => {
        expect(toCents(33.335)).toBe(3334);
        expect(toCents(-33.335)).toBe(-3334);
        expect(toCents(1.005)).toBe(101);
        expect(toCents(0.1 + 0.2)).toBe(30);
    });

    it('fin = départ + horizon − 1 jour ; un 31 tombe le dernier jour des mois courts', () => {
        expect(projectionEndDate('2027-01-01', 6)).toBe('2027-06-30');
        expect(projectionEndDate('2027-01-31', 1)).toBe('2027-02-27');
        expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
    });

    it('une ligne mensuelle du 31 reste calée sur le 31', () => {
        const line: ProjectionEngineLine = {
            id: 'a',
            label: 'Loyer',
            amount: 100,
            isInflow: false,
            firstDate: '2027-01-31',
            recurrence: 'mensuel'
        };
        expect(lineDates(line, '2027-01-01', '2027-04-30')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
    });

    it('somme des montants exacte en centimes', () => {
        const result = computeProjection({
            startDate: '2027-01-01',
            horizonMonths: 1,
            startBalance: 0.1,
            lines: [{ id: 'x', label: 'X', amount: 0.2, isInflow: true, firstDate: '2027-01-02', recurrence: 'aucun' }]
        });
        expect(result.finalBalance).toBe(0.3);
    });
});
