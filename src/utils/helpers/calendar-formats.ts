/**
 * Formats de date du sélecteur de dates (sortie de Vuetify, phase 1.6) : ceux de l'adaptateur de dates de Vuetify
 * (`VuetifyDateAdapter`) que le calendrier affiche, refaits par `Intl` avec les mêmes options, donc le même texte.
 * La locale est la locale de format des réglages (`fr-CH`, `de-CH`…), comme pour Vuetify (`applyVuetifyDateLocale`).
 */

export type CalendarFormat =
    | 'fullDateWithWeekday' // libellé ARIA d'un jour (« mardi 15 décembre 2026 »)
    | 'normalDateWithWeekday' // en-tête, date choisie
    | 'monthAndYear' // mois affiché
    | 'month' // liste des mois
    | 'monthShort' // bouton du mois, liste des mois
    | 'year' // bouton et liste des années
    | 'dayOfMonth' // case d'un jour
    | 'keyboardDate'; // date saisie (« 15.12.2026 »)

const DATE_OPTIONS: Record<Exclude<CalendarFormat, 'dayOfMonth'>, Intl.DateTimeFormatOptions> = {
    fullDateWithWeekday: { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' },
    normalDateWithWeekday: { weekday: 'short', day: 'numeric', month: 'short' },
    monthAndYear: { month: 'long', year: 'numeric' },
    month: { month: 'long' },
    monthShort: { month: 'short' },
    year: { year: 'numeric' },
    keyboardDate: { year: 'numeric', month: '2-digit', day: '2-digit' }
};

/** Date mise en forme comme le calendrier de Vuetify (`adapter.format(date, format)`). */
export function formatCalendarDate(date: Date, format: CalendarFormat, locale: string): string {
    if (format === 'dayOfMonth') return new Intl.NumberFormat(locale).format(date.getDate());
    return new Intl.DateTimeFormat(locale, DATE_OPTIONS[format]).format(date);
}

/** Dimanche 2 janvier 2000 : point de départ des noms de jours (comme Vuetify). */
const SUNDAY = new Date(2000, 0, 2);

/**
 * Noms des 7 jours de la semaine à partir de `firstDayOfWeek` (0 = dimanche, 1 = lundi…), comme
 * `adapter.getWeekdays(firstDayOfWeek, format)` ; format `narrow` (« L », « M »…) par défaut.
 */
export function weekdayNames(locale: string, firstDayOfWeek: number, format: 'narrow' | 'short' | 'long' = 'narrow'): string[] {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: format });
    return Array.from({ length: 7 }, (_, i) => {
        const day = new Date(SUNDAY);
        day.setDate(SUNDAY.getDate() + firstDayOfWeek + i);
        return formatter.format(day);
    });
}
