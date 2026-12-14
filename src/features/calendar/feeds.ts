/** Flux d'abonnement, export et import `.ics` : adresses, noms de fichiers, téléchargement. */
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

/** Taille maximale d'un `.ics` importé (`IcsRules.MaxChars` côté API : 1 Mo de texte). */
export const ICS_IMPORT_MAX_CHARS = 1_000_000;

/** Nom de fichier sûr à partir d'un titre (`mon-calendrier.ics`). */
export function icsFileName(title: string, fallback = 'calendrier'): string {
    const slug = title
        .trim()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '');
    return `${slug || fallback}.ics`;
}

/** Télécharge un blob sous un nom donné. */
export function saveBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    // Révocation différée : certains moteurs (Safari / WKWebView) lisent le blob après `click()`.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Jours passés proposés pour la fenêtre d'un flux (l'API accepte 0 à 90). */
export const FEED_PAST_DAYS = [0, 7, 30, 90] as const;

/** Jours à venir proposés pour la fenêtre d'un flux (l'API accepte 30 à 730). */
export const FEED_FUTURE_DAYS = [30, 90, 180, 358, 730] as const;
