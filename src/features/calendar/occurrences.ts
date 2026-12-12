import { formatAccountBalance, withAmountSign } from '@/features/accounts/format';
import type { Currency } from '@/features/accounts/types';
import { occurrenceDays } from '@/features/calendar/dates';
import { LAMAL_COMPARISON_PATH } from '@/features/insurance/lamal';
import type { CalendarEvent, CalendarOccurrence, CalendarTone } from '@/features/calendar/types';
import { resolveFormatLocale, userTimeZone } from '@/features/user-settings/display-preferences';

const SOURCE_TONES: Record<string, CalendarTone> = {
    recurringIncome: 'income',
    recurringExpense: 'expense',
    savingsGoal: 'goal',
    sharedDebt: 'due',
    personalLoan: 'due',
    liability: 'due',
    taxInstallment: 'due',
    realEstate: 'due',
    budget: 'goal',
    contract: 'due',
    lamal: 'due'
};

export function occurrenceTone(occurrence: CalendarOccurrence): CalendarTone {
    if (!occurrence.sourceKey) return 'event';
    return SOURCE_TONES[occurrence.sourceKey] ?? ((occurrence.amount ?? 0) > 0 ? 'income' : 'due');
}

export function isCanceled(occurrence: CalendarOccurrence): boolean {
    return occurrence.status === 'annule';
}

export type PaymentStatus = 'paid' | 'upcoming' | 'overdue';

/** Statut de règlement d'une échéance financière (sources récurrentes) ; null pour les autres occurrences. */
export function paymentStatus(occurrence: CalendarOccurrence): PaymentStatus | null {
    const status = occurrence.status;
    return occurrence.sourceKey && (status === 'paid' || status === 'upcoming' || status === 'overdue') ? status : null;
}

const SOURCE_ROUTES: Record<string, (entityPublicId: string) => string> = {
    recurringExpense: (id) => `/app/finances/recurrences/charges/${id}`,
    recurringIncome: (id) => `/app/finances/recurrences/revenus/${id}`,
    savingsGoal: (id) => `/app/planning/objectifs/${id}`,
    sharedDebt: (id) => `/app/patrimoine/dettes/amis/${id}`,
    personalLoan: (id) => `/app/patrimoine/dettes/prets/${id}`,
    liability: (id) => `/app/patrimoine/dettes/${id}`,
    contract: (id) => `/app/gestion/contrats/${id}`,
    taxInstallment: (id) => `/app/planning/impots/${id}`,
    realEstate: (id) => `/app/patrimoine/immobilier/${id}`,
    budget: (id) => `/app/planning/budgets/${id}`,
    lamal: () => LAMAL_COMPARISON_PATH,
    transactions: () => '/app/finances/transactions'
};

/** Page du module d'origine d'une occurrence virtuelle ; null si la source n'a pas de page connue. */
export function sourceRoute(occurrence: CalendarOccurrence): string | null {
    if (!occurrence.sourceKey || !occurrence.entityPublicId) return null;
    return SOURCE_ROUTES[occurrence.sourceKey]?.(encodeURIComponent(occurrence.entityPublicId)) ?? null;
}

/** Sources dont une occurrence accepte un événement ancré (note, rappel, invités). */
const ANCHORABLE_SOURCES = ['recurringExpense', 'recurringIncome'];

export function canAnchor(occurrence: CalendarOccurrence): boolean {
    return (
        !!occurrence.sourceKey &&
        !!occurrence.entityPublicId &&
        !!occurrence.startDate &&
        !occurrence.sharedBy &&
        ANCHORABLE_SOURCES.includes(occurrence.sourceKey)
    );
}

/** Échéance récurrente non réglée, que l'on peut marquer comme payée depuis le calendrier. */
export function canPay(occurrence: CalendarOccurrence): boolean {
    const status = paymentStatus(occurrence);
    return (
        (occurrence.sourceKey === 'recurringExpense' || occurrence.sourceKey === 'recurringIncome') &&
        !!occurrence.entityPublicId &&
        !!occurrence.startDate &&
        !occurrence.sharedBy &&
        (status === 'upcoming' || status === 'overdue')
    );
}

/** Occurrence éditable construite depuis l'événement ancré renvoyé par l'API. */
export function occurrenceFromEvent(event: CalendarEvent): CalendarOccurrence {
    return {
        id: `${event.publicId}:${event.startDate ?? ''}`,
        sourceKey: null,
        eventPublicId: event.publicId,
        entityPublicId: null,
        title: event.title,
        isFullDay: event.isFullDay,
        startUtc: event.startUtc,
        endUtc: event.endUtc,
        startDate: event.startDate,
        endDate: event.endDate,
        amount: null,
        currency: null,
        status: event.status,
        color: null,
        isRecurring: false,
        isModified: false
    };
}

/** Seuls les événements saisis s'ouvrent dans le calendrier ; une occurrence de source se gère dans son module. */
export function isEditableOccurrence(occurrence: CalendarOccurrence): boolean {
    return !!occurrence.eventPublicId && !occurrence.sourceKey && !occurrence.sharedBy;
}

