/**
 * Formats de date du calendrier, par `Intl`, avec les options de l'adaptateur de dates de Vuetify 3.12.8 (licence MIT),
 * donc le même texte. La locale est la locale de format des réglages (`fr-CH`, `de-CH`…).
 */

export type CalendarFormat =
    | 'fullDateWithWeekday' // libellé ARIA d'un jour (« mardi 15 décembre 2026 »)
    | 'normalDateWithWeekday' // en-tête, date choisie
    | 'monthAndYear' // mois affiché
    | 'month' // liste des mois
    | 'monthShort' // bouton du mois, liste des mois
    | 'year' // bouton et liste des années
    | 'dayOfMonth'; // case d'un jour

const DATE_OPTIONS: Record<Exclude<CalendarFormat, 'dayOfMonth'>, Intl.DateTimeFormatOptions> = {
    fullDateWithWeekday: { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' },
    normalDateWithWeekday: { weekday: 'short', day: 'numeric', month: 'short' },
    monthAndYear: { month: 'long', year: 'numeric' },
    month: { month: 'long' },
    monthShort: { month: 'short' },
    year: { year: 'numeric' }
};

/** Date mise en forme pour le calendrier. */
export function formatCalendarDate(date: Date, format: CalendarFormat, locale: string): string {
    if (format === 'dayOfMonth') return new Intl.NumberFormat(locale).format(date.getDate());
    return new Intl.DateTimeFormat(locale, DATE_OPTIONS[format]).format(date);
}

/** Dimanche 2 janvier 2000 : point de départ des noms de jours. */
const SUNDAY = new Date(2000, 0, 2);

/**
 * Initiales des 7 jours de la semaine (« L », « M »…) à partir de `firstDayOfWeek` (0 = dimanche, 1 = lundi…).
 */
export function weekdayNames(locale: string, firstDayOfWeek: number): string[] {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
    return Array.from({ length: 7 }, (_, i) => {
        const day = new Date(SUNDAY);
        day.setDate(SUNDAY.getDate() + firstDayOfWeek + i);
        return formatter.format(day);
    });
}
