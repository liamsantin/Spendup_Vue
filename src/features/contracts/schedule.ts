/**
 * Échéances d'un contrat — copie exacte de `ContractSchedule` (API). Sert au mode démo et à l'aperçu du formulaire ;
 * l'écran affiche sinon les dates calculées par l'API.
 */
import { CONTRACT_DEFAULT_RENEWAL_MONTHS, type ContractNoticeTerm, type ContractNoticeUnit, type ContractStatus } from './types';

export type ScheduleInput = {
    startDate: string;
    endDate: string | null;
    renewalAuto: boolean;
    renewalMonths: number | null;
    noticeValue: number | null;
    noticeUnit: ContractNoticeUnit;
    noticeTerm: ContractNoticeTerm | null;
    /** Statut stocké : `active` ou `suspendu`. */
    status: ContractStatus;
    cancellationEffectiveOn: string | null;
};

export type ContractTiming = {
    status: ContractStatus;
    termEnd: string | null;
    nextPossibleEnd: string | null;
    cancellationDeadline: string | null;
};

const MAX_STEPS = 2400;

type Ymd = { y: number; m: number; d: number };

function parse(value: string): Ymd {
    const [y, m, d] = value.split('-').map(Number);
    return { y, m, d };
}

function format({ y, m, d }: Ymd): string {
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function daysIn(y: number, m: number): number {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Comme `DateOnly.AddMonths` : le jour est ramené au dernier jour du mois si besoin. */
export function addMonths(value: string, months: number): string {
    const { y, m, d } = parse(value);
    const index = y * 12 + (m - 1) + months;
    const ny = Math.floor(index / 12);
    const nm = (index % 12) + 1;
    return format({ y: ny, m: nm, d: Math.min(d, daysIn(ny, nm)) });
}

export function addDays(value: string, days: number): string {
    const { y, m, d } = parse(value);
    const date = new Date(Date.UTC(y, m - 1, d + days));
    return format({ y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() });
}

/** Jours de `from` à `to` (positif si `to` est après). */
export function daysBetween(from: string, to: string): number {
    const a = parse(from);
    const b = parse(to);
    return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000);
}

function isMonthEnd(value: string): boolean {
    const { y, m, d } = parse(value);
    return d === daysIn(y, m);
}

function lastDayOfMonth(value: string): string {
    const { y, m } = parse(value);
    return format({ y, m, d: daysIn(y, m) });
}

export function termOf(input: Pick<ScheduleInput, 'noticeTerm' | 'endDate' | 'renewalAuto'>): ContractNoticeTerm {
    return input.noticeTerm ?? (input.endDate !== null || input.renewalAuto ? 'term' : 'anyDay');
}

export function subtractNotice(end: string, notice: number, unit: ContractNoticeUnit): string {
    if (unit === 'days') return addDays(end, -notice);
    const shifted = addMonths(end, -notice);
    return isMonthEnd(end) ? lastDayOfMonth(shifted) : shifted;
}

export function effectiveStatus(input: ScheduleInput, today: string): ContractStatus {
    const stored = input.status;
    if (stored === 'resilie' || stored === 'expire') return stored;
    if (input.cancellationEffectiveOn !== null && input.cancellationEffectiveOn < today) return 'resilie';
    if (stored === 'suspendu') return stored;
    return !input.renewalAuto && input.endDate !== null && input.endDate < today ? 'expire' : 'active';
}

function periodEnd(input: ScheduleInput, k: number): string {
    const months = input.renewalMonths && input.renewalMonths > 0 ? input.renewalMonths : CONTRACT_DEFAULT_RENEWAL_MONTHS;
    if (input.endDate !== null) {
        const shifted = addMonths(input.endDate, months * k);
        return isMonthEnd(input.endDate) ? lastDayOfMonth(shifted) : shifted;
    }
    // Veille du jour anniversaire ; un début le 29, 30 ou 31 ramené au dernier jour d'un mois plus court est déjà cette veille.
    const anniversary = addMonths(input.startDate, months * (k + 1));
    return parse(anniversary).d < parse(input.startDate).d ? anniversary : addDays(anniversary, -1);
}

function indexOf(input: ScheduleInput, end: string): number {
    for (let k = 0; k < MAX_STEPS; k += 1) if (periodEnd(input, k) >= end) return k;
    return MAX_STEPS;
}

function currentTermEnd(input: ScheduleInput, today: string): string | null {
    if (!input.renewalAuto) return input.endDate;
    for (let k = 0; k < MAX_STEPS; k += 1) {
        const end = periodEnd(input, k);
        if (end >= today) return end;
    }
    return null;
}

function boundary(date: string, quarter: boolean): string {
    const { y, m } = parse(date);
    const month = quarter ? Math.floor((m - 1) / 3) * 3 + 3 : m;
    return format({ y, m: month, d: daysIn(y, month) });
}

export function computeTiming(input: ScheduleInput, today: string): ContractTiming {
    const status = effectiveStatus(input, today);
    const termEnd = currentTermEnd(input, today);
    if (status !== 'active') {
        return { status, termEnd: status === 'suspendu' ? termEnd : null, nextPossibleEnd: null, cancellationDeadline: null };
    }
    if (input.cancellationEffectiveOn !== null) {
        return { status, termEnd, nextPossibleEnd: input.cancellationEffectiveOn, cancellationDeadline: null };
    }

    const notice = input.noticeValue && input.noticeValue > 0 ? input.noticeValue : 0;
    const noticeKnown = input.noticeValue !== null;
    const fixedEnd = input.renewalAuto ? null : input.endDate;
    const term = termOf(input);

    if (term === 'term') {
        if (termEnd === null) return { status, termEnd: null, nextPossibleEnd: null, cancellationDeadline: null };
        if (!input.renewalAuto) {
            const deadline = noticeKnown ? subtractNotice(termEnd, notice, input.noticeUnit) : null;
            return {
                status,
                termEnd,
                nextPossibleEnd: termEnd,
                cancellationDeadline: deadline !== null && deadline >= today ? deadline : null
            };
        }
        if (!noticeKnown) return { status, termEnd, nextPossibleEnd: termEnd, cancellationDeadline: null };
        let candidate = termEnd;
        const base = indexOf(input, termEnd);
        for (let k = 1; subtractNotice(candidate, notice, input.noticeUnit) < today && k < MAX_STEPS; k += 1) {
            candidate = periodEnd(input, base + k);
        }
        return { status, termEnd, nextPossibleEnd: candidate, cancellationDeadline: subtractNotice(candidate, notice, input.noticeUnit) };
    }

    // Contrat pas encore commencé : le préavis court au plus tôt depuis son début, jamais une fin avant lui.
    const from = input.startDate > today ? input.startDate : today;

    if (term === 'endOfMonth' || term === 'endOfQuarter') {
        const quarter = term === 'endOfQuarter';
        let edge = boundary(from, quarter);
        for (let k = 0; subtractNotice(edge, notice, input.noticeUnit) < from && k < MAX_STEPS; k += 1) {
            edge = boundary(addDays(edge, 1), quarter);
        }
        if (fixedEnd !== null && edge >= fixedEnd) return { status, termEnd, nextPossibleEnd: fixedEnd, cancellationDeadline: null };
        return {
            status,
            termEnd,
            nextPossibleEnd: edge,
            cancellationDeadline: noticeKnown ? subtractNotice(edge, notice, input.noticeUnit) : null
        };
    }

    let earliest = input.noticeUnit === 'days' ? addDays(from, notice) : addMonths(from, notice);
    if (fixedEnd !== null && earliest >= fixedEnd) earliest = fixedEnd;
    return { status, termEnd, nextPossibleEnd: earliest, cancellationDeadline: null };
}

export type ContractMarkerKind = 'end' | 'renewal' | 'deadline';
export type ContractMarker = { kind: ContractMarkerKind; date: string };

/**
 * Repères du calendrier entre `from` et `to`, comme `ContractSchedule.Markers` (API) : fin, échéances reconduites,
 * derniers jours pour résilier d'un contrat résiliable à l'échéance. Sert au calendrier du mode démo.
 */
export function markers(input: ScheduleInput, from: string, to: string): ContractMarker[] {
    const result: ContractMarker[] = [];
    const add = (kind: ContractMarkerKind, date: string) => {
        if (date >= from && date <= to) result.push({ kind, date });
    };
    if (input.status !== 'active') return result;
    if (input.cancellationEffectiveOn) {
        add('end', input.cancellationEffectiveOn);
        return result;
    }
    const deadlines = termOf(input) === 'term' && input.noticeValue != null;
    const notice = input.noticeValue != null && input.noticeValue > 0 ? input.noticeValue : 0;
    if (!input.renewalAuto) {
        if (input.endDate) {
            add('end', input.endDate);
            if (deadlines) add('deadline', subtractNotice(input.endDate, notice, input.noticeUnit));
        }
        return result;
    }
    for (let k = 0; k < MAX_STEPS; k += 1) {
        const end = periodEnd(input, k);
        const deadline = deadlines ? subtractNotice(end, notice, input.noticeUnit) : end;
        if (deadline > to && end > to) break;
        add('renewal', end);
        if (deadlines) add('deadline', deadline);
    }
    return result.sort((a, b) => a.date.localeCompare(b.date));
}
