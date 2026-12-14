/**
 * Projections (`/api/projections`) : scénarios enregistrés, solde de départ figé, lignes saisies ou importées, solde
 * projeté mois par mois. Hypothèses saisies, pas une prévision. Contrat : `docs/features/projections/contract.md`.
 */
import type { Currency } from '@/features/accounts/types';

/** Limites de l'API (`ProjectionRules`). */
export const PROJECTION_MAX_SAVED = 50;
export const PROJECTION_MAX_LINES = 200;
export const PROJECTION_NAME_MAX = 150;
export const PROJECTION_DESCRIPTION_MAX = 2000;
export const PROJECTION_LABEL_MAX = 200;
export const PROJECTION_HORIZON_MIN = 1;
export const PROJECTION_HORIZON_MAX = 120;
export const PROJECTION_INTERVAL_MAX = 120;
export const PROJECTION_AMOUNT_MAX = 1_000_000_000;
/** Raccourcis d'horizon proposés à la création (D11). */
export const PROJECTION_HORIZON_PRESETS = [3, 6, 12, 24] as const;
export const PROJECTION_DEFAULT_HORIZON = 6;

export type ProjectionStartBalanceSource = 'zero' | 'manual' | 'accounts';
export const PROJECTION_START_BALANCE_SOURCES: ProjectionStartBalanceSource[] = ['zero', 'manual', 'accounts'];

/** Cadence d'une ligne (D6) ; `aucun` = ponctuelle, `moisPersonnalise` = « tous les N mois ». */
export type ProjectionRecurrence = 'aucun' | 'hebdomadaire' | 'mensuel' | 'trimestriel' | 'semestriel' | 'annuel' | 'moisPersonnalise';
export const PROJECTION_RECURRENCES: ProjectionRecurrence[] = [
    'aucun',
    'hebdomadaire',
    'mensuel',
    'trimestriel',
    'semestriel',
    'annuel',
    'moisPersonnalise'
];

export type ProjectionLineOrigin = 'manual' | 'recurringExpense' | 'recurringIncome';

export interface ProjectionStartBalanceRequest {
    source: ProjectionStartBalanceSource;
    amount?: number | null;
    accountPublicIds?: string[] | null;
}

export interface CreateProjectionPayload {
    name: string;
    horizonMonths: number;
    description?: string | null;
    currency?: string | null;
    /** `YYYY-MM-DD` ; ignorée quand le solde vient des comptes (la date de capture la remplace). */
    startDate?: string | null;
    startBalance?: ProjectionStartBalanceRequest | null;
}

/** Modification : solde `zero` ou `manual` seulement ; absent = inchangé. */
export interface UpdateProjectionPayload {
    name: string;
    horizonMonths: number;
    startDate: string;
    description?: string | null;
    startBalance?: ProjectionStartBalanceRequest | null;
}

export interface SaveProjectionLinePayload {
    label: string;
    amount: number;
    isInflow: boolean;
    firstDate: string;
    recurrence: ProjectionRecurrence;
    intervalMonths?: number | null;
    endDate?: string | null;
    isEnabled?: boolean;
}

export interface ProjectionStartBalanceAccount {
    publicId: string;
    name: string;
    balance: number;
}

export interface ProjectionStartBalanceAccountList {
    currency: string;
    items: ProjectionStartBalanceAccount[];
}

export interface ProjectionStartBalance {
    source: ProjectionStartBalanceSource;
    amount: number;
    capturedAt: string | null;
    accounts: ProjectionStartBalanceAccount[];
}

export interface ProjectionLine {
    publicId: string;
    label: string;
    amount: number;
    isInflow: boolean;
    firstDate: string;
    recurrence: ProjectionRecurrence;
    intervalMonths: number | null;
    endDate: string | null;
    isEnabled: boolean;
    origin: ProjectionLineOrigin;
    originPublicId: string | null;
    originLabel: string | null;
    sortOrder: number;
}

/** Occurrence : montant signé (positif = entrée). */
export interface ProjectionOccurrence {
    date: string;
    linePublicId: string | null;
    label: string;
    amount: number;
}

/** Mois civil (premier et dernier partiels possibles) ; point bas en fin de journée. */
export interface ProjectionMonth {
    year: number;
    month: number;
    from: string;
    to: string;
    openingBalance: number;
    inflows: number;
    outflows: number;
    net: number;
    closingBalance: number;
    lowestBalance: number;
    lowestDate: string;
    occurrences: ProjectionOccurrence[];
}

export interface ProjectionResult {
    startDate: string;
    endDate: string;
    startBalance: number;
    finalBalance: number;
    totalInflows: number;
    totalOutflows: number;
    net: number;
    lowestBalance: number;
    lowestDate: string;
    firstNegativeDate: string | null;
    months: ProjectionMonth[];
}

export interface ProjectionSummary {
    publicId: string;
    name: string;
    description: string | null;
    currency: Currency;
    startDate: string;
    horizonMonths: number;
    endDate: string;
    isPast: boolean;
    startBalance: number;
    startBalanceSource: ProjectionStartBalanceSource;
    finalBalance: number;
    lowestBalance: number;
    lowestDate: string;
    firstNegativeDate: string | null;
    lineCount: number;
    /** Solde en fin de chaque mois (mini-courbe). */
    monthEndBalances: number[];
    createdAt: string;
    updatedAt: string | null;
}

export interface ProjectionList {
    items: ProjectionSummary[];
    totalCount: number;
}

export interface ProjectionDetail {
    publicId: string;
    name: string;
    description: string | null;
    currency: Currency;
    startDate: string;
    horizonMonths: number;
    endDate: string;
    isPast: boolean;
    startBalance: ProjectionStartBalance;
    lines: ProjectionLine[];
    result: ProjectionResult;
    createdAt: string;
    updatedAt: string | null;
}

/** Récurrence copiée par l'import : charge ou revenu. */
export type ProjectionImportKind = 'recurringExpense' | 'recurringIncome';

/** Raison d'un refus à l'import. */
export type ProjectionImportReason = 'dailyCadence' | 'customCadence' | 'noUpcomingDate';

/** Hausse datée d'une charge dans l'horizon : l'import ouvre une ligne de plus dès cette date (D9). */
export interface ProjectionImportPriceChange {
    effectiveFrom: string;
    amount: number;
}

/**
 * Récurrence importable. `amount` : montant en vigueur à `firstDate` ; `importable` faux avec `reason` ; `isShared` :
 * charge avec participants (montant total copié) ; `alreadyImported` : déjà dans la projection.
 */
export interface ProjectionImportCandidate {
    kind: ProjectionImportKind;
    publicId: string;
    name: string;
    isInflow: boolean;
    amount: number;
    recurrence: ProjectionRecurrence | null;
    intervalMonths: number | null;
    firstDate: string | null;
    endDate: string | null;
    importable: boolean;
    reason: ProjectionImportReason | null;
    isShared: boolean;
    alreadyImported: boolean;
    priceChanges: ProjectionImportPriceChange[];
}

export interface ProjectionImportCandidateList {
    currency: string;
    startDate: string;
    horizonMonths: number;
    items: ProjectionImportCandidate[];
}

/** Import tout ou rien. */
export interface ImportProjectionLinesPayload {
    recurringExpensePublicIds: string[];
    recurringIncomePublicIds: string[];
}
