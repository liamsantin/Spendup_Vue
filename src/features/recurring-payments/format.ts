import { formatAccountBalance, withAmountSign } from '@/features/accounts/format';
import type { Currency } from '@/features/accounts/types';
import { sanitizeTagPublicIds } from '@/features/tags/format';
import {
    RECURRING_EXPENSE_OPEN_DUE_STATUSES,
    RECURRING_INCOME_OPEN_DUE_STATUSES,
    type RecurringDue,
    type RecurringExpense,
    type RecurringIncome,
    type RecurringKind
} from '@/features/recurring-payments/types';
import { recurringCurrentAmount } from '@/features/recurring-payments/price-changes';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export function emptyToNull(value: string | null | undefined): string | null {
    if (value == null) return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
}

/** Aujourd’hui dans le fuseau local (`YYYY-MM-DD`). */
export function todayLocalYmd(now = new Date()): string {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function isValidYmd(value: string | null | undefined): boolean {
    if (value == null) return false;
    const trimmed = value.trim();
    if (!YMD_RE.test(trimmed)) return false;
    const [y, m, d] = trimmed.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export function isDateInFutureLocal(ymd: string, now = new Date()): boolean {
    if (!isValidYmd(ymd)) return false;
    return ymd.trim() > todayLocalYmd(now);
}

export function formatCalendarDate(value: string | null | undefined, locale?: string): string {
    if (!value) return '';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (!match) return value;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
    return new Intl.DateTimeFormat(resolveFormatLocale(locale), { dateStyle: 'medium' }).format(date);
}

export function formatPlannedAmount(amount: number, currency: string, locale?: string): string {
    return formatAccountBalance(amount, currency as Currency, locale);
}

export function isExpenseTemplate(item: RecurringExpense | RecurringIncome): item is RecurringExpense {
    return 'expenseType' in item;
}

export function normalizeRecurringExpense(item: RecurringExpense): RecurringExpense {
    return {
        ...item,
        tagPublicIds: sanitizeTagPublicIds(item.tagPublicIds)
    };
}

export function displayDueStatus(
    due: Pick<RecurringDue, 'status' | 'scheduledAt' | 'transactionPublicId'>,
    kind: RecurringKind,
    now = new Date()
): string {
    const status = due.status?.trim() || '';
    const closed =
        kind === 'expense'
            ? status === 'payee' || status === 'canceled'
            : status === 'encaisse' || status === 'annule' || status === 'partiel';
    if (closed && due.transactionPublicId) return status;
    if (closed && !due.transactionPublicId && (status === 'payee' || status === 'encaisse' || status === 'partiel')) {
        if (isValidYmd(due.scheduledAt) && due.scheduledAt.trim() < todayLocalYmd(now)) {
            return kind === 'expense' ? 'enRetard' : 'retard';
        }
        return kind === 'expense' ? 'prevue' : 'prevu';
    }
    if (closed) return status;
    if (isValidYmd(due.scheduledAt) && due.scheduledAt.trim() < todayLocalYmd(now)) {
        return kind === 'expense' ? 'enRetard' : 'retard';
    }
    return status;
}

export function isDueOpen(
    due: Pick<RecurringDue, 'status' | 'scheduledAt' | 'transactionPublicId'>,
    kind: RecurringKind,
    now = new Date()
): boolean {
    if (due.transactionPublicId) return false;
    const status = displayDueStatus(due, kind, now);
    if (kind === 'expense') {
        return (RECURRING_EXPENSE_OPEN_DUE_STATUSES as readonly string[]).includes(status);
    }
    return (RECURRING_INCOME_OPEN_DUE_STATUSES as readonly string[]).includes(status);
}

/**
 * Due éligible au `POST …/link` : ouverte et déjà échue (aujourd’hui ou avant).
 * Les échéances futures restent à confirmer / lier plus tard.
 */
export function isDueLinkable(
    due: Pick<RecurringDue, 'status' | 'scheduledAt' | 'transactionPublicId'>,
    kind: RecurringKind,
    now = new Date()
): boolean {
    if (!isDueOpen(due, kind, now)) return false;
    if (!isValidYmd(due.scheduledAt)) return false;
    return due.scheduledAt.trim() <= todayLocalYmd(now);
}

export function isDueSettled(due: Pick<RecurringDue, 'status' | 'transactionPublicId'>, kind: RecurringKind): boolean {
    if (!due.transactionPublicId) return false;
    return kind === 'expense' ? due.status === 'payee' : due.status === 'encaisse' || due.status === 'partiel';
}

/** Delete TX née d’une due : l’échéance redevient prévue (contrat V1). */
export function dueAfterLinkedTransactionRemoved(due: RecurringDue, kind: RecurringKind): RecurringDue {
    return {
        ...due,
        transactionPublicId: null,
        actualAmount: null,
        status: kind === 'expense' ? 'prevue' : 'prevu'
    };
}

export function sortTemplates<T extends { nextDueDate: string | null; name: string }>(items: readonly T[]): T[] {
    return [...items].sort((a, b) => {
        const aDue = a.nextDueDate ?? '9999-12-31';
        const bDue = b.nextDueDate ?? '9999-12-31';
        if (aDue !== bDue) return aDue.localeCompare(bDue);
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
}

export function sortDues(items: readonly RecurringDue[]): RecurringDue[] {
    return [...items].sort((a, b) => {
        if (a.scheduledAt !== b.scheduledAt) return a.scheduledAt.localeCompare(b.scheduledAt);
        return a.publicId.localeCompare(b.publicId);
    });
}

/** Dues liées à une TX (récent d’abord) vs échéances encore ouvertes. */
export function groupDuesForDetail(items: readonly RecurringDue[]): { existing: RecurringDue[]; upcoming: RecurringDue[] } {
    const existing = items
        .filter((due) => !!due.transactionPublicId)
        .sort((a, b) => {
            if (a.scheduledAt !== b.scheduledAt) return b.scheduledAt.localeCompare(a.scheduledAt);
            return b.publicId.localeCompare(a.publicId);
        });
    const upcoming = sortDues(items.filter((due) => !due.transactionPublicId));
    return { existing, upcoming };
}

export const RECURRING_SEARCH_MAX = 100;

function foldSearch(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

/** Vrai si l’un des textes contient la recherche (casse et accents ignorés). */
export function matchesRecurringSearch(needle: string | null | undefined, ...haystack: (string | null | undefined)[]): boolean {
    const folded = foldSearch(needle ?? '');
    if (!folded) return true;
    return haystack.some((value) => !!value && foldSearch(value).includes(folded));
}

export const TEMPLATE_SORTS = ['nextDueAsc', 'nextDueDesc', 'nameAsc', 'nameDesc', 'amountDesc', 'amountAsc'] as const;
export type TemplateSort = (typeof TEMPLATE_SORTS)[number];
export const TEMPLATE_SORT_DEFAULT: TemplateSort = 'nextDueAsc';

export function parseTemplateSort(value: string | null | undefined): TemplateSort {
    return value && (TEMPLATE_SORTS as readonly string[]).includes(value) ? (value as TemplateSort) : TEMPLATE_SORT_DEFAULT;
}

export function sortTemplatesBy<T extends { name: string } & Parameters<typeof recurringCurrentAmount>[0]>(
    items: readonly T[],
    sort: TemplateSort
): T[] {
    const byName = (a: T, b: T) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    const byDue = (a: T, b: T) => (a.nextDueDate ?? '9999-12-31').localeCompare(b.nextDueDate ?? '9999-12-31');
    return [...items].sort((a, b) => {
        if (sort === 'nextDueDesc') return byDue(b, a) || byName(a, b);
        if (sort === 'nameAsc') return byName(a, b) || byDue(a, b);
        if (sort === 'nameDesc') return byName(b, a) || byDue(a, b);
        if (sort === 'amountDesc') return recurringCurrentAmount(b) - recurringCurrentAmount(a) || byName(a, b);
        if (sort === 'amountAsc') return recurringCurrentAmount(a) - recurringCurrentAmount(b) || byName(a, b);
        return byDue(a, b) || byName(a, b);
    });
}

export const UPCOMING_DUE_SORTS = ['dateAsc', 'dateDesc', 'nameAsc', 'nameDesc', 'amountDesc', 'amountAsc'] as const;
export type UpcomingDueSort = (typeof UPCOMING_DUE_SORTS)[number];
export const UPCOMING_DUE_SORT_DEFAULT: UpcomingDueSort = 'dateAsc';

export function isUpcomingDueSort(value: string): value is UpcomingDueSort {
    return (UPCOMING_DUE_SORTS as readonly string[]).includes(value);
}

export function parseUpcomingDueSort(value: string | null | undefined): UpcomingDueSort {
    return value && isUpcomingDueSort(value) ? value : UPCOMING_DUE_SORT_DEFAULT;
}

export type UpcomingDueRowSortable = {
    templateName: string;
    due: Pick<RecurringDue, 'scheduledAt' | 'plannedAmount' | 'publicId'>;
};

export function sortUpcomingDueRows<T extends UpcomingDueRowSortable>(items: readonly T[], sort: UpcomingDueSort): T[] {
    return [...items].sort((a, b) => {
        if (sort === 'dateDesc') {
            return (
                b.due.scheduledAt.localeCompare(a.due.scheduledAt) ||
                a.templateName.localeCompare(b.templateName, undefined, { sensitivity: 'base' })
            );
        }
        if (sort === 'nameAsc') {
            return (
                a.templateName.localeCompare(b.templateName, undefined, { sensitivity: 'base' }) ||
                a.due.scheduledAt.localeCompare(b.due.scheduledAt)
            );
        }
        if (sort === 'nameDesc') {
            return (
                b.templateName.localeCompare(a.templateName, undefined, { sensitivity: 'base' }) ||
                a.due.scheduledAt.localeCompare(b.due.scheduledAt)
            );
        }
        if (sort === 'amountDesc') return b.due.plannedAmount - a.due.plannedAmount || a.due.scheduledAt.localeCompare(b.due.scheduledAt);
        if (sort === 'amountAsc') return a.due.plannedAmount - b.due.plannedAmount || a.due.scheduledAt.localeCompare(b.due.scheduledAt);
        return (
            a.due.scheduledAt.localeCompare(b.due.scheduledAt) ||
            a.templateName.localeCompare(b.templateName, undefined, { sensitivity: 'base' })
        );
    });
}

export function addMonthsYmd(ymd: string, months: number): string {
    if (!isValidYmd(ymd)) return ymd;
    const [y, m, d] = ymd.split('-').map(Number);
    // Jour borné au dernier jour du mois cible (30 nov. + 3 mois → 28/29 févr., pas 2 mars).
    const lastDay = new Date(y, m + months, 0).getDate();
    const date = new Date(y, m - 1 + months, Math.min(d, lastDay));
    const yy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
}

/** Date courte « 25.11 » (jour et mois, selon la locale). */
export function formatShortDayMonth(value: string | null | undefined, locale?: string): string {
    if (!value) return '';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (!match) return value;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
    return new Intl.DateTimeFormat(resolveFormatLocale(locale), { day: '2-digit', month: '2-digit' }).format(date);
}

/** Jour du mois d’une date `YYYY-MM-DD` (1–31), `null` si la date est invalide. */
export function dayOfYmd(value: string | null | undefined): number | null {
    if (!isValidYmd(value)) return null;
    return Number(value!.trim().slice(8, 10));
}

/**
 * Facteur pour ramener un montant planifié à un équivalent mensuel selon la fréquence
 * (même vocabulaire pour les charges et les revenus). Fréquence inconnue : 1.
 */
export function recurringMonthlyFactor(frequency: string | null | undefined): number {
    switch ((frequency ?? '').trim()) {
        case 'quotidien':
            return 365 / 12;
        case 'hebdomadaire':
            return 52 / 12;
        case 'trimestriel':
            return 1 / 3;
        case 'semestriel':
            return 1 / 6;
        case 'annuel':
            return 1 / 12;
        default:
            return 1;
    }
}

/** Nature affichée d’une récurrence : revenu, abonnement ou charge fixe. */
export type RecurringNature = 'incomes' | 'subscriptions' | 'fixed';

export function recurringNature(item: RecurringExpense | RecurringIncome): RecurringNature {
    if (!isExpenseTemplate(item)) return 'incomes';
    return item.expenseType === 'abonnement' ? 'subscriptions' : 'fixed';
}

/** Montant signé : « +CHF 6’850.00 » pour un revenu (bleu), « −CHF 1’650.00 » pour une charge (noir). */
export function formatSignedPlannedAmount(amount: number, kind: RecurringKind, currency: string, locale?: string): string {
    const formatted = formatPlannedAmount(Math.abs(amount), currency, locale);
    return withAmountSign(kind === 'income' ? '+' : '−', formatted);
}
