/** Flux d'abonnement `.ics` : adresse complète à coller dans Google Agenda, Outlook ou Apple Calendrier. */
import { getApiBaseUrl } from '@/utils/helpers/axios-helpers';

/** Adresse absolue du flux : base de l'API si elle est configurée, sinon l'origine de la page (API servie au même endroit). */
export function feedUrl(feedPath: string, apiBase: string = getApiBaseUrl(), origin: string = window.location.origin): string {
    const base = (apiBase || origin).replace(/\/$/, '');
    return `${base}${feedPath.startsWith('/') ? feedPath : `/${feedPath}`}`;
}

/** Même adresse en `webcal://` : ouvre directement l'abonnement dans l'application de calendrier du système. */
export function webcalUrl(url: string): string {
    return url.replace(/^https?:\/\//i, 'webcal://');
}

/** Nombre maximal de flux actifs (`FeedRules.MaxActiveTokens` côté API). */
export const MAX_ACTIVE_FEEDS = 10;
