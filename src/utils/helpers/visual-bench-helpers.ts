import type { UserSettings } from '@/features/user-settings/types';

/**
 * Banc visuel de la sortie de Vuetify : build de test `--mode visual`, jamais déployé.
 * Ouvre toutes les pages de la démo, répond aux appels que la démo verrouille et laisse le test
 * forcer les réglages d'affichage. Faux dans tous les autres builds : le code ci-dessous y est retiré.
 * Voir `docs/runbooks/visual-bench.md`.
 */
export const VISUAL_BENCH = import.meta.env.VITE_VISUAL_BENCH === 'true';

/** Clé `localStorage` posée par le test avant le chargement de la page. */
export const VISUAL_BENCH_STORAGE_KEY = 'spendup-visual-bench';

export type VisualBenchSettings = Partial<Pick<UserSettings, 'themeActive' | 'themeColor' | 'themeDarkColor' | 'locale'>>;

interface VisualBenchStorage {
    settings?: VisualBenchSettings;
    /** Jeux de données demandés par le test (option `benchData` du banc). */
    data?: unknown;
}

function readStorage(): VisualBenchStorage | null {
    if (!VISUAL_BENCH || typeof localStorage === 'undefined') return null;
    try {
        const raw = localStorage.getItem(VISUAL_BENCH_STORAGE_KEY);
        return raw ? (JSON.parse(raw) as VisualBenchStorage) : null;
    } catch {
        return null;
    }
}

/** Réglages d'affichage imposés par le test (thème, langue) ; vide hors banc ou sans réglage posé. */
export function visualBenchSettings(): VisualBenchSettings {
    return readStorage()?.settings ?? {};
}

/**
 * Jeux de données du banc demandés par le test : réponses simulées qui remplacent celles que la démo donne déjà
 * (`BenchRoute.replaces`). Vide hors banc ou sans demande.
 */
export function visualBenchData(): string[] {
    const data = readStorage()?.data;
    return Array.isArray(data) ? data.filter((name): name is string => typeof name === 'string') : [];
}
