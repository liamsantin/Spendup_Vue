import { isBalanceHidden } from '@/features/accounts/format';
import type { Account, Currency } from '@/features/accounts/types';
import { budgetAvailable } from '@/features/budgets/format';
import { addDaysToYmd, daysBetweenYmd, financialMonthOf, financialMonthRange, shiftMonthKey } from '@/features/dashboard/financial-month';

export type CurrencyTotal = {
    currency: Currency;
    amount: number;
};

export type GreetingPeriod = 'morning' | 'afternoon' | 'evening';

export const DASHBOARD_MASKED_AMOUNT = '••••';
export const DASHBOARD_RECENT_LIMIT = 6;

export function greetingPeriod(now = new Date()): GreetingPeriod {
    const hour = now.getHours();
    if (hour < 12) return 'morning';
    if (hour < 18) return 'afternoon';
    return 'evening';
}

/** Soldes visibles des comptes actifs. L’avatar / hiddenFields restent hors total. */
export function visibleBalances(accounts: Account[]): CurrencyTotal[] {
    return accounts.flatMap(({ currency, currentBalance: amount, ...account }) =>
        account.isActive && !isBalanceHidden(account) && amount != null && Number.isFinite(amount) ? [{ currency, amount }] : []
    );
}

/** Soldes visibles, groupés par devise. */
export function sumVisibleBalances(accounts: Account[]): CurrencyTotal[] {
    const totals = new Map<Currency, number>();
    for (const { currency, amount } of visibleBalances(accounts)) totals.set(currency, (totals.get(currency) ?? 0) + amount);
    return [...totals.entries()]
        .map(([currency, amount]) => ({ currency, amount }))
        .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount) || a.currency.localeCompare(b.currency));
}

export function pickPrimaryCurrency(accounts: Account[], totals: CurrencyTotal[]): Currency | null {
    const primary = accounts.find((account) => account.isOwned && account.isPrimary && account.isActive);
    if (primary && totals.some((row) => row.currency === primary.currency)) {
        return primary.currency;
    }
    return totals[0]?.currency ?? null;
}

/** Nombre de dépenses par catégorie affichées (le reste est regroupé dans « Autres »). */
export const DASHBOARD_TOP_CATEGORIES = 5;
/** Horizon des prochaines échéances, en jours. */
export const DASHBOARD_UPCOMING_DAYS = 30;
export const DASHBOARD_UPCOMING_LIMIT = 5;
export const DASHBOARD_ACCOUNTS_LIMIT = 5;

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

/** Jours entre `today` et `value` (`YYYY-MM-DD`) : 0 aujourd’hui, 1 demain, −1 hier. */
export function daysFromToday(value: string, today: string): number {
    return Math.round((toLocalDay(value).getTime() - toLocalDay(today).getTime()) / 86_400_000);
}

