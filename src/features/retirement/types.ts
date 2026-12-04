/**
 * Simulateur retraite suisse (`/api/retirement`). Estimation à partir de documents officiels (extrait AVS, certificat LPP,
 * avoirs 3a) : les caisses AVS et LPP font foi. Tous les montants du résultat sont mensuels, en francs d’aujourd’hui.
 * Sans rente de certificat, l’avoir LPP est projeté au minimum légal ; le capital 3a est projeté avec ses versements.
 */
export const RETIREMENT_PATH = '/app/planning/retraite';

export const RETIREMENT_DEFAULT_SPREAD_YEARS = 20;
export const RETIREMENT_MAX_SPREAD_YEARS = 40;
export const RETIREMENT_AMOUNT_MAX = 1_000_000_000;
export const RETIREMENT_CONVERSION_RATE_MAX = 15;
export const RETIREMENT_RETURN_MAX = 20;
export const RETIREMENT_INFLATION_MAX = 10;
export const RETIREMENT_MIN_BIRTH_YEAR = 1920;
export const RETIREMENT_MIN_AGE = 18;

export type RetirementGender = 'female' | 'male';
export const RETIREMENT_GENDERS: RetirementGender[] = ['female', 'male'];

export type RetirementWarning =
    | 'avsAboveMax'
    | 'avsBelowMin'
    | 'lppRateBelowMinimum'
    | 'noExpenses'
    | 'lppBelowEntryThreshold'
    | 'pillar3aContributionCapped';
/** Limites de l’estimation, affichées avec le résultat. */
export type RetirementLimit = 'inflationNotIncluded' | 'capitalTaxNotIncluded' | 'lppMandatoryMinimum' | 'lppCreditsNotProjected';
export type RetirementExpensesSource = 'input' | 'average' | 'none';

export interface RetirementInput {
    birthYear: number;
    gender: RetirementGender;
    /** Rente mensuelle estimée de l’extrait de compte AVS. */
    avsMonthlyPension: number;
    /** Rente annuelle projetée du certificat LPP ; 0 = déduite du capital et du taux de conversion. */
    lppAnnualPension: number;
    lppCapital: number;
    lppConversionRatePercent: number;
    pillar3aCapital: number;
    /** Années sur lesquelles le capital 3a (et le capital manquant) est réparti. */
    pillar3aSpreadYears: number | null;
    /** Dépenses mensuelles saisies ; null = moyenne des mois écoulés. */
    monthlyExpensesOverride: number | null;
    expectedReturnPercent: number;
    /** Salaire annuel brut AVS actuel ; 0 = inconnu. Sert à projeter l’avoir LPP obligatoire et à plafonner le 3a. */
    annualSalary: number;
    /** Versement 3a prévu chaque année jusqu’à la retraite, plafonné au maximum déductible. */
    pillar3aAnnualContribution: number;
    pillar3aReturnPercent: number;
    /** Renchérissement annuel supposé ; les montants sont exprimés en francs d’aujourd’hui. */
    inflationPercent: number;
    /** Vrai : `lppCapital` est l’avoir actuel, projeté au minimum légal ; faux : le capital projeté du certificat. */
    lppCapitalIsCurrent: boolean;
}

/** Projection de l’avoir LPP au minimum légal, sans rente de certificat. */
export interface RetirementLppProjection {
    currentCapital: number;
    /** Salaire coordonné annuel ; 0 = pas de bonifications projetées. */
    coordinatedSalary: number;
    interestRatePercent: number;
    conversionRatePercent: number;
    projectedCapital: number;
}

export interface RetirementPillar3aProjection {
    currentCapital: number;
    annualContribution: number;
    returnPercent: number;
    projectedCapital: number;
    contributionCapped: boolean;
}

export interface RetirementReferenceAge {
    years: number;
    extraMonths: number;
}

export interface RetirementSavingsNeed {
    requiredCapital: number;
    monthsToRetirement: number;
    returnPercent: number;
    /** null si l’utilisateur a déjà atteint l’âge de référence. */
    monthlySavings: number | null;
}

export interface RetirementResult {
    input: RetirementInput;
    currency: string;
    legalYear: number;
    referenceAge: RetirementReferenceAge;
    alreadyRetired: boolean;
    avsMonthly: number;
    lppMonthly: number;
    pillar3aMonthly: number;
    totalMonthly: number;
    monthlyExpenses: number;
    expensesSource: RetirementExpensesSource;
    expensesMonthsUsed: number;
    /** Dépenses - rente totale : positif = manque, négatif = surplus. */
    gap: number;
    coverageRate: number | null;
    savings: RetirementSavingsNeed | null;
    avsPensionMin: number;
    avsPensionMax: number;
    lppMinConversionRatePercent: number;
    warnings: RetirementWarning[];
    limits: RetirementLimit[];
    lppProjection: RetirementLppProjection | null;
    pillar3aProjection: RetirementPillar3aProjection | null;
}

export interface RetirementProfile {
    input: RetirementInput | null;
    updatedAt: string | null;
}

/** Solde actuel des comptes 3e pilier A (CHF) ; `accountCount` 0 = aucun compte 3a. Les autres devises ne sont pas converties. */
export interface RetirementPillar3aBalance {
    total: number;
    currency: string;
    accountCount: number;
    otherCurrencyCount: number;
}
