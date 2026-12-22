import { describe, expect, it } from 'vitest';
import { formatCalendarDate, weekdayNames, type CalendarFormat } from '../calendar-formats';

const FORMATS: CalendarFormat[] = [
    'fullDateWithWeekday',
    'normalDateWithWeekday',
    'monthAndYear',
    'month',
    'monthShort',
    'year',
    'dayOfMonth'
];

describe('formats du calendrier (Intl)', () => {
    it.each([
        ['fr-CH', ['mardi, 15 décembre 2026', 'mar. 15 déc.', 'décembre 2026', 'décembre', 'déc.', '2026', '15']],
        ['en-US', ['Tuesday, December 15, 2026', 'Tue, Dec 15', 'December 2026', 'December', 'Dec', '2026', '15']],
        ['de-CH', ['Dienstag, 15. Dezember 2026', 'Di., 15. Dez.', 'Dezember 2026', 'Dezember', 'Dez', '2026', '15']],
        ['it-CH', ['martedì, 15 dicembre 2026', 'mar 15 dic', 'dicembre 2026', 'dicembre', 'dic', '2026', '15']]
    ])('%s', (locale, expected) => {
        expect(FORMATS.map((format) => formatCalendarDate(new Date(2026, 11, 15), format, locale))).toEqual(expected);
    });

    it('jours de la semaine à partir du premier jour choisi', () => {
        expect(weekdayNames('fr-CH', 1)).toEqual(['L', 'M', 'M', 'J', 'V', 'S', 'D']);
        expect(weekdayNames('fr-CH', 6)).toEqual(['S', 'D', 'L', 'M', 'M', 'J', 'V']);
        expect(weekdayNames('en-US', 0)).toEqual(['S', 'M', 'T', 'W', 'T', 'F', 'S']);
    });
});
