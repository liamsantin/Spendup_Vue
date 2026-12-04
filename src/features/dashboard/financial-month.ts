/*
 * Mois financier (réglage `financialMonthStartDay`, S de 1 à 28) : le mois `YYYY-MM` couvre du jour S de ce mois
 * au jour S-1 du mois suivant ; tant que le jour courant est avant S, le mois en cours est le précédent.
 * S = 1 : le mois civil. Même règle que l'API (vue Mois, insights du mois). Module sans dépendance (mode démo compris).
 */

export type FinancialPeriod = { from: string; to: string };

const MIN_START_DAY = 1;
const MAX_START_DAY = 28;

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

/** Date locale → `YYYY-MM-DD` (les débordements de jour ou de mois sont normalisés par `Date`). */
function ymdOf(year: number, monthIndex: number, day: number): string {
    const date = new Date(year, monthIndex, day);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parts(value: string): [number, number, number] {
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);
    return [y, m, d || 1];
}

/** Jour de début valide (entier de 1 à 28), sinon 1 (mois civil). */
export function normalizeStartDay(startDay: unknown): number {
    return typeof startDay === 'number' && Number.isInteger(startDay) && startDay >= MIN_START_DAY && startDay <= MAX_START_DAY
        ? startDay
        : MIN_START_DAY;
}

/** Décale un mois `YYYY-MM` de `delta` mois. */
export function shiftMonthKey(month: string, delta: number): string {
    const [y, m] = parts(month);
    return ymdOf(y, m - 1 + delta, 1).slice(0, 7);
}

/** Bornes (incluses) du mois financier `YYYY-MM` : du jour S au jour S-1 du mois suivant. */
export function financialMonthRange(month: string, startDay: number = MIN_START_DAY): FinancialPeriod {
    const [y, m] = parts(month);
    const start = normalizeStartDay(startDay);
    return { from: ymdOf(y, m - 1, start), to: ymdOf(y, m, start - 1) };
}

/** Mois financier `YYYY-MM` qui contient le jour `YYYY-MM-DD` : le mois précédent tant que le jour est avant S. */
export function financialMonthOf(day: string, startDay: number = MIN_START_DAY): string {
    const [y, m, d] = parts(day);
    return ymdOf(y, m - 1 - (d < normalizeStartDay(startDay) ? 1 : 0), 1).slice(0, 7);
}

/** Nombre de jours de `from` à `to` (`YYYY-MM-DD`), sans effet des changements d'heure. */
export function daysBetweenYmd(from: string, to: string): number {
    const [fy, fm, fd] = parts(from);
    const [ty, tm, td] = parts(to);
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Ajoute `days` jours à un jour `YYYY-MM-DD`. */
export function addDaysToYmd(day: string, days: number): string {
    const [y, m, d] = parts(day);
    return ymdOf(y, m - 1, d + days);
}

/**
 * Libellé lisible d'une période, ex. « 25 nov. – 24 déc. ». L'année est ajoutée à la fin si `withYear`,
 * et aux deux bornes quand la période change d'année.
 */
export function formatFinancialPeriod(period: FinancialPeriod, locale: string, withYear = false): string {
    const crossesYear = period.from.slice(0, 4) !== period.to.slice(0, 4);
    const format = (day: string, year: boolean) => {
        const [y, m, d] = parts(day);
        return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }).format(
            new Date(y, m - 1, d)
        );
    };
    return `${format(period.from, crossesYear)} – ${format(period.to, withYear || crossesYear)}`;
}