export function ymd(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export type DateRange = { from: string; to: string };

/** Jour calendaire `YYYY-MM-DD` → date locale (minuit). Une `Date` est rendue telle quelle. */
function toLocalDay(value: string | Date): Date {
    if (value instanceof Date) return value;
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
}

/**
 * Mois en cours jusqu’à aujourd’hui, et même période du mois précédent (autant de jours depuis le début du mois,
 * bornée à la fin de ce mois : comparer un 10 octobre à un 10 septembre, pas à tout septembre).
 * Le mois suit le mois financier de l’utilisateur (`financialMonthStartDay`) : avec S = 25, le 3 décembre est dans
 * la période du 25 novembre au 24 décembre. S = 1 : le mois civil.
 * @param today Jour courant : `YYYY-MM-DD` dans le fuseau des réglages (`todayInTimeZone`), ou une date locale.
 * @param startDay Jour de début du mois financier (1 à 28).
 */
export function monthToDateRanges(today: string | Date = new Date(), startDay = 1): { current: DateRange; previous: DateRange } {
    const todayYmd = ymd(toLocalDay(today));
    const month = financialMonthOf(todayYmd, startDay);
    const current = financialMonthRange(month, startDay);
    const previous = financialMonthRange(shiftMonthKey(month, -1), startDay);
    const sameDay = addDaysToYmd(previous.from, daysBetweenYmd(current.from, todayYmd));
    return {
        current: { from: current.from, to: todayYmd },
        previous: { from: previous.from, to: sameDay < previous.to ? sameDay : previous.to }
    };
}

type FlowTransaction = { type: string; amount: number | null; currency: string; categoryPublicId?: string | null };

export type MonthFlows = { income: number; expense: number; net: number; count: number };

/**
 * Revenus et dépenses d’une devise. Les transferts (entre mes comptes) et les montants masqués sont ignorés.
 * Les montants sont positifs : le type porte le sens.
 */
export function summarizeFlows(transactions: readonly FlowTransaction[], currency: string): MonthFlows {
    let income = 0;
    let expense = 0;
    let count = 0;
    for (const tx of transactions) {
        if (tx.currency !== currency || tx.amount == null || !Number.isFinite(tx.amount)) continue;
        if (tx.type === 'revenu') income += Math.abs(tx.amount);
        else if (tx.type === 'depense') expense += Math.abs(tx.amount);
        else continue;
        count += 1;
    }
    return { income, expense, net: income - expense, count };
}

/** Variation en % (arrondie) ; `null` si la base est nulle (pas de comparaison possible). */
export function percentChange(current: number, previous: number): number | null {
    if (!previous) return null;
    return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

export type CategorySpend = { categoryPublicId: string | null; amount: number; share: number };

/** Dépenses d’une devise par catégorie, triées ; au-delà de `limit`, regroupées sous `categoryPublicId: 'other'`. */
export function topExpenseCategories(
    transactions: readonly FlowTransaction[],
    currency: string,
    limit = DASHBOARD_TOP_CATEGORIES
): CategorySpend[] {
    const totals = new Map<string | null, number>();
    let total = 0;
    for (const tx of transactions) {
        if (tx.type !== 'depense' || tx.currency !== currency || tx.amount == null || !Number.isFinite(tx.amount)) continue;
        const key = tx.categoryPublicId ?? null;
        const amount = Math.abs(tx.amount);
        totals.set(key, (totals.get(key) ?? 0) + amount);
        total += amount;
    }
    if (!total) return [];
    return topCategoryTotals(
        [...totals.entries()].map(([categoryPublicId, amount]) => ({ categoryPublicId, amount })),
        limit
    );
}

/**
 * Totaux par catégorie déjà calculés (ex. `expenseByCategory` de l’API), triés ; au-delà de `limit`,
 * regroupés sous `categoryPublicId: 'other'`. La part est calculée sur la somme des lignes.
 */
export function topCategoryTotals(
    rows: readonly { categoryPublicId: string | null; amount: number }[],
    limit = DASHBOARD_TOP_CATEGORIES
): CategorySpend[] {
    const positive = rows.filter((row) => row.amount > 0);
    const total = positive.reduce((sum, row) => sum + row.amount, 0);
    if (!total) return [];
    const sorted = [...positive].sort((a, b) => b.amount - a.amount);
    const head = sorted.slice(0, limit);
    const rest = sorted.slice(limit).reduce((sum, item) => sum + item.amount, 0);
    const out = rest > 0 ? [...head, { categoryPublicId: 'other', amount: rest }] : head;
    return out.map((row) => ({ ...row, share: row.amount / total }));
}

type UpcomingTemplate = {
    publicId: string;
    name: string;
    plannedAmount: number;
    currency: string;
    nextDueDate: string | null;
    isActive: boolean;
};

export type UpcomingDue = {
    kind: 'expense' | 'income';
    publicId: string;
    name: string;
    date: string;
    /** Signé : négatif = charge. */
    amount: number;
    currency: string;
};

/** Prochaines échéances actives entre `from` et `to` (inclus), triées par date. */
export function upcomingDues(
    expenses: readonly UpcomingTemplate[],
    incomes: readonly UpcomingTemplate[],
    range: DateRange,
    limit = DASHBOARD_UPCOMING_LIMIT
): UpcomingDue[] {
    const pick = (items: readonly UpcomingTemplate[], kind: UpcomingDue['kind']): UpcomingDue[] =>
        items
            .filter((item) => item.isActive && item.nextDueDate && item.nextDueDate >= range.from && item.nextDueDate <= range.to)
            .map((item) => ({
                kind,
                publicId: item.publicId,
                name: item.name,
                date: item.nextDueDate as string,
                amount: kind === 'expense' ? -Math.abs(item.plannedAmount) : Math.abs(item.plannedAmount),
                currency: item.currency
            }));
    return [...pick(expenses, 'expense'), ...pick(incomes, 'income')]
        .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
        .slice(0, limit);
}

/* ── affichage éditorial (D.A. Swiss) ───────────────────────────────────── */

export type HeroAmountParts = {
    /** Code ou symbole de devise détaché du nombre (`null` si absent, ex. montant masqué). */
    currency: string | null;
    /** Partie entière formatée (séparateurs de milliers conservés). */
    main: string;
    /** Séparateur + décimales (« ,55 » / « .55 »), `null` si le montant n’en a pas. */
    decimals: string | null;
};

/**
 * Découpe un montant déjà formaté (`Intl`) pour le chiffre héros : la partie entière en grand,
 * les décimales et la devise en petit gris. Aucun reformatage : on ne fait que séparer la chaîne.
 */
export function splitHeroAmount(text: string): HeroAmountParts {
    let rest = text.trim();
    let currency: string | null = null;
    const lead = /^(\p{Sc}|[A-Z]{3})\s*/u.exec(rest);
    if (lead) {
        currency = lead[1];
        rest = rest.slice(lead[0].length);
    } else {
        const trail = /\s*(\p{Sc}|[A-Z]{3})$/u.exec(rest);
        if (trail) {
            currency = trail[1];
            rest = rest.slice(0, rest.length - trail[0].length);
        }
    }
    const decimals = /^(.*\d)([.,]\d{1,2})$/.exec(rest);
    if (decimals) return { currency, main: decimals[1], decimals: decimals[2] };
    return { currency, main: rest, decimals: null };
}

/** Date courte à la suisse : `yyyy-MM-dd` → « 23.10 ». */
export function formatShortDayMonth(ymdValue: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymdValue.trim());
    if (!match) return ymdValue;
    return `${match[3]}.${match[2]}`;
}

export const BUDGET_GAUGE_SEGMENTS = 20;

type BudgetLike = {
    isActive: boolean;
    isCurrent: boolean;
    currency: string;
    spentAmount: number;
    limitAmount: number;
    availableAmount?: number;
    periode?: string;
    categoryPublicId?: string | null;
};

export type MonthBudgetSelection<T> = {
    /** Les budgets à additionner : le budget global seul, ou les budgets mensuels d’une même devise. */
    budgets: T[];
    currency: string;
    /** `true` quand il n’y a pas de budget global : le total est une somme de budgets par catégorie. */
    aggregate: boolean;
};

/**
 * Ce que montre « Budget du mois », au tableau de bord comme sur la page Budgets.
 * Le budget global (sans catégorie, mensuel de préférence) compte déjà toutes les dépenses : il est
 * pris seul, sans y ajouter les budgets par catégorie (double comptage). Sans budget global, seuls
 * les budgets mensuels sont additionnés, dans une seule devise (celle de l’utilisateur si elle est
 * présente, sinon la plus représentée par plafond) : un annuel ou un hebdomadaire ne se compare pas
 * à un mois. Un budget dont la catégorie parente a aussi son budget dans cette somme est écarté : le parent
 * compte déjà les dépenses de ses sous-catégories.
 */
export function selectMonthBudgets<T extends BudgetLike>(
    budgets: readonly T[],
    preferredCurrency?: string | null,
    parentOf: (categoryPublicId: string) => string | null | undefined = () => null
): MonthBudgetSelection<T> | null {
    const current = budgets.filter((budget) => budget.isActive && budget.isCurrent);
    const globals = current.filter((budget) => !budget.categoryPublicId);
    const global = globals.find((budget) => budget.periode === 'mensuel') ?? globals[0];
    if (global) return { budgets: [global], currency: global.currency, aggregate: false };

    const monthly = current.filter((budget) => budget.periode === 'mensuel');
    if (!monthly.length) return null;
    const limits = new Map<string, number>();
    for (const budget of monthly) limits.set(budget.currency, (limits.get(budget.currency) ?? 0) + Math.max(0, budget.limitAmount));
    const currency =
        preferredCurrency && limits.has(preferredCurrency)
            ? preferredCurrency
            : [...limits.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    const scoped = monthly.filter((budget) => budget.currency === currency);
    const budgeted = new Set(scoped.map((budget) => budget.categoryPublicId));
    const outermost = scoped.filter((budget) => {
        const parent = budget.categoryPublicId ? parentOf(budget.categoryPublicId) : null;
        return !parent || !budgeted.has(parent);
    });
    return { budgets: outermost, currency, aggregate: true };
}

export type BudgetsSummary = {
    currency: string;
    spent: number;
    limit: number;
    remaining: number;
    /** Pourcentage arrondi, non plafonné (> 100 = dépassement). */
    percent: number;
    /** Nombre de carrés pleins de la jauge segmentée (0 à `BUDGET_GAUGE_SEGMENTS`). */
    segments: number;
};

/**
 * « Budget du mois » du tableau de bord, sur la sélection de {@link selectMonthBudgets}. Le plafond comprend le report
 * de la période précédente, comme sur la page Budgets.
 * `null` s’il n’y a ni budget global ni budget mensuel en cours.
 */
export function summarizeBudgets(
    budgets: readonly BudgetLike[],
    preferredCurrency?: string | null,
    parentOf?: (categoryPublicId: string) => string | null | undefined
): BudgetsSummary | null {
    const selection = selectMonthBudgets(budgets, preferredCurrency, parentOf);
    if (!selection) return null;
    const { currency } = selection;
    const spent = selection.budgets.reduce((sum, budget) => sum + Math.max(0, budget.spentAmount), 0);
    const limit = selection.budgets.reduce((sum, budget) => sum + budgetAvailable(budget), 0);
    const percent = limit > 0 ? Math.round((spent / limit) * 100) : 0;
    const segments = Math.min(BUDGET_GAUGE_SEGMENTS, Math.max(0, Math.round((percent / 100) * BUDGET_GAUGE_SEGMENTS)));
    return { currency, spent, limit, remaining: limit - spent, percent, segments };
}
