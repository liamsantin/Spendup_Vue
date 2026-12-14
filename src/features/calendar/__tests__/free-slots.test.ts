import { describe, expect, it } from 'vitest';
import { eventDurationMinutes, freeSlotsQuery, slotFields } from '@/features/calendar/free-slots';

const base = { isFullDay: false, startDate: '2026-07-20', startTime: '09:00', endDate: '2026-07-20', endTime: '10:30' };

describe('créneau commun (phase 7)', () => {
    it('durée de l’événement, 60 minutes par défaut ou hors bornes', () => {
        expect(eventDurationMinutes(base)).toBe(90);
        expect(eventDurationMinutes({ ...base, isFullDay: true })).toBe(60);
        expect(eventDurationMinutes({ ...base, endTime: '09:05' })).toBe(60);
        expect(eventDurationMinutes({ ...base, endDate: '2026-07-21' })).toBe(60); // > 12 h
    });

    it('fenêtre de deux semaines à partir de maintenant ou du jour de l’événement, sans doublon', () => {
        const now = Date.parse('2026-07-01T10:00:00Z');
        const later = freeSlotsQuery(['u1', 'u1', 'u2'], 90, '2026-07-20', now);
        expect(later.participantPublicIds).toEqual(['u1', 'u2']);
        expect(Date.parse(later.fromUtc)).toBeGreaterThan(now);
        expect(Date.parse(later.toUtc) - Date.parse(later.fromUtc)).toBe(14 * 86_400_000);
        const past = freeSlotsQuery(['u1'], 60, '2026-06-01', now);
        expect(past.fromUtc).toBe(new Date(now).toISOString());
    });

    it('un créneau choisi rend l’événement horaire', () => {
        const fields = slotFields({ startUtc: '2026-07-21T08:00:00Z', endUtc: '2026-07-21T09:30:00Z' });
        expect(fields.isFullDay).toBe(false);
        expect(fields.startDate).toBe('2026-07-21');
        expect(fields.endDate).toBe('2026-07-21');
        expect(fields.startTime < fields.endTime).toBe(true);
    });
});
