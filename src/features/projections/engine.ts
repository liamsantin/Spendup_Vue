/**
 * Moteur des projections — copie exacte de `ProjectionEngine` (API). Sert à l'aperçu en direct (formulaire d'une ligne,
 * courbe avant enregistrement) et, plus tard, au mode démo. La parité est tenue par `__tests__/engine.test.ts`, qui rejoue
 * `__tests__/fixtures/engine-cases.golden.json` (fichier écrit par l'API).
 *
 * Dates `YYYY-MM-DD`. Les cadences en mois restent calées sur le jour de la première date ; un 31 tombe le dernier jour
 * des mois courts, un 29 février le 28 les années non bissextiles. Les occurrences antérieures au départ sont ignorées.
 * Les montants sont tenus en centimes entiers (arrondi au centime par occurrence, 0.5 loin de zéro, comme l'API).
 */
import type { ProjectionMonth, ProjectionOccurrence, ProjectionRecurrence, ProjectionResult } from './types';

export interface ProjectionEngineLine {
    id: string | null;
    label: string;
    /** Montant strictement positif. */
    amount: number;
    isInflow: boolean;
    firstDate: string;
    recurrence: ProjectionRecurrence;
    intervalMonths?: number | null;
    endDate?: string | null;
    isEnabled?: boolean;
}

export interface ProjectionEngineInput {
    startDate: string;
    horizonMonths: number;
    startBalance: number;
    lines: ProjectionEngineLine[];
}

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

/** Comme `DateOnly.AddMonths` : jour ramené au dernier jour du mois si besoin. */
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

