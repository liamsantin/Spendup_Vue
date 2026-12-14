/**
 * Sondage de dates (phase 7) : brouillon des créneaux proposés par l'organisateur, charge utile et libellés.
 * Les heures saisies sont celles du fuseau de l'utilisateur, comme dans le formulaire de l'événement.
 */
import type { CalendarPollOption, CalendarPollOptionInput } from '@/features/calendar/types';
import { zonedToUtcIso } from '@/utils/helpers/zoned-time';

export type PollDraft = { date: string; startTime: string; endTime: string };

export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 10;

function addDays(ymd: string, days: number): string {
    const d = new Date(`${ymd}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/** Deux premiers créneaux : le jour de l'événement et le lendemain, aux mêmes heures. */
export function initialPollDrafts(date: string | null, startTime: string, endTime: string): PollDraft[] {
    const day = date ?? new Date().toISOString().slice(0, 10);
    return [
        { date: day, startTime, endTime },
        { date: addDays(day, 1), startTime, endTime }
    ];
}

/** Créneau suivant : le lendemain du dernier, aux mêmes heures. */
export function nextPollDraft(drafts: PollDraft[], fallback: PollDraft): PollDraft {
    const last = drafts[drafts.length - 1] ?? fallback;
    return { ...last, date: addDays(last.date, 1) };
}

/** Créneaux à envoyer ; `null` si un créneau est incomplet ou finit avant de commencer. */
export function pollOptionsPayload(drafts: PollDraft[], isFullDay: boolean, timeZone?: string): CalendarPollOptionInput[] | null {
    const out: CalendarPollOptionInput[] = [];
    for (const d of drafts) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return null;
        if (isFullDay) {
            out.push({ startDate: d.date, endDate: d.date });
            continue;
        }
        if (!/^\d{2}:\d{2}$/.test(d.startTime) || !/^\d{2}:\d{2}$/.test(d.endTime) || d.endTime < d.startTime) return null;
        out.push({ startUtc: zonedToUtcIso(d.date, d.startTime, timeZone), endUtc: zonedToUtcIso(d.date, d.endTime, timeZone) });
    }
    return out;
}

/** Libellé lisible d'un créneau. */
export function pollOptionLabel(
    option: Pick<CalendarPollOption, 'startUtc' | 'endUtc' | 'startDate' | 'endDate'>,
    isFullDay: boolean,
    locale: string
): string {
    if (isFullDay && option.startDate) {
        const day = (ymd: string) =>
            new Date(`${ymd}T12:00:00Z`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
        return option.endDate && option.endDate !== option.startDate
            ? `${day(option.startDate)} – ${day(option.endDate)}`
            : day(option.startDate);
    }
    if (!option.startUtc) return '';
    const start = new Date(option.startUtc);
    const time = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    const day = start.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
    return option.endUtc ? `${day} · ${time(start)} – ${time(new Date(option.endUtc))}` : `${day} · ${time(start)}`;
}

/** Créneau qui rassemble le plus de « oui » (puis de « peut-être »), pour le mettre en avant. */
export function bestPollOption(options: CalendarPollOption[]): string | null {
    let best: CalendarPollOption | null = null;
    for (const o of options) {
        if (o.yes === 0 && o.maybe === 0) continue;
        if (!best || o.yes > best.yes || (o.yes === best.yes && o.maybe > best.maybe)) best = o;
    }
    return best?.publicId ?? null;
}
