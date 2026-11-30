import type { CalendarYear, CalendarYearDay } from '@/features/calendar/types';

/** Niveaux de la carte de chaleur : 0 = rien, 1 à 4 = de moins à plus. */
export const HEAT_LEVELS = 4;

/**
 * Échelle de la vue Année : le sortant quand des montants existent (`maxOutgoing` de l'API), sinon le nombre d'éléments
 * (mode discret, ou année sans montant). `byAmount` dit lequel.
 */
export function heatScale(year: CalendarYear | null): { byAmount: boolean; max: number } {
    if (!year) return { byAmount: false, max: 0 };
    if (year.maxOutgoing > 0) return { byAmount: true, max: year.maxOutgoing };
    return { byAmount: false, max: Math.max(0, ...year.days.map((d) => d.count)) };
}

/** Niveau d'un jour (0 à 4). Un jour sans sortant reste à 0 quand l'échelle est le montant. */
export function heatLevel(day: CalendarYearDay | undefined, scale: { byAmount: boolean; max: number }): number {
    if (!day || scale.max <= 0) return 0;
    const value = scale.byAmount ? day.outgoing : day.count;
    if (value <= 0) return 0;
    return Math.min(HEAT_LEVELS, Math.max(1, Math.ceil((value / scale.max) * HEAT_LEVELS)));
}

/**
 * Cases d'un mois pour une mini-grille en semaines commençant à `weekStartsOn` (1 = lundi … 7 = dimanche) :
 * `null` pour les cases avant le 1er. `month` commence à 0.
 */
export function yearMonthCells(year: number, month: number, weekStartsOn = 1): (string | null)[] {
    const offset = (new Date(year, month, 1).getDay() - (weekStartsOn % 7) + 7) % 7;
    const lastDay = new Date(year, month + 1, 0).getDate();
    const pad = (n: number) => String(n).padStart(2, '0');
    return [
        ...Array.from({ length: offset }, () => null),
        ...Array.from({ length: lastDay }, (_, i) => `${year}-${pad(month + 1)}-${pad(i + 1)}`)
    ];
}

/** Totaux sortant / entrant par mois (index 0 à 11). */
export function monthTotals(year: CalendarYear | null): { outgoing: number; incoming: number; count: number }[] {
    const totals = Array.from({ length: 12 }, () => ({ outgoing: 0, incoming: 0, count: 0 }));
    for (const day of year?.days ?? []) {
        const month = Number(day.date.slice(5, 7)) - 1;
        const total = totals[month];
        if (!total) continue;
        total.outgoing += day.outgoing;
        total.incoming += day.incoming;
        total.count += day.count;
    }
    return totals;
}