function dayNumber(value: string): number {
    const { y, m, d } = parse(value);
    return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Dernier jour inclus de la projection : départ + horizon − 1 jour. */
export function projectionEndDate(startDate: string, horizonMonths: number): string {
    return addDays(addMonths(startDate, horizonMonths), -1);
}

/** Montant en centimes entiers, arrondi au plus proche (0.5 loin de zéro), sans erreur de virgule flottante. */
export function toCents(value: number): number {
    if (!Number.isFinite(value)) return 0;
    const text = Math.abs(value).toFixed(9);
    const [whole, fraction = ''] = text.split('.');
    const digits = fraction.padEnd(3, '0');
    let cents = Number(whole) * 100 + Number(digits.slice(0, 2));
    if (Number(digits[2]) >= 5) cents += 1;
    return value < 0 ? -cents : cents;
}

const fromCents = (cents: number): number => (cents === 0 ? 0 : cents / 100);

function stepMonths(line: ProjectionEngineLine): number {
    switch (line.recurrence) {
        case 'mensuel':
            return 1;
        case 'trimestriel':
            return 3;
        case 'semestriel':
            return 6;
        case 'annuel':
            return 12;
        case 'moisPersonnalise':
            return Math.max(1, line.intervalMonths ?? 1);
        default:
            return 1;
    }
}

/** Dates d'une ligne entre `max(première date, départ)` et `min(fin de ligne, fin de projection)`. */
export function lineDates(line: ProjectionEngineLine, start: string, end: string): string[] {
    const last = line.endDate && line.endDate < end ? line.endDate : end;
    const result: string[] = [];
    if (last < start || line.firstDate > last) return result;

    if (line.recurrence === 'aucun') {
        if (line.firstDate >= start) result.push(line.firstDate);
        return result;
    }

    if (line.recurrence === 'hebdomadaire') {
        let cursor = line.firstDate;
        if (cursor < start) {
            const gap = dayNumber(start) - dayNumber(cursor);
            cursor = addDays(cursor, Math.floor((gap + 6) / 7) * 7);
        }
        for (; cursor <= last; cursor = addDays(cursor, 7)) result.push(cursor);
        return result;
    }

    const step = stepMonths(line);
    const s = parse(start);
    const f = parse(line.firstDate);
    // Saute directement près du départ : les mois antérieurs ne comptent pas (division entière comme en C#).
    const monthsBefore = (s.y - f.y) * 12 + s.m - f.m;
    let k = Math.max(0, Math.trunc(monthsBefore / step) - 1);
    for (let date = addMonths(line.firstDate, k * step); date <= last; date = addMonths(line.firstDate, ++k * step)) {
        if (date >= start) result.push(date);
    }
    return result;
}

type CentsOccurrence = { date: string; lineId: string | null; label: string; cents: number; index: number };

/** Calcule la projection : résultat par mois civil et synthèse. */
export function computeProjection(input: ProjectionEngineInput): ProjectionResult {
    const start = input.startDate;
    const end = projectionEndDate(start, input.horizonMonths);
    const startCents = toCents(input.startBalance);

    const occurrences: CentsOccurrence[] = [];
    input.lines.forEach((line, index) => {
        if (line.isEnabled === false) return;
        const cents = toCents(line.amount);
        const signed = line.isInflow ? cents : -cents;
        for (const date of lineDates(line, start, end)) {
            occurrences.push({ date, lineId: line.id, label: line.label, cents: signed, index });
        }
    });
    occurrences.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.index - b.index));

    const months: ProjectionMonth[] = [];
    let balance = startCents;
    let lowest = startCents;
    let lowestDate = start;
    let lowestSet = false;
    let firstNegative: string | null = null;
    let totalIn = 0;
    let totalOut = 0;
    let cursor = 0;

    const first = parse(start);
    for (let monthStart = format({ y: first.y, m: first.m, d: 1 }); monthStart <= end; monthStart = addMonths(monthStart, 1)) {
        const from = monthStart < start ? start : monthStart;
        const monthEnd = addDays(addMonths(monthStart, 1), -1);
        const to = monthEnd > end ? end : monthEnd;

        const opening = balance;
        const monthOccurrences: CentsOccurrence[] = [];
        while (cursor < occurrences.length && occurrences[cursor].date <= to) {
            monthOccurrences.push(occurrences[cursor]);
            cursor++;
        }

        let inflows = 0;
        let outflows = 0;
        let monthLowest = Number.POSITIVE_INFINITY;
        let monthLowestDate = from;

        // Premier jour du mois : solde reporté, plus les occurrences de ce jour-là.
        const days = new Map<string, CentsOccurrence[]>();
        for (const occurrence of monthOccurrences) {
            const list = days.get(occurrence.date);
            if (list) list.push(occurrence);
            else days.set(occurrence.date, [occurrence]);
        }
        const candidates = [from, ...[...days.keys()].filter((d) => d !== from).sort()];
        for (const day of candidates) {
            for (const occurrence of days.get(day) ?? []) {
                balance += occurrence.cents;
                if (occurrence.cents >= 0) inflows += occurrence.cents;
                else outflows -= occurrence.cents;
            }
            if (balance < monthLowest) {
                monthLowest = balance;
                monthLowestDate = day;
            }
            if (!lowestSet || balance < lowest) {
                lowest = balance;
                lowestDate = day;
                lowestSet = true;
            }
            if (firstNegative === null && balance < 0) firstNegative = day;
        }

        totalIn += inflows;
        totalOut += outflows;
        const { y, m } = parse(monthStart);
        months.push({
            year: y,
            month: m,
            from,
            to,
            openingBalance: fromCents(opening),
            inflows: fromCents(inflows),
            outflows: fromCents(outflows),
            net: fromCents(inflows - outflows),
            closingBalance: fromCents(balance),
            lowestBalance: fromCents(monthLowest),
            lowestDate: monthLowestDate,
            occurrences: monthOccurrences.map<ProjectionOccurrence>((o) => ({
                date: o.date,
                linePublicId: o.lineId,
                label: o.label,
                amount: fromCents(o.cents)
            }))
        });
    }

    return {
        startDate: start,
        endDate: end,
        startBalance: fromCents(startCents),
        finalBalance: fromCents(balance),
        totalInflows: fromCents(totalIn),
        totalOutflows: fromCents(totalOut),
        net: fromCents(totalIn - totalOut),
        lowestBalance: fromCents(lowest),
        lowestDate,
        firstNegativeDate: firstNegative,
        months
    };
}
