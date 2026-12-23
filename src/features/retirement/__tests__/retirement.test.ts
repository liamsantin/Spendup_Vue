import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import {
    computeRetirement,
    coordinatedSalary,
    monthsToRetirement,
    referenceAge,
    retirementInputIssue,
    type RetirementLegal
} from '@/features/retirement/calculator';
import { RETIREMENT_PATH, type RetirementInput, type RetirementProfile, type RetirementResult } from '@/features/retirement/types';
import { idsFromPath } from '@/layouts/shell/composables/useShellNav';
import DemoRoutes from '@/router/DemoRoutes';

const BASE = '/api/retirement';
/** Même date que les tests de l’API : 18 juillet 2026. */
const TODAY = new Date(2026, 6, 18);
/** Montants suisses 2026 du catalogue légal. */
const LEGAL: RetirementLegal = {
    year: 2026,
    avsPensionMin: 1260,
    avsPensionMax: 2520,
    lppMinConversionRatePercent: 6.8,
    lppEntryThreshold: 22680,
    lppCoordinationDeduction: 26460,
    lppMinCoordinatedSalary: 3780,
    lppMaxSalary: 90720,
    lppMinInterestRatePercent: 1.25,
    lppOldAgeCreditRates: [7, 10, 15, 18],
    pillar3aMaxWithLpp: 7258,
    pillar3aMaxWithoutLpp: 36288,
    pillar3aRateWithoutLpp: 20
};

function input(partial: Partial<RetirementInput> = {}): RetirementInput {
    return {
        birthYear: 1970,
        gender: 'male',
        avsMonthlyPension: 2000,
        lppAnnualPension: 0,
        lppCapital: 0,
        lppConversionRatePercent: 0,
        pillar3aCapital: 0,
        pillar3aSpreadYears: 20,
        monthlyExpensesOverride: null,
        expectedReturnPercent: 0,
        annualSalary: 0,
        pillar3aAnnualContribution: 0,
        pillar3aReturnPercent: 0,
        inflationPercent: 0,
        lppCapitalIsCurrent: false,
        ...partial
    };
}

const run = (partial: Partial<RetirementInput>, average: { amount: number; monthsUsed: number } | null = null): RetirementResult =>
    computeRetirement(input(partial), LEGAL, 'CHF', average, TODAY);

