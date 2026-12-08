/**
 * Accessibilité de la navigation SPA (WCAG 2.4.2 et 2.4.3) :
 * - `<title>` propre à chaque page : « <titre de la page> – Spend.Up » ;
 * - focus replacé sur le `<h1>` de la nouvelle page, qui est alors annoncé par les lecteurs d'écran.
 */
import { nextTick } from 'vue';
import type { RouteLocationNormalized, Router } from 'vue-router';

export const APP_NAME = 'Spend.Up';

/** Titre de `index.html`, gardé pour les pages sans `<h1>` (accueil vitrine). */
const DEFAULT_TITLE = typeof document !== 'undefined' && document.title ? document.title : APP_NAME;

export function setPageTitle(label?: string | null) {
    const text = label?.replace(/\s+/g, ' ').trim();
    document.title = text ? `${text} – ${APP_NAME}` : DEFAULT_TITLE;
}

function pageHeading(): HTMLElement | null {
    return document.querySelector<HTMLElement>('#main-content h1') ?? document.querySelector<HTMLElement>('h1');
}

export function syncTitleFromHeading() {
    setPageTitle(pageHeading()?.textContent);
}

export function focusPageHeading() {
    const target = pageHeading() ?? document.getElementById('main-content');
    if (!target) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
}

/** Même composant de page (onglets portés par l'URL, filtres) : le focus reste où il est. */
function samePage(to: RouteLocationNormalized, from: RouteLocationNormalized): boolean {
    const next = to.matched.at(-1)?.components?.default;
    return !!next && next === from.matched.at(-1)?.components?.default;
}

export function shouldMoveFocus(to: RouteLocationNormalized, from: RouteLocationNormalized): boolean {
    if (from.matched.length === 0) return false; // premier chargement : le lien d'évitement reste le premier arrêt
    if (to.hash || to.path === from.path) return false;
    return !samePage(to, from);
}

export function installRouteA11y(router: Router) {
    router.afterEach((to, from, failure) => {
        if (failure) return;
        const moveFocus = shouldMoveFocus(to, from);
        void nextTick(() => {
            syncTitleFromHeading();
            if (moveFocus) focusPageHeading();
        });
    });
}
