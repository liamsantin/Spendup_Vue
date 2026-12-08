import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { occurrenceDays } from '@/features/calendar/dates';
import { occurrenceTime, occurrenceTimeRange } from '@/features/calendar/occurrences';
import { buildCreateEventPayload, emptyEventFormFields, eventToFormFields, localToUtcIso } from '@/features/calendar/payload';
import { untilToYmd, ymdToUntil } from '@/features/calendar/recurrence';
import { layoutDay } from '@/features/calendar/timegrid';
import type { CalendarEvent, CalendarOccurrence } from '@/features/calendar/types';
import { browserTimeZone, setDisplayPreferences, userTimeZone } from '@/features/user-settings/display-preferences';
import { zonedHhmm, zonedToUtcIso, zonedYmd } from '@/utils/helpers/zoned-time';

function timed(startUtc: string, endUtc: string): CalendarOccurrence {
    return {
        id: 'E1:x',
        sourceKey: null,
        eventPublicId: 'E1',
        entityPublicId: null,
        title: 'Réunion',
        isFullDay: false,
        startUtc,
        endUtc,
        startDate: null,
        endDate: null,
        amount: null,
        currency: null,
        status: null,
        color: null,
        isRecurring: false,
        isModified: false
    };
}

function timedEvent(startUtc: string, endUtc: string): CalendarEvent {
    return {
        publicId: 'EVT',
        calendarPublicId: 'CAL',
        title: 'Sport',
        description: null,
        lieu: null,
        isFullDay: false,
        startUtc,
        endUtc,
        timezone: 'Asia/Tokyo',
        startDate: null,
        endDate: null,
        recurrenceRule: null,
        visibilite: 'prive',
        status: 'planifie',
        reminders: [],
        rowVersion: 1
    };
}

describe('conversions instant ↔ heure murale', () => {
    it('suit les heures d’été et d’hiver du fuseau', () => {
        expect(zonedToUtcIso('2026-01-15', '12:00', 'Europe/Zurich')).toBe('2026-01-15T11:00:00.000Z');
        expect(zonedToUtcIso('2026-07-01', '12:00', 'Europe/Zurich')).toBe('2026-07-01T10:00:00.000Z');
        expect(zonedHhmm(Date.parse('2026-10-25T00:30:00Z'), 'Europe/Zurich')).toBe('02:30');
        expect(zonedHhmm(Date.parse('2026-10-25T01:30:00Z'), 'Europe/Zurich')).toBe('02:30');
        expect(zonedYmd(Date.parse('2026-03-31T16:00:00Z'), 'Asia/Tokyo')).toBe('2026-04-01');
    });

    it('décale une heure qui n’existe pas (passage à l’heure d’été) après le saut', () => {
        expect(zonedToUtcIso('2026-03-29', '02:30', 'Europe/Zurich')).toBe('2026-03-29T01:30:00.000Z');
    });

    it('fuseau des réglages inconnu → fuseau du navigateur', () => {
        setDisplayPreferences({ timezone: 'Pas/UnFuseau' });
        expect(userTimeZone()).toBe(browserTimeZone());
        setDisplayPreferences(null);
    });
});

describe('calendrier dans le fuseau des réglages, pas celui du navigateur', () => {
    // 16:00 UTC le 31 mars = 01:00 le 1er avril à Tokyo.
    const start = '2026-03-31T16:00:00.000Z';
    const end = '2026-03-31T17:00:00.000Z';

    beforeEach(() => setDisplayPreferences({ timezone: 'Asia/Tokyo' }));
    afterEach(() => setDisplayPreferences(null));

    it('place l’occurrence le jour et à l’heure de Tokyo', () => {
        const occurrence = timed(start, end);
        expect(occurrenceDays(occurrence)).toEqual(['2026-04-01']);
        const [block] = layoutDay([occurrence], '2026-04-01').timed;
        expect(block).toMatchObject({ startMin: 60, endMin: 120 });
        expect(occurrenceTime(occurrence, 'fr')).toBe('01:00');
        expect(occurrenceTimeRange(occurrence, 'fr')).toBe('01:00 – 02:00');
    });

    it('formulaire : ouvre et enregistre les heures de Tokyo avec ce fuseau', () => {
        const fields = eventToFormFields(timedEvent(start, end));
        expect(fields).toMatchObject({ startDate: '2026-04-01', startTime: '01:00', endDate: '2026-04-01', endTime: '02:00' });

        const built = buildCreateEventPayload({ ...fields, title: 'Sport' });
        expect(built.ok && built.payload).toMatchObject({ startUtc: start, endUtc: end, timezone: 'Asia/Tokyo' });
        expect(localToUtcIso('2026-07-01', '08:15')).toBe('2026-06-30T23:15:00.000Z');
    });

    it('nouvel événement aujourd’hui : heure ronde suivante à Tokyo', () => {
        const fields = emptyEventFormFields('2026-04-01', {}, new Date('2026-03-31T16:20:00Z'));
        expect(fields).toMatchObject({ startTime: '02:00', endDate: '2026-04-01', endTime: '03:00' });
    });

    it('fin de répétition : dernier jour inclus jusqu’à 23:59:59 à Tokyo', () => {
        expect(ymdToUntil('2026-04-01', false)).toBe('20260401T145959Z');
        expect(untilToYmd('20260401T145959Z')).toBe('2026-04-01');
    });
});
