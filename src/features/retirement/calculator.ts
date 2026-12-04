import {
    RETIREMENT_AMOUNT_MAX,
    RETIREMENT_CONVERSION_RATE_MAX,
    RETIREMENT_DEFAULT_SPREAD_YEARS,
    RETIREMENT_INFLATION_MAX,
    RETIREMENT_MAX_SPREAD_YEARS,
    RETIREMENT_MIN_AGE,
    RETIREMENT_MIN_BIRTH_YEAR,
    RETIREMENT_RETURN_MAX,
    type RetirementGender,
    type RetirementInput,
    type RetirementLimit,
    type RetirementLppProjection,
    type RetirementPillar3aProjection,
    type RetirementReferenceAge,
    type RetirementResult,
    type RetirementSavingsNeed,
    type RetirementWarning
} from '@/features/retirement/types';

/** Montants légaux suisses de l’année (paramètres légaux, M0) utiles au simulateur. */
export interface RetirementLegal {
    year: number;
    avsPensionMin: number;
    avsPensionMax: number;
    lppMinConversionRatePercent: number;
    lppEntryThreshold: number;
    lppCoordinationDeduction: number;
    lppMinCoordinatedSalary: number;
    lppMaxSalary: number;
    lppMinInterestRatePercent: number;
    /** Bonifications de vieillesse LPP (art. 16) : 25-34, 35-44, 45-54, 55-65 ans. */
    lppOldAgeCreditRates: number[];
    pillar3aMaxWithLpp: number;
    pillar3aMaxWithoutLpp: number;
    pillar3aRateWithoutLpp: number;
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Âge de référence AVS : 65 ans pour les hommes ; pour les femmes 64 ans jusqu’en 1960, 64 ans + 3, 6 ou 9 mois pour 1961,
 * 1962, 1963, puis 65 ans dès 1964. Même règle que l’API.
 */
export function referenceAge(gender: RetirementGender, birthYear: number): RetirementReferenceAge {
    if (gender !== 'female') return { years: 65, extraMonths: 0 };
    if (birthYear <= 1960) return { years: 64, extraMonths: 0 };
    if (birthYear === 1961) return { years: 64, extraMonths: 3 };
    if (birthYear === 1962) return { years: 64, extraMonths: 6 };
    if (birthYear === 1963) return { years: 64, extraMonths: 9 };
    return { years: 65, extraMonths: 0 };
}

/** Mois entre `today` et le mois de l’âge de référence (né en janvier, estimation prudente) ; 0 si déjà atteint. */
export function monthsToRetirement(input: RetirementInput, today: Date): number {
    const age = referenceAge(input.gender, input.birthYear);
    const target = (input.birthYear + age.years) * 12 + age.extraMonths;
    return Math.max(0, target - (today.getFullYear() * 12 + today.getMonth()));
}

/** Message d’erreur de l’API, ou null si la saisie est acceptée. */
export function retirementInputIssue(input: RetirementInput, today: Date): string | null {
    const amounts = [
        input.avsMonthlyPension,
        input.lppAnnualPension,
        input.lppCapital,
        input.pillar3aCapital,
        input.annualSalary,
        input.pillar3aAnnualContribution
    ];
    if (input.monthlyExpensesOverride !== null) amounts.push(input.monthlyExpensesOverride);
    if (
        !Number.isInteger(input.birthYear) ||
        input.birthYear < RETIREMENT_MIN_BIRTH_YEAR ||
        input.birthYear > today.getFullYear() - RETIREMENT_MIN_AGE
    ) {
        return `L'année de naissance doit être comprise entre ${RETIREMENT_MIN_BIRTH_YEAR} et ${today.getFullYear() - RETIREMENT_MIN_AGE}.`;
    }
    if (input.gender !== 'female' && input.gender !== 'male') {
        return 'Le sexe doit être « female » ou « male » (il ne sert qu’à l’âge de référence).';
    }
    if (amounts.some((value) => !Number.isFinite(value) || value < 0 || value > RETIREMENT_AMOUNT_MAX)) {
        return 'Saisissez un montant compris entre 0 et 1 000 000 000.';
    }
    const rate = input.lppConversionRatePercent;
    if (!Number.isFinite(rate) || rate < 0 || rate > RETIREMENT_CONVERSION_RATE_MAX) {
        return `Le taux de conversion doit être compris entre 0 et ${RETIREMENT_CONVERSION_RATE_MAX} %.`;
    }
    if (input.lppCapital > 0 && input.lppAnnualPension === 0 && rate === 0) {
        return 'Saisissez le taux de conversion de votre caisse de pension, ou la rente annuelle de votre certificat LPP.';
    }
    const returns = [input.expectedReturnPercent, input.pillar3aReturnPercent];
    if (returns.some((value) => !Number.isFinite(value) || value < 0 || value > RETIREMENT_RETURN_MAX)) {
        return `Le rendement doit être compris entre 0 et ${RETIREMENT_RETURN_MAX} %.`;
    }
    const inflation = input.inflationPercent;
    if (!Number.isFinite(inflation) || inflation < 0 || inflation > RETIREMENT_INFLATION_MAX) {
        return `Le renchérissement doit être compris entre 0 et ${RETIREMENT_INFLATION_MAX} %.`;
    }
    const spread = input.pillar3aSpreadYears ?? RETIREMENT_DEFAULT_SPREAD_YEARS;
    if (!Number.isInteger(spread) || spread < 1 || spread > RETIREMENT_MAX_SPREAD_YEARS) {
        return `La répartition doit être comprise entre 1 et ${RETIREMENT_MAX_SPREAD_YEARS} ans.`;
    }
    return null;
}

/** Taux annuel réel (fraction) : (1 + nominal) / (1 + renchérissement) - 1. */
const realRate = (nominalPercent: number, inflationPercent: number): number =>
    (1 + nominalPercent / 100) / (1 + inflationPercent / 100) - 1;

/** Taux mensuel équivalent à un taux annuel (fraction), même convention partout dans le simulateur. */
const monthlyRate = (annual: number): number => Math.pow(1 + annual, 1 / 12) - 1;

/**
 * Salaire coordonné LPP (art. 7 et 8) : nul sous le seuil d’entrée ; sinon salaire plafonné à la limite supérieure moins la
 * déduction de coordination, au moins le salaire coordonné minimal. Même règle que l’API.
 */
export function coordinatedSalary(salary: number, legal: RetirementLegal): number {
    if (salary <= 0 || salary < legal.lppEntryThreshold) return 0;
    return Math.max(Math.min(salary, legal.lppMaxSalary) - legal.lppCoordinationDeduction, legal.lppMinCoordinatedSalary);
}

/** Bonification de vieillesse LPP (art. 16) selon l’âge : aucune avant 25 ans, puis 4 tranches de 10 ans. */
function creditRate(rates: number[], age: number): number {
    if (age < 25) return 0;
    if (age < 35) return rates[0] ?? 0;
    if (age < 45) return rates[1] ?? 0;
    if (age < 55) return rates[2] ?? 0;
    return rates[3] ?? 0;
}

/**
 * Rente LPP annuelle en francs d’aujourd’hui : rente ou capital projetés du certificat, escomptés du renchérissement ; ou
 * avoir actuel projeté au minimum légal mois par mois (intérêt minimal réel, bonification de la tranche d’âge de l’année
 * civile). Le capital est converti au taux saisi ou, sans taux, au taux minimal de la partie obligatoire.
 */
function lpp(
    input: RetirementInput,
    legal: RetirementLegal,
    today: Date,
    months: number,
    warnings: RetirementWarning[],
    limits: RetirementLimit[]
): { yearly: number; projection: RetirementLppProjection | null } {
    const coordinated = coordinatedSalary(input.annualSalary, legal);
    if (input.annualSalary > 0 && coordinated === 0) warnings.push('lppBelowEntryThreshold');
    const discount = Math.pow(1 + input.inflationPercent / 100, months / 12);
    if (input.lppAnnualPension > 0) return { yearly: input.lppAnnualPension / discount, projection: null };
    const conversion = input.lppConversionRatePercent > 0 ? input.lppConversionRatePercent : legal.lppMinConversionRatePercent;
    if (!input.lppCapitalIsCurrent) return { yearly: (input.lppCapital * conversion) / 100 / discount, projection: null };
    if (months === 0 || (input.lppCapital === 0 && coordinated === 0)) {
        return { yearly: (input.lppCapital * conversion) / 100, projection: null };
    }

    const rate = monthlyRate(realRate(legal.lppMinInterestRatePercent, input.inflationPercent));
    let capital = input.lppCapital;
    let year = today.getFullYear();
    let month = today.getMonth() + 1;
    for (let i = 0; i < months; i++) {
        capital = capital * (1 + rate) + (coordinated * creditRate(legal.lppOldAgeCreditRates, year - input.birthYear)) / 100 / 12;
        if (++month > 12) {
            month = 1;
            year++;
        }
    }

    limits.push('lppMandatoryMinimum');
    if (coordinated === 0) limits.push('lppCreditsNotProjected');
    const projected = round2(capital);
    return {
        yearly: (projected * conversion) / 100,
        projection: {
            currentCapital: input.lppCapital,
            coordinatedSalary: coordinated,
            interestRatePercent: legal.lppMinInterestRatePercent,
            conversionRatePercent: conversion,
            projectedCapital: projected
        }
    };
}

/**
 * Capital 3a à la retraite en francs d’aujourd’hui : capital et versements mensualisés capitalisés au rendement réel. Le
 * versement est plafonné au maximum déductible (avec caisse de pension, ou 20 % du salaire au plus le plafond sans caisse).
 */
function pillar3a(
    input: RetirementInput,
    legal: RetirementLegal,
    months: number,
    warnings: RetirementWarning[]
): RetirementPillar3aProjection | null {
    if (months === 0 || (input.pillar3aCapital === 0 && input.pillar3aAnnualContribution === 0)) return null;
    const affiliated = input.lppAnnualPension > 0 || input.lppCapital > 0 || coordinatedSalary(input.annualSalary, legal) > 0;
    const cap = affiliated
        ? legal.pillar3aMaxWithLpp
        : input.annualSalary > 0
          ? Math.min(round2((input.annualSalary * legal.pillar3aRateWithoutLpp) / 100), legal.pillar3aMaxWithoutLpp)
          : legal.pillar3aMaxWithoutLpp;
    const contribution = Math.min(input.pillar3aAnnualContribution, cap);
    const capped = input.pillar3aAnnualContribution > cap;
    if (capped) warnings.push('pillar3aContributionCapped');

    const rate = monthlyRate(realRate(input.pillar3aReturnPercent, input.inflationPercent));
    const growth = Math.pow(1 + rate, months);
    const annuity = Math.abs(rate) < 1e-12 ? months : (growth - 1) / rate;
    return {
        currentCapital: input.pillar3aCapital,
        annualContribution: contribution,
        returnPercent: input.pillar3aReturnPercent,
        projectedCapital: round2(input.pillar3aCapital * growth + (contribution / 12) * annuity),
        contributionCapped: capped
    };
}

function savingsNeed(
    gap: number,
    spreadYears: number,
    months: number,
    returnPercent: number,
    inflationPercent: number
): RetirementSavingsNeed {
    const required = round2(gap * 12 * spreadYears);
    if (months === 0) return { requiredCapital: required, monthsToRetirement: 0, returnPercent, monthlySavings: null };
    const rate = monthlyRate(realRate(returnPercent, inflationPercent));
    const monthly = Math.abs(rate) < 1e-12 ? required / months : (required * rate) / (Math.pow(1 + rate, months) - 1);
    return { requiredCapital: required, monthsToRetirement: months, returnPercent, monthlySavings: round2(monthly) };
}

/**
 * Rente totale mensuelle = AVS × 13 / 12 + LPP / 12 + capital 3a projeté réparti sur N années, comparée aux dépenses
 * mensuelles, en francs d’aujourd’hui. Même calcul que l’API (`RetirementCalculator`) ; sert au mode démo.
 * `expensesAverage` : moyenne constatée, ignorée si une dépense est saisie.
 */
export function computeRetirement(
    input: RetirementInput,
    legal: RetirementLegal,
    currency: string,
    expensesAverage: { amount: number; monthsUsed: number } | null,
    today: Date
): RetirementResult {
    const spread = input.pillar3aSpreadYears ?? RETIREMENT_DEFAULT_SPREAD_YEARS;
    const age = referenceAge(input.gender, input.birthYear);
    const months = monthsToRetirement(input, today);
    const warnings: RetirementWarning[] = [];
    const limits: RetirementLimit[] = [];

    const avsMonthly = round2((input.avsMonthlyPension * 13) / 12);
    const { yearly: lppYearly, projection: lppProjection } = lpp(input, legal, today, months, warnings, limits);
    const lppMonthly = round2(lppYearly / 12);
    const pillar3aProjection = pillar3a(input, legal, months, warnings);
    const pillar3aCapital = pillar3aProjection?.projectedCapital ?? input.pillar3aCapital;
    const pillar3aMonthly = round2(pillar3aCapital / (spread * 12));
    const total = round2(avsMonthly + lppMonthly + pillar3aMonthly);

    if (input.avsMonthlyPension > legal.avsPensionMax) warnings.push('avsAboveMax');
    else if (input.avsMonthlyPension > 0 && input.avsMonthlyPension < legal.avsPensionMin) warnings.push('avsBelowMin');
    if (
        input.lppAnnualPension === 0 &&
        input.lppConversionRatePercent > 0 &&
        input.lppConversionRatePercent < legal.lppMinConversionRatePercent &&
        (input.lppCapital > 0 || (lppProjection?.coordinatedSalary ?? 0) > 0)
    ) {
        warnings.push('lppRateBelowMinimum');
    }

    let expenses = 0;
    let source: RetirementResult['expensesSource'] = 'none';
    let monthsUsed = 0;
    if (input.monthlyExpensesOverride !== null) {
        expenses = input.monthlyExpensesOverride;
        source = 'input';
    } else if (expensesAverage && expensesAverage.monthsUsed > 0) {
        expenses = round2(expensesAverage.amount);
        source = 'average';
        monthsUsed = expensesAverage.monthsUsed;
    }
    if (expenses === 0) warnings.push('noExpenses');
    if (months > 0 && input.inflationPercent === 0) limits.push('inflationNotIncluded');
    if (pillar3aCapital > 0) limits.push('capitalTaxNotIncluded');

    const gap = round2(expenses - total);
    return {
        input,
        currency,
        legalYear: legal.year,
        referenceAge: age,
        alreadyRetired: months === 0,
        avsMonthly,
        lppMonthly,
        pillar3aMonthly,
        totalMonthly: total,
        monthlyExpenses: expenses,
        expensesSource: source,
        expensesMonthsUsed: monthsUsed,
        gap,
        coverageRate: expenses > 0 ? Math.round((total / expenses) * 10000) / 10000 : null,
        savings: gap > 0 ? savingsNeed(gap, spread, months, input.expectedReturnPercent, input.inflationPercent) : null,
        avsPensionMin: legal.avsPensionMin,
        avsPensionMax: legal.avsPensionMax,
        lppMinConversionRatePercent: legal.lppMinConversionRatePercent,
        warnings,
        limits,
        lppProjection,
        pillar3aProjection
    };
}
