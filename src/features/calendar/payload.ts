/**
 * Formulaire d'événement ↔ requêtes `/api/calendar-events`. Les heures saisies sont celles du fuseau de l'utilisateur
 * (réglage `timezone`, sinon le navigateur) ; elles partent en UTC avec ce fuseau.
 *
 * En modification, le formulaire montre l'occurrence ouverte (pas forcément le début de la série, ni ses textes) et
 * seuls les champs changés partent. Portée `series` : un changement d'horaire décale toute la série d'autant, en jours
 * et en minutes locaux.
 */
import { addDaysYmd, parseYmd } from '@/features/calendar/dates';
import { minutesToHhmm } from '@/features/calendar/timegrid';
import { userTimeZone } from '@/features/user-settings/display-preferences';
import { zonedHhmm, zonedMinutes, zonedParts, zonedToUtcIso, zonedYmd } from '@/utils/helpers/zoned-time';
import {
    buildRepeat,
    fixesAnotherDay,
    parseRepeat,
    repeatChanged,
    type RepeatErrorCode,
    type RepeatFields
} from '@/features/calendar/recurrence';
import type {
    CalendarEvent,
    CalendarEventScope,
    CalendarOccurrence,
    CalendarReminder,
    CreateCalendarEventPayload,
    UpdateCalendarEventPayload
} from '@/features/calendar/types';

export const EVENT_TITLE_MAX = 200;
export const EVENT_LIEU_MAX = 255;
export const EVENT_DESCRIPTION_MAX = 4000;
export const EVENT_REMINDERS_MAX = 5;

export type CalendarEventFormFields = RepeatFields & {
    title: string;
    calendarPublicId: string;
    isFullDay: boolean;
    startDate: string | null;
    /** `HH:mm`, heure du fuseau de l'utilisateur. */
    startTime: string;
    endDate: string | null;
    endTime: string;
    lieu: string;
    description: string;
    reminders: CalendarReminder[];
};

export type CalendarEventPayloadErrorCode =
    | 'titleRequired'
    | 'titleTooLong'
    | 'startRequired'
    | 'timeInvalid'
    | 'endBeforeStart'
    | 'lieuTooLong'
    | 'descriptionTooLong'
    | 'tooManyReminders'
    | RepeatErrorCode;

export type CalendarEventPayloadFail = { ok: false; code: CalendarEventPayloadErrorCode; field: keyof CalendarEventFormFields };
type Result<T> = { ok: true; payload: T } | CalendarEventPayloadFail;

