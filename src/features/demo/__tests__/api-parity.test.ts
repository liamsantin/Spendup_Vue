import { describe, expect, it } from 'vitest';
import cases from '@/features/demo/fixtures/calculation-cases.json';
import { demoLegalParameters } from '@/features/demo/legal-parameters';
import { retirementLegal } from '@/features/demo/retirement';
import { computeRetirement } from '@/features/retirement/calculator';
import type { RetirementInput } from '@/features/retirement/types';
import { computeCompoundInterest, solveCompoundGoal, type CompoundGoalSolve } from '@/features/compound-interest/calculator';
import type { CompoundInterestRequest } from '@/features/compound-interest/types';

/**
 * Parité avec l’API (constat C-T15) : les cas et leurs résultats sont calculés par l’API (`export demo-fixtures`,
 * `npm run sync:demo-fixtures`). Les calculs du front, utilisés par la démo et la page des intérêts composés, doivent
 * donner exactement les mêmes chiffres. Un échec ici signale une règle changée d’un seul côté.
 */
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null));

describe('parité des calculs avec l’API', () => {
    describe('retraite', () => {
        it.each(cases.retirementCases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
            const [y, m, d] = c.today.split('-').map(Number);
            const legal = retirementLegal(demoLegalParameters(y));
            const result = computeRetirement(c.input as RetirementInput, legal, c.currency, null, new Date(y, m - 1, d));
            expect(plain(result)).toEqual(plain(c.result));
        });
    });

    describe('intérêts composés', () => {
        it.each(cases.compoundCases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
            const result = computeCompoundInterest(c.request as CompoundInterestRequest, c.scenarioStep);
            expect(plain(result)).toEqual(plain(c.result));
        });

        it.each(cases.compoundGoalCases.map((c) => [c.name, c] as const))('calcul inverse : %s', (_name, c) => {
            const solution = solveCompoundGoal(c.request as CompoundInterestRequest, c.target, c.solve as CompoundGoalSolve);
            expect(solution).toEqual({ contribution: c.contribution, months: c.months });
        });
    });
});
