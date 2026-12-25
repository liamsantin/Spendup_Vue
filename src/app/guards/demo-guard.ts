import type { NavigationGuardReturn, RouteLocationNormalized, RouterHistory } from 'vue-router';
import { appToDemoPath, isDemoSession } from '@/features/demo/session';

/**
 * En démo, les liens `/app/…` mènent à la même page de la démo.
 *
 * L'entrée d'historique n'est remplacée que si l'adresse est déjà `/app/…` (ouverture, retour, avance) : un lien suivi
 * garde la sienne, sinon le retour arrière sauterait des pages. Un `router.replace` reste un remplacement.
 */
export function createDemoGuard(history: Pick<RouterHistory, 'location'>) {
    return (to: RouteLocationNormalized): NavigationGuardReturn => {
        if (!isDemoSession()) return undefined;
        if (to.path !== '/app' && !to.path.startsWith('/app/')) return undefined;
        return {
            path: appToDemoPath(to.path),
            query: to.query,
            hash: to.hash,
            ...(history.location === to.fullPath ? { replace: true } : {})
        };
    };
}
