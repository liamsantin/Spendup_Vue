export type BudgetPeriode = 'hebdomadaire' | 'mensuel' | 'trimestriel' | 'annuel';

export type BudgetCurrency = 'CHF' | 'EUR' | 'USD' | 'GBP';

/** Report d'une période sur la suivante (lot 3d) : aucun, reste positif seulement, reste et dépassement. */
export type BudgetRollover = 'aucun' | 'reliquat' | 'integral';

/** Dépenses de la période dans une autre devise. */
export type BudgetOtherCurrency = {
    currency: string;
    amount: number;
    /** Converti au cours du jour de chaque dépense, déjà dans `spentAmount` ; `null` = aucun cours connu, non compté. */
    convertedAmount: number | null;
};

export type Budget = {
    publicId: string;
    name: string;
    limitAmount: number;
    currency: BudgetCurrency;
    periode: BudgetPeriode;
    startDate: string;
    endDate: string | null;
    isActive: boolean;
    categoryPublicId: string | null;
    periodStart: string;
    periodEnd: string;
    spentAmount: number;
    remainingAmount: number;
    percentUsed: number;
    isCurrent: boolean;
    createdAt: string;
    updatedAt: string | null;
    /** Budget commun du foyer. Sans catégorie : toutes les dépenses des comptes communs. */
    isFamily?: boolean;
    /** Mode de report (lot 3d) ; absent = `aucun`. */
    rollover?: BudgetRollover;
    /** Report entrant des périodes passées (négatif : dépassement reporté). */
    carriedAmount?: number;
    /** Limite + report ; `remainingAmount` et `percentUsed` portent sur ce disponible. */
    availableAmount?: number;
    /** Début de la période à partir de laquelle le report se cumule. */
    rolloverSince?: string | null;
    otherCurrencies?: BudgetOtherCurrency[] | null;
};

export type BudgetList = {
    items: Budget[];
    totalCount: number;
};

export type ListBudgetsQuery = {
    isActive?: boolean;
    categoryPublicId?: string;
    periode?: BudgetPeriode;
};

export type CreateBudgetPayload = {
    name: string;
    limitAmount: number;
    periode: BudgetPeriode;
    startDate: string;
    endDate?: string | null;
    isActive?: boolean;
    categoryPublicId?: string | null;
    currency?: BudgetCurrency | null;
    /** Budget commun du foyer actif (propriétaire ou admin). */
    family?: boolean;
    rollover?: BudgetRollover;
};

export type UpdateBudgetPayload = {
    name: string;
    limitAmount: number;
    periode: BudgetPeriode;
    startDate: string;
    endDate: string | null;
    isActive: boolean;
    categoryPublicId: string | null;
    currency: BudgetCurrency;
    rollover: BudgetRollover;
};

export const BUDGET_PERIODES: BudgetPeriode[] = ['hebdomadaire', 'mensuel', 'trimestriel', 'annuel'];

export const BUDGET_ROLLOVERS: BudgetRollover[] = ['aucun', 'reliquat', 'integral'];

export const BUDGET_CURRENCIES: BudgetCurrency[] = ['CHF', 'EUR', 'USD', 'GBP'];

export const BUDGET_NAME_MAX = 150;

/** Avertissement : seuil réglé par l'utilisateur (`budgetAlertThreshold`, 80 par défaut), lu par `userBudgetAlertThreshold()`. */
export const BUDGET_ALERT_OVER_PERCENT = 100;
