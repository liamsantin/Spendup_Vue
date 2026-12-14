/**
 * Créneau commun (phase 7) : fenêtre de recherche à partir de l'événement en cours de saisie, et application d'un
 * créneau choisi aux champs du formulaire (heures du fuseau de l'utilisateur).
 */
import type { CalendarEventFormFields } from '@/features/calendar/payload';
import { localToUtcIso } from '@/features/calendar/payload';
import type { CalendarFreeSlot, CalendarFreeSlotsRequest } from '@/features/calendar/types';
import { zonedHhmm, zonedYmd } from '@/utils/helpers/zoned-time';

export const FREE_SLOTS_WINDOW_DAYS = 14;
export const FREE_SLOTS_SHOWN = 8;
const DEFAULT_DURATION = 60;
const DAY_MS = 86_400_000;

/** Durée de l'événement en minutes (horaire), 60 par défaut ; journée entière : une heure pour chercher un moment. */
export function eventDurationMinutes(
    fields: Pick<CalendarEventFormFields, 'isFullDay' | 'startDate' | 'startTime' | 'endDate' | 'endTime'>
): number {
    if (fields.isFullDay || !fields.startDate || !fields.startTime || !fields.endTime) return DEFAULT_DURATION;
    const start = Date.parse(localToUtcIso(fields.startDate, fields.startTime));
    const end = Date.parse(localToUtcIso(fields.endDate ?? fields.startDate, fields.endTime));
    const minutes = Math.round((end - start) / 60_000);
    return Number.isFinite(minutes) && minutes >= 15 && minutes <= 720 ? minutes : DEFAULT_DURATION;
}

/** Requête : de maintenant (ou du début du jour de l'événement s'il est plus tard) sur deux semaines. */
export function freeSlotsQuery(
    participantPublicIds: readonly string[],
    durationMinutes: number,
    startDate: string | null,
    now: number = Date.now(),
    fullDayBusy = false
): CalendarFreeSlotsRequest {
    const dayStart = startDate ? Date.parse(localToUtcIso(startDate, '00:00')) : now;
    const from = Math.max(now, Number.isFinite(dayStart) ? dayStart : now);
    return {
        fromUtc: new Date(from).toISOString(),
        toUtc: new Date(from + FREE_SLOTS_WINDOW_DAYS * DAY_MS).toISOString(),
        durationMinutes,
        participantPublicIds: [...new Set(participantPublicIds)],
        fullDayBusy
    };
}

/** Champs horaires d'un créneau choisi (l'événement devient horaire). */
export function slotFields(
    slot: CalendarFreeSlot
): Pick<CalendarEventFormFields, 'isFullDay' | 'startDate' | 'startTime' | 'endDate' | 'endTime'> {
    const start = Date.parse(slot.startUtc);
    const end = Date.parse(slot.endUtc);
    return { isFullDay: false, startDate: zonedYmd(start), startTime: zonedHhmm(start), endDate: zonedYmd(end), endTime: zonedHhmm(end) };
}