/** Variables CSS de ton : la couleur du calendrier pour un événement saisi. */
export function occurrenceToneStyle(occurrence: CalendarOccurrence): Record<string, string> | undefined {
    return occurrence.color && !occurrence.sourceKey ? { '--event-color': occurrence.color } : undefined;
}

/** Journées entières d'abord, puis par heure de début, puis par titre. */
function compareOccurrences(a: CalendarOccurrence, b: CalendarOccurrence): number {
    const allDay = Number(!a.isFullDay) - Number(!b.isFullDay);
    if (allDay !== 0) return allDay;
    const start = (a.startUtc ? Date.parse(a.startUtc) : 0) - (b.startUtc ? Date.parse(b.startUtc) : 0);
    return start || a.title.localeCompare(b.title);
}

/** Occurrences rangées par jour local ; une occurrence sur plusieurs jours figure dans chacun. */
export function groupByDay(items: readonly CalendarOccurrence[]): Map<string, CalendarOccurrence[]> {
    const map = new Map<string, CalendarOccurrence[]>();
    for (const occurrence of items) {
        for (const day of occurrenceDays(occurrence)) {
            const list = map.get(day) ?? [];
            list.push(occurrence);
            map.set(day, list);
        }
    }
    for (const list of map.values()) list.sort(compareOccurrences);
    return map;
}

export type MonthSummary = {
    /** Devise la plus fréquente parmi les montants du mois ; null sans montant. */
    currency: string | null;
    inflows: number;
    outflows: number;
    balance: number;
    /** Devises présentes mais non comptées dans le bilan. */
    otherCurrencies: string[];
};

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

/**
 * Bilan des montants dont le premier jour tombe dans le mois `yyyy-MM`, dans la devise dominante.
 * Une occurrence annulée ne compte pas.
 */
export function monthSummary(items: readonly CalendarOccurrence[], monthPrefix: string): MonthSummary {
    const counted = items.filter(
        (o) => o.amount != null && o.currency && !isCanceled(o) && (occurrenceDays(o)[0] ?? '').startsWith(monthPrefix)
    );
    const frequency = new Map<string, number>();
    for (const o of counted) frequency.set(o.currency!, (frequency.get(o.currency!) ?? 0) + 1);
    const currency = [...frequency.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;

    let inflows = 0;
    let outflows = 0;
    for (const o of counted) {
        if (o.currency !== currency) continue;
        if (o.amount! > 0) inflows += o.amount!;
        else outflows += o.amount!;
    }
    return {
        currency,
        inflows: round2(inflows),
        outflows: round2(outflows),
        balance: round2(inflows + outflows),
        otherCurrencies: [...frequency.keys()].filter((c) => c !== currency).sort()
    };
}

/**
 * Total net d'un jour dans la devise dominante (annulées exclues) ; null sans montant
 * (journée vide, mode discret, source en marqueur seul).
 */
export function dayTotal(items: readonly CalendarOccurrence[]): { amount: number; currency: string } | null {
    const summary = monthSummary(items, '');
    if (!summary.currency) return null;
    return { amount: summary.balance, currency: summary.currency };
}

/** Prochaines sorties issues des sources, de `fromYmd` inclus à `beforeYmd` exclu. */
export function upcomingOutflows(
    items: readonly CalendarOccurrence[],
    fromYmd: string,
    beforeYmd: string,
    limit = 3
): CalendarOccurrence[] {
    return items
        .filter((o) => {
            const day = occurrenceDays(o)[0] ?? '';
            return o.sourceKey && (o.amount ?? 0) < 0 && !isCanceled(o) && day >= fromYmd && day < beforeYmd;
        })
        .sort((a, b) => (occurrenceDays(a)[0] ?? '').localeCompare(occurrenceDays(b)[0] ?? '') || compareOccurrences(a, b))
        .slice(0, limit);
}

/** Montant suisse avec devise ; `signed` préfixe `+` ou `−`. */
export function formatOccurrenceAmount(amount: number, currency: string, signed = true): string {
    const formatted = formatAccountBalance(Math.abs(amount), currency as Currency);
    if (!signed) return formatted;
    return withAmountSign(amount < 0 ? '−' : '+', formatted);
}

/** Heure de début dans le fuseau de l'utilisateur (`HH:mm` selon la langue) ; null pour une journée entière. */
export function occurrenceTime(occurrence: CalendarOccurrence, locale: string): string | null {
    if (occurrence.isFullDay || !occurrence.startUtc) return null;
    return new Intl.DateTimeFormat(resolveFormatLocale(locale), { hour: '2-digit', minute: '2-digit', timeZone: userTimeZone() }).format(
        new Date(occurrence.startUtc)
    );
}

/** Heures de début et de fin dans le fuseau de l'utilisateur (« 09:00 – 10:30 ») ; null pour une journée entière. */
export function occurrenceTimeRange(occurrence: CalendarOccurrence, locale: string): string | null {
    const start = occurrenceTime(occurrence, locale);
    if (!start || !occurrence.endUtc || occurrence.endUtc === occurrence.startUtc) return start;
    const end = new Intl.DateTimeFormat(resolveFormatLocale(locale), {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: userTimeZone()
    }).format(new Date(occurrence.endUtc));
    return `${start} – ${end}`;
}
