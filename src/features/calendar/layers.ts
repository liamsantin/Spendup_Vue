import { occurrenceTone } from '@/features/calendar/occurrences';
import { CALENDAR_SOURCE_KEYS, type CalendarOccurrence, type CalendarTone } from '@/features/calendar/types';

/** Couche des événements saisis (les autres couches sont les clés de source). */
export const EVENTS_LAYER = 'events';

export type CalendarLayerKey = typeof EVENTS_LAYER | (typeof CALENDAR_SOURCE_KEYS)[number];

export const CALENDAR_LAYER_KEYS: readonly CalendarLayerKey[] = [EVENTS_LAYER, ...CALENDAR_SOURCE_KEYS];

const STORAGE_KEY = 'spendup.calendar.hiddenLayers';

export function layerOf(occurrence: CalendarOccurrence): string {
    return occurrence.sourceKey ?? EVENTS_LAYER;
}

/** Ton (couleur) d'une couche, pour sa pastille. */
export function layerTone(key: string): CalendarTone {
    return occurrenceTone({ sourceKey: key === EVENTS_LAYER ? null : key, amount: null } as CalendarOccurrence);
}

/** Occurrences des couches affichées ; une clé inconnue reste visible. */
export function filterByLayers(items: readonly CalendarOccurrence[], hidden: ReadonlySet<string>): CalendarOccurrence[] {
    if (hidden.size === 0) return [...items];
    return items.filter((occurrence) => !hidden.has(layerOf(occurrence)));
}

/**
 * Couches visibles à transmettre à une vue calculée par l'API (vue Année) : `undefined` quand rien n'est masqué
 * (toutes les couches), sinon la liste des clés connues non masquées (une clé inconnue de l'API est ignorée par elle).
 */
export function visibleLayersParam(keys: readonly string[], hidden: ReadonlySet<string>): string | undefined {
    if (hidden.size === 0) return undefined;
    return keys.filter((key) => !hidden.has(key)).join(',');
}

/** Montants de la vue Année : tout, prévus seulement (échéances, sans les transactions), réels seulement (transactions). */
export const YEAR_AMOUNTS = ['all', 'planned', 'actual'] as const;
export type YearAmounts = (typeof YEAR_AMOUNTS)[number];

/** Couches de la vue Année selon les filtres et le choix des montants ; undefined = toutes, '' = aucune. */
export function yearLayersParam(keys: readonly string[], hidden: ReadonlySet<string>, amounts: YearAmounts): string | undefined {
    if (amounts === 'all') return visibleLayersParam(keys, hidden);
    const visible = keys.filter((key) => !hidden.has(key));
    return (amounts === 'actual' ? visible.filter((key) => key === 'transactions') : visible.filter((key) => key !== 'transactions')).join(
        ','
    );
}

/** Nombre d'occurrences par couche (toutes les couches connues, à 0 si vides). */
export function countByLayer(items: readonly CalendarOccurrence[]): Map<string, number> {
    const counts = new Map<string, number>(CALENDAR_LAYER_KEYS.map((key) => [key, 0]));
    for (const occurrence of items) {
        const key = layerOf(occurrence);
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
}

/**
 * Ancienne liste des couches masquées de cet appareil (avant le réglage serveur `calendarHiddenLayers`), retirée du
 * stockage local à la lecture : elle n'est reprise qu'une fois.
 */
export function takeLegacyHiddenLayers(): string[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        localStorage.removeItem(STORAGE_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
    } catch {
        return [];
    }
}

const SEEN_SOURCES_KEY = 'spendup.calendar.seenSources';

/** Sources déjà connues de cet appareil ; null tant qu'aucune liste n'a été enregistrée. */
export function loadSeenSources(): string[] | null {
    try {
        const raw = localStorage.getItem(SEEN_SOURCES_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : null;
    } catch {
        return null;
    }
}

export function saveSeenSources(keys: readonly string[]): void {
    try {
        localStorage.setItem(SEEN_SOURCES_KEY, JSON.stringify([...keys]));
    } catch {
        // stockage indisponible : le bandeau pourra revenir à la prochaine ouverture
    }
}

/** Sources apparues depuis la dernière visite et pas encore affichées (bandeau « nouvelle source »). Vide à la première visite. */
export function newSourceKeys(seen: readonly string[] | null, sources: readonly { key: string; isEnabled: boolean }[]): string[] {
    if (seen === null) return [];
    return sources.filter((source) => !source.isEnabled && !seen.includes(source.key)).map((source) => source.key);
}
