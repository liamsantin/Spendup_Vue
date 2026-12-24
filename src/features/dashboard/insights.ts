import { fetchWrapper } from '@/utils/helpers/fetch-helpers';

/** Type de dépense dans la répartition du mois (les trois types de catégorie, plus « non classé »). */
export type MonthSpendingKind = 'obligatoire' | 'plaisir' | 'epargne' | 'nonClasse';

export type SpendingKindShare = {
    kind: MonthSpendingKind;
    amount: number;
    /** Fraction des sorties (0 à 1). */
    share: number;
};

export type MonthFlows = {
    income: number;
    expense: number;
    /** Revenus − sorties : le reste à dépenser. */
    balance: number;
    /** (balance + sorties épargne) / revenus, en fraction ; `null` sans revenus. */
    savingsRate: number | null;
    byKind: SpendingKindShare[];
    count: number;
};

export type OtherCurrencyFlows = {
    currency: string;
    actualIncome: number;
    actualExpense: number;
    plannedIncome: number;
    plannedExpense: number;
};

/** Devise convertie au cours du jour de chaque opération : **déjà comprise** dans les totaux, jamais à ajouter. */
export type ConvertedCurrencyFlows = {
    original: OtherCurrencyFlows;
    /** Mêmes montants dans la devise du résumé. */
    converted: OtherCurrencyFlows;
};

/** Périmètre de `GET /api/insights/month`. Absent = `visible`. */
export type MonthScope = 'visible' | 'personnel' | 'foyer';

/** Réponse de `GET /api/insights/month` : constaté (transactions) et prévu (échéances ouvertes) séparés. */
export type MonthInsights = {
    month: string;
    /** Premier jour de la période : le jour de début du mois financier de l'utilisateur (le 1er par défaut). */
    from: string;
    /** Dernier jour pris en compte : fin de la période (veille du jour de début du mois suivant), ou la date `to` demandée. */
    to: string;
    currency: string;
    actual: MonthFlows;
    planned: MonthFlows;
    total: MonthFlows;
    savingsTransfers: number;
    convertedCurrencies: ConvertedCurrencyFlows[];
    /** Devises sans aucun cours connu : dans aucun total. */
    otherCurrencies: OtherCurrencyFlows[];
    hiddenCount: number;
    /** Sorties constatées par catégorie, de la plus grosse à la plus petite ; `null` = sans catégorie. */
    expenseByCategory: { categoryPublicId: string | null; amount: number }[];
};

export const insightsApi = {
    /**
     * Résumé du mois `YYYY-MM`, calculé côté serveur sans pagination. Le mois suit le mois financier de l'utilisateur
     * (du jour S au jour S-1 du mois suivant, voir `financial-month.ts`). `to` (`YYYY-MM-DD`, dans la période) limite le constaté et le prévu aux jours jusqu’à cette date.
     */
    month(month: string, currency?: string | null, to?: string | null, scope?: MonthScope | null) {
        const params = new URLSearchParams({ month });
        if (currency) params.set('currency', currency);
        if (to) params.set('to', to);
        if (scope && scope !== 'visible') params.set('scope', scope);
        return fetchWrapper.get(`/api/insights/month?${params}`) as Promise<MonthInsights>;
    }
};

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

/** Mois `YYYY-MM` de la date donnée (heure locale). */
export function monthKey(date = new Date()): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

/** Décale un mois `YYYY-MM` de `delta` mois. */
export function shiftMonth(key: string, delta: number): string {
    const [year, month] = key.split('-').map(Number);
    return monthKey(new Date(year, month - 1 + delta, 1));
}

/** Premier jour du mois `YYYY-MM`, pour l’affichage. */
export function monthStart(key: string): Date {
    const [year, month] = key.split('-').map(Number);
    return new Date(year, month - 1, 1);
}

/** Segments de la barre de répartition : types non nuls seulement, dans l’ordre de l’API. */
export function spendingSegments(flows: MonthFlows | null | undefined): SpendingKindShare[] {
    return (flows?.byKind ?? []).filter((row) => row.amount > 0);
}
