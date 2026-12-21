import { describe, expect, it } from 'vitest';
import { VuetifyDateAdapter } from 'vuetify/lib/composables/date/adapters/vuetify.js';
import { formatCalendarDate, weekdayNames, type CalendarFormat } from '../calendar-formats';

/** Formats du calendrier par `Intl` (sortie de Vuetify, phase 1.6) : même texte que l'adaptateur de Vuetify. */

const LOCALES = ['fr-CH', 'en-US', 'de-CH', 'it-CH', 'fr-FR', 'en-GB'];
const FORMATS: CalendarFormat[] = [
    'fullDateWithWeekday',
    'normalDateWithWeekday',
    'monthAndYear',
    'month',
    'monthShort',
    'year',
    'dayOfMonth',
    'keyboardDate'
];

/** Un jour par mois sur une année, plus les bords (1er janvier, 29 février, 31 décembre). */
const DATES = [
    ...Array.from({ length: 12 }, (_, month) => new Date(2026, month, 1 + ((month * 3) % 28))),
    new Date(2024, 1, 29),
    new Date(2026, 0, 1),
    new Date(2026, 11, 31)
];

describe('formats du calendrier (Intl)', () => {
    it.each(LOCALES)('donne le texte de Vuetify en %s', (locale) => {
        const adapter = new VuetifyDateAdapter({ locale });
        for (const format of FORMATS) {
            for (const date of DATES) {
                expect(formatCalendarDate(date, format, locale), `${format} ${date.toDateString()}`).toBe(adapter.format(date, format));
            }
        }
    });

    it.each(LOCALES)('donne les jours de la semaine de Vuetify en %s', (locale) => {
        const adapter = new VuetifyDateAdapter({ locale });
        for (const firstDayOfWeek of [0, 1, 6]) {
            for (const format of ['narrow', 'short', 'long'] as const) {
                expect(weekdayNames(locale, firstDayOfWeek, format)).toEqual(adapter.getWeekdays(firstDayOfWeek, format));
            }
            expect(weekdayNames(locale, firstDayOfWeek)).toEqual(adapter.getWeekdays(firstDayOfWeek));
        }
    });

    it('commence la semaine au lundi en français', () => {
        expect(weekdayNames('fr-CH', 1, 'short')[0]).toBe('lun.');
    });
});
