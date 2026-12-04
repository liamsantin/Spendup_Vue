import type { LegalParameters } from '@/features/aids/types';
import { demoDb } from '@/features/demo/db';
import { demoLegalParameters } from '@/features/demo/legal-parameters';
import { computeRetirement, retirementInputIssue, type RetirementLegal } from '@/features/retirement/calculator';
import {
    RETIREMENT_DEFAULT_SPREAD_YEARS,
    type RetirementInput,
    type RetirementPillar3aBalance,
    type RetirementProfile,
    type RetirementResult
} from '@/features/retirement/types';
import { AppError } from '@/utils/errors/app-error';

const round2 = (value: number): number => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

/** Saisie arrondie et complétée (répartition des réglages, 20 ans par défaut), comme l’API. */
function normalize(body: Partial<RetirementInput>): RetirementInput {
    const gender = String(body.gender ?? '')
        .trim()
        .toLowerCase();
    return {
        birthYear: Number(body.birthYear),
        gender: gender as RetirementInput['gender'],
        avsMonthlyPension: round2(body.avsMonthlyPension ?? 0),
        lppAnnualPension: round2(body.lppAnnualPension ?? 0),
        lppCapital: round2(body.lppCapital ?? 0),
        lppConversionRatePercent: round2(body.lppConversionRatePercent ?? 0),
        pillar3aCapital: round2(body.pillar3aCapital ?? 0),
        pillar3aSpreadYears: body.pillar3aSpreadYears ?? demoDb().settings.pillar3aSpreadYears ?? RETIREMENT_DEFAULT_SPREAD_YEARS,
        monthlyExpensesOverride:
            body.monthlyExpensesOverride === null || body.monthlyExpensesOverride === undefined
                ? null
                : round2(body.monthlyExpensesOverride),
        expectedReturnPercent: round2(body.expectedReturnPercent ?? 0),
        annualSalary: round2(body.annualSalary ?? 0),
        pillar3aAnnualContribution: round2(body.pillar3aAnnualContribution ?? 0),
        pillar3aReturnPercent: round2(body.pillar3aReturnPercent ?? 0),
        inflationPercent: round2(body.inflationPercent ?? 0),
        lppCapitalIsCurrent: body.lppCapitalIsCurrent === true
    };
}

function checked(body: Partial<RetirementInput>): RetirementInput {
    const input = normalize(body);
    const issue = retirementInputIssue(input, new Date());
    if (issue) throw new AppError(issue, 400);
    return input;
}

/** Paramètres du calcul retraite tirés du catalogue légal (même lecture que l’API). */
export function retirementLegal(parameters: LegalParameters): RetirementLegal {
    const item = (key: string) => parameters.items.find((parameter) => parameter.key === key);
    const value = (key: string): number => item(key)?.value ?? 0;
    return {
        year: parameters.year,
        avsPensionMin: value('avsPensionMin'),
        avsPensionMax: value('avsPensionMax'),
        lppMinConversionRatePercent: value('lppMinConversionRate'),
        lppEntryThreshold: value('lppEntryThreshold'),
        lppCoordinationDeduction: value('lppCoordinationDeduction'),
        lppMinCoordinatedSalary: value('lppMinCoordinatedSalary'),
        lppMaxSalary: value('lppMaxSalary'),
        lppMinInterestRatePercent: value('lppMinInterestRate'),
        lppOldAgeCreditRates: item('lppOldAgeCreditRates')?.values ?? [],
        pillar3aMaxWithLpp: value('pillar3aMaxWithLpp'),
        pillar3aMaxWithoutLpp: value('pillar3aMaxWithoutLpp'),
        pillar3aRateWithoutLpp: value('pillar3aRateWithoutLpp')
    };
}

function legal(): RetirementLegal {
    return retirementLegal(demoLegalParameters(null));
}

/** Estimation de la démo : sans transactions chiffrées, les dépenses viennent de la saisie seulement. */
export function demoRetirementSimulate(body: Partial<RetirementInput>): RetirementResult {
    return computeRetirement(checked(body), legal(), demoDb().settings.defaultCurrency, null, new Date());
}

export function demoRetirementGet(): RetirementProfile {
    const db = demoDb();
    return { input: db.retirementProfile?.input ?? null, updatedAt: db.retirementProfile?.updatedAt ?? null };
}

export function demoRetirementSave(body: Partial<RetirementInput>): RetirementProfile {
    const profile: RetirementProfile = { input: checked(body), updatedAt: new Date().toISOString() };
    demoDb().retirementProfile = profile;
    return profile;
}

export function demoRetirementRemove(): void {
    demoDb().retirementProfile = null;
}

/** `GET /api/retirement/pillar3a-balance` : la démo n'a pas de compte 3a. */
export function demoRetirementPillar3aBalance(): RetirementPillar3aBalance {
    return { total: 0, currency: 'CHF', accountCount: 0, otherCurrencyCount: 0 };
}
