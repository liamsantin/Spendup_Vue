/** Abonnements entrants (phase 6) : constantes et règles partagées avec l'API. */
import type { CalendarInfo } from '@/features/calendar/types';

/** Abonnements au plus par utilisateur (`SubscriptionRules.MaxPerUser`). */
export const MAX_SUBSCRIPTIONS = 10;

/** Cantons des jours fériés, dans l'ordre officiel. */
export const SWISS_CANTONS = [
    'ZH',
    'BE',
    'LU',
    'UR',
    'SZ',
    'OW',
    'NW',
    'GL',
    'ZG',
    'FR',
    'SO',
    'BS',
    'BL',
    'SH',
    'AR',
    'AI',
    'SG',
    'GR',
    'AG',
    'TG',
    'TI',
    'VD',
    'VS',
    'NE',
    'GE',
    'JU'
] as const;

/** Fréquences d'actualisation proposées pour un flux ICS (minutes, une heure à une semaine). */
export const REFRESH_CHOICES = [60, 180, 360, 720, 1440, 10080] as const;

/** Fréquence par défaut d'un flux ICS (`SubscriptionRules.DefaultRefreshMinutes`). */
export const DEFAULT_REFRESH_MINUTES = 360;

/** Calendrier d'abonnement (lecture seule, rempli par la synchronisation). */
export function isSubscriptionCalendar(calendar: Pick<CalendarInfo, 'calendarType'>): boolean {
    return calendar.calendarType === 'abonnement';
}

/**
 * Adresse saisie acceptable : `http(s)://` ou `webcal(s)://`, sans port ni identifiants. Contrôle d'ergonomie seulement :
 * l'API refait la vérification et refuse les adresses internes.
 */
export function isValidSubscriptionUrl(raw: string): boolean {
    const text = raw.trim().replace(/^webcals?:\/\//i, 'https://');
    if (!text || text.length > 1000) return false;
    try {
        const url = new URL(text);
        return (url.protocol === 'https:' || url.protocol === 'http:') && !url.port && !url.username && !url.password && !!url.hostname;
    } catch {
        return false;
    }
}