beforeEach(() => {
    // La démo prend les paramètres légaux de l'année en cours.
    vi.useFakeTimers({ toFake: ['Date'], now: TODAY });
    resetDemoDb();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('âge de référence', () => {
    it.each([
        ['male', 1962, 65, 0],
        ['female', 1960, 64, 0],
        ['female', 1961, 64, 3],
        ['female', 1962, 64, 6],
        ['female', 1963, 64, 9],
        ['female', 1964, 65, 0]
    ] as const)('%s né en %i : %i ans + %i mois', (gender, year, years, months) => {
        expect(referenceAge(gender, year)).toEqual({ years, extraMonths: months });
    });

    it('compte 102 mois pour un homme né en 1970 en juillet 2026, et 0 une fois l’âge atteint', () => {
        expect(monthsToRetirement(input(), TODAY)).toBe(102);
        expect(monthsToRetirement(input({ birthYear: 1955 }), TODAY)).toBe(0);
    });
});

describe('calcul', () => {
    it('additionne AVS × 13 / 12, LPP et 3a réparti, sans écart quand les rentes couvrent les dépenses', () => {
        const result = run({ lppAnnualPension: 24000, pillar3aCapital: 120000, monthlyExpensesOverride: 4000 });

        expect(result.avsMonthly).toBe(2166.67);
        expect(result.lppMonthly).toBe(2000);
        expect(result.pillar3aMonthly).toBe(500);
        expect(result.totalMonthly).toBe(4666.67);
        expect(result.gap).toBe(-666.67);
        expect(result.coverageRate).toBe(1.1667);
        expect(result.savings).toBeNull();
        expect(result.warnings).toEqual([]);
        expect(result.limits).toEqual(['inflationNotIncluded', 'capitalTaxNotIncluded']);
    });

    it('calcule le capital manquant et l’épargne mensuelle à 0 % sur 102 mois', () => {
        const result = run({ monthlyExpensesOverride: 6000 });

        expect(result.gap).toBe(3833.33);
        expect(result.savings).toEqual({ requiredCapital: 919999.2, monthsToRetirement: 102, returnPercent: 0, monthlySavings: 9019.6 });
    });

    it('baisse l’épargne mensuelle quand un rendement est supposé', () => {
        const flat = run({ monthlyExpensesOverride: 6000 });
        const growing = run({ monthlyExpensesOverride: 6000, expectedReturnPercent: 4 });

        expect(growing.savings?.monthlySavings ?? 0).toBeLessThan(flat.savings?.monthlySavings ?? 0);
        expect(growing.savings?.requiredCapital).toBe(flat.savings?.requiredCapital);
    });

    it('déduit la rente LPP du capital projeté du certificat et du taux de conversion', () => {
        const result = run({ avsMonthlyPension: 0, lppCapital: 500000, lppConversionRatePercent: 6.8, monthlyExpensesOverride: 3000 });

        expect(result.lppMonthly).toBe(2833.33);
        expect(result.lppProjection).toBeNull();
        expect(result.warnings).not.toContain('lppRateBelowMinimum');
        expect(run({ lppCapital: 500000, lppConversionRatePercent: 5 }).warnings).toContain('lppRateBelowMinimum');
    });

    it.each([
        [20000, 0],
        [25000, 3780],
        [80000, 53540],
        [150000, 64260]
    ])('calcule le salaire coordonné LPP 2026 de %i : %i', (salary, expected) => {
        expect(coordinatedSalary(salary, LEGAL)).toBe(expected);
    });

    it('projette les bonifications LPP obligatoires jusqu’à l’âge de référence, comme l’API', () => {
        const result = run({
            birthYear: 1996,
            annualSalary: 80000,
            inflationPercent: 1.25,
            lppCapitalIsCurrent: true,
            monthlyExpensesOverride: 5000
        });

        expect(result.lppProjection?.coordinatedSalary).toBe(53540);
        expect(result.lppProjection?.conversionRatePercent).toBe(6.8);
        expect(result.lppProjection?.projectedCapital).toBe(247087.1);
        expect(result.lppMonthly).toBe(1400.16);
        expect(result.limits).toEqual(['lppMandatoryMinimum']);
    });

    it('fait rapporter l’intérêt minimal à l’avoir actuel sans salaire, et le signale', () => {
        const result = run({ lppCapital: 500000, lppConversionRatePercent: 6.8, lppCapitalIsCurrent: true, monthlyExpensesOverride: 3000 });

        expect(result.lppProjection?.projectedCapital).toBeCloseTo(500000 * Math.pow(1.0125, 102 / 12), 0);
        expect(result.limits).toContain('lppCreditsNotProjected');
    });

    it('escompte la rente d’un certificat du renchérissement', () => {
        const result = run({ lppAnnualPension: 24000, inflationPercent: 1, monthlyExpensesOverride: 4000 });

        expect(result.lppMonthly).toBe(Math.round((24000 / Math.pow(1.01, 102 / 12) / 12) * 100) / 100);
        expect(result.limits).not.toContain('inflationNotIncluded');
    });

    it('plafonne le versement 3a au maximum déductible', () => {
        const affiliated = run({ birthYear: 1996, annualSalary: 80000, pillar3aAnnualContribution: 10000, monthlyExpensesOverride: 5000 });
        expect(affiliated.pillar3aProjection).toEqual({
            currentCapital: 0,
            annualContribution: 7258,
            returnPercent: 0,
            projectedCapital: 250401,
            contributionCapped: true
        });
        expect(affiliated.warnings).toContain('pillar3aContributionCapped');

        const small = run({ birthYear: 1996, annualSalary: 20000, pillar3aAnnualContribution: 5000, monthlyExpensesOverride: 5000 });
        expect(small.pillar3aProjection?.annualContribution).toBe(4000);
        expect(small.warnings).toContain('lppBelowEntryThreshold');
    });

    it('ne propose plus d’épargne mensuelle une fois l’âge de référence atteint', () => {
        const result = run({ birthYear: 1955, monthlyExpensesOverride: 4000 });

        expect(result.alreadyRetired).toBe(true);
        expect(result.savings?.monthlySavings).toBeNull();
        expect(result.savings?.requiredCapital).toBeGreaterThan(0);
    });

    it.each([
        [3000, 'avsAboveMax'],
        [1000, 'avsBelowMin']
    ] as const)('signale une rente AVS de %i hors des bornes de l’année', (pension, warning) => {
        expect(run({ avsMonthlyPension: pension, monthlyExpensesOverride: 3000 }).warnings).toContain(warning);
        expect(run({ avsMonthlyPension: 2000, monthlyExpensesOverride: 3000 }).warnings).toEqual([]);
    });

    it('utilise la moyenne constatée sans dépenses saisies, et le signale quand il n’y en a aucune', () => {
        const average = run({}, { amount: 1500, monthsUsed: 2 });
        expect(average.expensesSource).toBe('average');
        expect(average.monthlyExpenses).toBe(1500);
        expect(average.expensesMonthsUsed).toBe(2);

        const none = run({});
        expect(none.expensesSource).toBe('none');
        expect(none.warnings).toContain('noExpenses');
        expect(none.coverageRate).toBeNull();
    });
});

describe('validation', () => {
    it('refuse les valeurs hors limites, comme l’API', () => {
        for (const partial of [
            { birthYear: 1850 },
            { birthYear: 2020 },
            { avsMonthlyPension: -1 },
            { lppCapital: 500000 },
            { pillar3aSpreadYears: 0 },
            { expectedReturnPercent: 25 },
            { pillar3aReturnPercent: 25 },
            { inflationPercent: 11 },
            { annualSalary: -1 }
        ]) {
            expect(retirementInputIssue(input(partial), TODAY)).not.toBeNull();
        }
        expect(retirementInputIssue(input(), TODAY)).toBeNull();
    });
});

describe('démo', () => {
    it('estime sans enregistrer, avec les bornes de l’année servies par les paramètres légaux', () => {
        const result = handleDemoRequest('POST', `${BASE}/simulate`, input({ monthlyExpensesOverride: 6000 })) as RetirementResult;

        expect(result.legalYear).toBe(2026);
        expect(result.avsPensionMax).toBe(2520);
        expect(result.gap).toBeGreaterThan(0);

        const projected = handleDemoRequest(
            'POST',
            `${BASE}/simulate`,
            input({ birthYear: 1996, annualSalary: 80000, lppCapitalIsCurrent: true, monthlyExpensesOverride: 5000 })
        ) as RetirementResult;
        expect(projected.lppProjection?.coordinatedSalary).toBeGreaterThan(0);
        expect((handleDemoRequest('GET', `${BASE}/profile`) as RetirementProfile).input).toBeNull();
    });

    it('refuse une saisie invalide', () => {
        expect(() => handleDemoRequest('POST', `${BASE}/simulate`, input({ birthYear: 1850 }))).toThrow();
        expect(() => handleDemoRequest('PUT', `${BASE}/profile`, input({ gender: 'x' as never }))).toThrow();
    });

    it('répond sans compte 3a en démo', () => {
        const balance = handleDemoRequest('GET', `${BASE}/pillar3a-balance`) as { total: number; accountCount: number };
        expect(balance.accountCount).toBe(0);
        expect(balance.total).toBe(0);
    });

    it('enregistre un seul profil, le remplace puis le supprime', () => {
        handleDemoRequest('PUT', `${BASE}/profile`, input({ pillar3aCapital: 50000, pillar3aSpreadYears: null }));
        handleDemoRequest('PUT', `${BASE}/profile`, input({ avsMonthlyPension: 2100, pillar3aCapital: 60000, pillar3aSpreadYears: 25 }));

        const saved = handleDemoRequest('GET', `${BASE}/profile`) as RetirementProfile;
        expect(saved.input?.avsMonthlyPension).toBe(2100);
        expect(saved.input?.pillar3aSpreadYears).toBe(25);
        expect(saved.updatedAt).not.toBeNull();

        handleDemoRequest('DELETE', `${BASE}/profile`);
        expect((handleDemoRequest('GET', `${BASE}/profile`) as RetirementProfile).input).toBeNull();
    });
});

describe('navigation', () => {
    it('range la page dans la section Outils, en démo aussi', () => {
        expect(idsFromPath(RETIREMENT_PATH)).toEqual({ openId: 'tools', activeId: 'retirement' });
        expect(idsFromPath('/demo/planning/retraite').activeId).toBe('retirement');
    });

    it('verrouille la page dans la démo', () => {
        const page = (DemoRoutes.children ?? []).find((child) => child.path === 'planning/retraite');
        expect(page?.name).toBe('DemoAppRetirement');
        expect(String(page?.component)).toContain('DemoLockedPage');
    });
});
