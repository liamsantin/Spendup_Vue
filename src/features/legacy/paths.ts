import { asAppPath } from '@/features/demo/session';

/** Page du dossier pour les proches (rubrique Planification). */
export const LEGACY_BASE = '/app/planning/dossier-proches';

export const LEGACY_PATHS = {
    dossier: LEGACY_BASE
} as const;

/** Vrai pour la page du dossier, en `/app` comme en démo. */
export function isLegacyPath(path: string): boolean {
    const app = asAppPath(path).split(/[?#]/)[0] ?? '';
    return app === LEGACY_BASE || app.startsWith(`${LEGACY_BASE}/`);
}