function isHhmm(value: string): boolean {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function hhmmToMinutes(hhmm: string): number {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
}

/** Instant UTC (ISO) d'une date et d'une heure du fuseau de l'utilisateur. */
export function localToUtcIso(ymd: string, hhmm: string): string {
    return zonedToUtcIso(ymd, hhmm);
}

function dayDiff(from: string, to: string): number {
    return Math.round((parseYmd(to).getTime() - parseYmd(from).getTime()) / 86_400_000);
}

/** Début d'origine de l'occurrence, tel qu'attendu par `occurrenceStart` (suffixe de l'identifiant). */
export function occurrenceStartOf(occurrence: CalendarOccurrence): string | null {
    const prefix = `${occurrence.eventPublicId}:`;
    return occurrence.eventPublicId && occurrence.id.startsWith(prefix) ? occurrence.id.slice(prefix.length) : null;
}

/** Nouvel événement le `ymd` donné : à `startTime` si fourni, sinon heure ronde suivante aujourd'hui et 9 h un autre jour. */
export function emptyEventFormFields(
    ymd: string,
    defaults: {
        calendarPublicId?: string;
        durationMinutes?: number;
        reminderMinutes?: number | null;
        startTime?: string | null;
        /** Fin imposée (`HH:mm`). Minuit ou avant le début : le lendemain. */
        endTime?: string | null;
    } = {},
    now: Date = new Date()
): CalendarEventFormFields {
    // Minutes depuis minuit de `ymd`, dans le fuseau de l'utilisateur ; la fin peut passer au lendemain.
    let startMin: number;
    if (defaults.startTime && isHhmm(defaults.startTime)) startMin = hhmmToMinutes(defaults.startTime);
    else if (ymd === zonedYmd(now)) startMin = Math.min(zonedParts(now).hour + 1, 23) * 60;
    else startMin = 9 * 60;
    let endMin = startMin + (defaults.durationMinutes ?? 60);
    if (defaults.endTime && isHhmm(defaults.endTime)) {
        endMin = hhmmToMinutes(defaults.endTime);
        if (endMin <= startMin) endMin += 1440;
    }
    return {
        ...parseRepeat(null, null),
        title: '',
        calendarPublicId: defaults.calendarPublicId ?? '',
        isFullDay: false,
        startDate: ymd,
        startTime: minutesToHhmm(startMin),
        endDate: addDaysYmd(ymd, Math.floor(endMin / 1440)),
        endTime: minutesToHhmm(endMin % 1440),
        lieu: '',
        description: '',
        reminders: defaults.reminderMinutes == null ? [] : [{ beforeMinutes: defaults.reminderMinutes, canal: 'app' }]
    };
}

/** Champs d'un événement, avec la date, le titre, le lieu et la description de l'occurrence ouverte si elle est fournie. */
export function eventToFormFields(event: CalendarEvent, occurrence?: CalendarOccurrence | null): CalendarEventFormFields {
    const source = occurrence ?? event;
    const seriesStart = event.isFullDay ? event.startDate : event.startUtc ? zonedYmd(new Date(event.startUtc)) : null;
    const base = {
        ...parseRepeat(event.recurrenceRule, seriesStart),
        title: occurrence?.title ?? event.title,
        calendarPublicId: event.calendarPublicId,
        isFullDay: event.isFullDay,
        lieu: (occurrence?.lieu === undefined ? event.lieu : occurrence.lieu) ?? '',
        description: (occurrence?.description === undefined ? event.description : occurrence.description) ?? '',
        reminders: event.reminders.map((r) => ({ ...r }))
    };
    if (event.isFullDay) {
        const startDate = source.startDate ?? event.startDate;
        return { ...base, startDate, startTime: '09:00', endDate: source.endDate ?? startDate, endTime: '10:00' };
    }
    const start = new Date(source.startUtc ?? event.startUtc ?? Date.now());
    const end = new Date(source.endUtc ?? source.startUtc ?? start.toISOString());
    return { ...base, startDate: zonedYmd(start), startTime: zonedHhmm(start), endDate: zonedYmd(end), endTime: zonedHhmm(end) };
}

type Timing = { startDate: string; endDate: string; startUtc: string | null; endUtc: string | null };

function validate(fields: CalendarEventFormFields): { ok: true; timing: Timing; rule: string | null } | CalendarEventPayloadFail {
    const title = fields.title.trim();
    if (!title) return { ok: false, code: 'titleRequired', field: 'title' };
    if (title.length > EVENT_TITLE_MAX) return { ok: false, code: 'titleTooLong', field: 'title' };
    if (!fields.startDate) return { ok: false, code: 'startRequired', field: 'startDate' };
    const endDate = fields.endDate || fields.startDate;

    let timing: Timing;
    if (fields.isFullDay) {
        if (endDate < fields.startDate) return { ok: false, code: 'endBeforeStart', field: 'endDate' };
        timing = { startDate: fields.startDate, endDate, startUtc: null, endUtc: null };
    } else {
        if (!isHhmm(fields.startTime)) return { ok: false, code: 'timeInvalid', field: 'startTime' };
        if (!isHhmm(fields.endTime)) return { ok: false, code: 'timeInvalid', field: 'endTime' };
        const startUtc = localToUtcIso(fields.startDate, fields.startTime);
        const endUtc = localToUtcIso(endDate, fields.endTime);
        if (endUtc < startUtc) return { ok: false, code: 'endBeforeStart', field: 'endTime' };
        timing = { startDate: fields.startDate, endDate, startUtc, endUtc };
    }

    if (fields.lieu.trim().length > EVENT_LIEU_MAX) return { ok: false, code: 'lieuTooLong', field: 'lieu' };
    if (fields.description.trim().length > EVENT_DESCRIPTION_MAX) return { ok: false, code: 'descriptionTooLong', field: 'description' };
    if (fields.reminders.length > EVENT_REMINDERS_MAX) return { ok: false, code: 'tooManyReminders', field: 'reminders' };

    const repeat = buildRepeat(fields, fields.startDate, fields.isFullDay);
    if (!repeat.ok) return { ok: false, code: repeat.code, field: repeat.code === 'repeatCountInvalid' ? 'repeatCount' : 'repeatUntil' };
    return { ok: true, timing, rule: repeat.rule };
}

export function buildCreateEventPayload(fields: CalendarEventFormFields, timezone = userTimeZone()): Result<CreateCalendarEventPayload> {
    const checked = validate(fields);
    if (!checked.ok) return checked;
    const { timing, rule } = checked;
    const payload: CreateCalendarEventPayload = {
        calendarPublicId: fields.calendarPublicId || null,
        title: fields.title.trim(),
        isFullDay: fields.isFullDay,
        reminders: fields.reminders
    };
    if (fields.isFullDay) {
        payload.startDate = timing.startDate;
        payload.endDate = timing.endDate;
    } else {
        payload.startUtc = timing.startUtc ?? undefined;
        payload.endUtc = timing.endUtc ?? undefined;
        payload.timezone = timezone;
    }
    if (fields.lieu.trim()) payload.lieu = fields.lieu.trim();
    if (fields.description.trim()) payload.description = fields.description.trim();
    if (rule) payload.recurrenceRule = rule;
    return { ok: true, payload };
}

function sameReminders(a: CalendarReminder[], b: CalendarReminder[]): boolean {
    const key = (list: CalendarReminder[]) =>
        list
            .map((r) => `${r.beforeMinutes}:${r.canal.toLowerCase()}`)
            .sort()
            .join('|');
    return key(a) === key(b);
}

export function isRepeatEdited(fields: CalendarEventFormFields, initial: CalendarEventFormFields): boolean {
    return repeatChanged(fields, initial);
}

export type UpdateEventContext = {
    event: CalendarEvent;
    /** Champs à l'ouverture : seuls les écarts partent. */
    initial: CalendarEventFormFields;
    scope: CalendarEventScope;
    /** Début d'origine de l'occurrence ouverte (portées `occurrence` et `following`). */
    occurrenceStart?: string | null;
    timezone?: string;
};

/** Requête de modification ; `changed` faux si rien n'a bougé. */
export function buildUpdateEventPayload(
    fields: CalendarEventFormFields,
    ctx: UpdateEventContext
): { ok: true; payload: UpdateCalendarEventPayload; changed: boolean } | CalendarEventPayloadFail {
    const checked = validate(fields);
    if (!checked.ok) return checked;
    const { event, initial, scope } = ctx;
    const payload: UpdateCalendarEventPayload = { rowVersion: event.rowVersion, scope };
    if (scope !== 'series' && ctx.occurrenceStart) payload.occurrenceStart = ctx.occurrenceStart;

    if (fields.title.trim() !== initial.title.trim()) payload.title = fields.title.trim();
    if (fields.lieu.trim() !== initial.lieu.trim()) payload.lieu = fields.lieu.trim();
    if (fields.description.trim() !== initial.description.trim()) payload.description = fields.description.trim();

    const timingChanged = fields.isFullDay
        ? fields.startDate !== initial.startDate || (fields.endDate || fields.startDate) !== (initial.endDate || initial.startDate)
        : fields.startDate !== initial.startDate ||
          fields.startTime !== initial.startTime ||
          (fields.endDate || fields.startDate) !== (initial.endDate || initial.startDate) ||
          fields.endTime !== initial.endTime;
    if (timingChanged) Object.assign(payload, timingPayload(fields, checked.timing, ctx));

    if (scope !== 'occurrence') {
        // Une règle qui porte l'ancien jour (BYDAY, BYMONTHDAY) le garderait après un déplacement : elle part réécrite.
        const newStart = payload.startDate ?? (payload.startUtc ? zonedYmd(new Date(payload.startUtc)) : null);
        const staleDay = !!newStart && fixesAnotherDay(event.recurrenceRule, fields.repeat, newStart);
        if (staleDay || repeatChanged(fields, initial)) payload.recurrenceRule = checked.rule ?? '';
    }
    if (!sameReminders(fields.reminders, initial.reminders)) payload.reminders = fields.reminders;

    const changed = Object.keys(payload).some((key) => !['rowVersion', 'scope', 'occurrenceStart'].includes(key));
    return { ok: true, payload, changed };
}

/** Horaire à envoyer : celui de l'occurrence, ou pour toute la série son début décalé d'autant. */
function timingPayload(fields: CalendarEventFormFields, timing: Timing, ctx: UpdateEventContext): Partial<UpdateCalendarEventPayload> {
    const { event, initial, scope } = ctx;
    if (event.isFullDay) {
        const span = dayDiff(timing.startDate, timing.endDate);
        if (scope !== 'series' || !event.startDate || !initial.startDate) return { startDate: timing.startDate, endDate: timing.endDate };
        const startDate = addDaysYmd(event.startDate, dayDiff(initial.startDate, timing.startDate));
        return { startDate, endDate: addDaysYmd(startDate, span) };
    }
    const timezone = ctx.timezone ?? userTimeZone();
    if (scope !== 'series' || !event.startUtc || !initial.startDate) {
        return { startUtc: timing.startUtc!, endUtc: timing.endUtc!, timezone };
    }
    // Un écart en millisecondes gagnerait ou perdrait une heure au changement d'heure.
    const seriesStart = new Date(event.startUtc);
    const day = addDaysYmd(zonedYmd(seriesStart), dayDiff(initial.startDate, timing.startDate));
    const startMin = zonedMinutes(seriesStart) + hhmmToMinutes(fields.startTime) - hhmmToMinutes(initial.startTime);
    const duration = dayDiff(timing.startDate, timing.endDate) * 1440 + hhmmToMinutes(fields.endTime) - hhmmToMinutes(fields.startTime);
    return { startUtc: dayMinutesToUtcIso(day, startMin), endUtc: dayMinutesToUtcIso(day, startMin + duration), timezone };
}

/** Instant UTC de `minutes` locales depuis minuit de `ymd` (négatives ou au-delà de 24 h : un autre jour). */
function dayMinutesToUtcIso(ymd: string, minutes: number): string {
    const days = Math.floor(minutes / 1440);
    return localToUtcIso(addDaysYmd(ymd, days), minutesToHhmm(minutes - days * 1440));
}
