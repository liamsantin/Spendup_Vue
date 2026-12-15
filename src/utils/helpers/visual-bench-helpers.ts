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

/** Réglages d'affichage imposés par le test (thème, langue) ; vide hors banc ou sans réglage posé. */
export function visualBenchSettings(): VisualBenchSettings {
    if (!VISUAL_BENCH || typeof localStorage === 'undefined') return {};
    try {
        const raw = localStorage.getItem(VISUAL_BENCH_STORAGE_KEY);
        const parsed = raw ? (JSON.parse(raw) as { settings?: VisualBenchSettings }) : null;
        return parsed?.settings ?? {};
    } catch {
        return {};
    }
}
