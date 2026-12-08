/**
 * Conversions entre un instant (UTC) et une date / heure murale dans un fuseau IANA.
 * Par défaut le fuseau de l'utilisateur (réglage `timezone`, sinon le navigateur) : le calendrier affiche et saisit
 * ses heures dans ce fuseau, pas dans celui de l'appareil.
 */
import { userTimeZone } from '@/features/user-settings/display-preferences';

export type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number };

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
    let format = formatters.get(timeZone);
    if (!format) {
        format = new Intl.DateTimeFormat('en-US', {
            timeZone,
            hourCycle: 'h23',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
        formatters.set(timeZone, format);
    }
    return format;
}

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

/** Date et heure murales d'un instant dans le fuseau (mois de 1 à 12). */
export function zonedParts(instant: Date | number, timeZone = userTimeZone()): ZonedParts {
    const parts = formatter(timeZone).formatToParts(typeof instant === 'number' ? instant : instant.getTime());
    const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') % 24, minute: get('minute') };
}

/** Jour `YYYY-MM-DD` d'un instant dans le fuseau. */
export function zonedYmd(instant: Date | number, timeZone = userTimeZone()): string {
    const p = zonedParts(instant, timeZone);
    return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Minutes écoulées depuis minuit (0 à 1439) d'un instant dans le fuseau. */
export function zonedMinutes(instant: Date | number, timeZone = userTimeZone()): number {
    const p = zonedParts(instant, timeZone);
    return p.hour * 60 + p.minute;
}

/** `HH:mm` d'un instant dans le fuseau. */
export function zonedHhmm(instant: Date | number, timeZone = userTimeZone()): string {
    const p = zonedParts(instant, timeZone);
    return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Écart (ms) entre l'heure murale du fuseau et l'UTC à cet instant. */
function offsetAt(ms: number, timeZone: string): number {
    const p = zonedParts(ms, timeZone);
    const minute = Math.floor(ms / 60_000) * 60_000;
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - minute;
}

/**
 * Instant (ms) d'une date `YYYY-MM-DD` et d'une heure `HH:mm` murales du fuseau.
 * Heure inexistante (passage à l'heure d'été) : décalée après le saut ; heure doublée (retour à l'heure d'hiver) : l'une des deux.
 */
export function zonedToUtcMs(ymd: string, hhmm = '00:00', timeZone = userTimeZone()): number {
    const [y, mo, d] = ymd.split('-').map(Number);
    const [h, mi] = hhmm.split(':').map(Number);
    const wall = Date.UTC(y, mo - 1, d, h || 0, mi || 0);
    const first = wall - offsetAt(wall, timeZone);
    const second = wall - offsetAt(first, timeZone);
    if (second === first) return first;
    // Les deux essais tombent de part et d'autre d'un changement d'heure : garder celui dont l'heure murale correspond.
    const candidates = [Math.min(first, second), Math.max(first, second)];
    return candidates.find((t) => t + offsetAt(t, timeZone) === wall) ?? Math.max(first, second);
}

/** Instant ISO (UTC) d'une date et d'une heure murales du fuseau. */
export function zonedToUtcIso(ymd: string, hhmm = '00:00', timeZone = userTimeZone()): string {
    return new Date(zonedToUtcMs(ymd, hhmm, timeZone)).toISOString();
}
