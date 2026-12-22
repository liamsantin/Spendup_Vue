import { computed, getCurrentInstance, nextTick, onScopeDispose, shallowRef, toRef, warn, watch, type Ref } from 'vue';
import type { Router } from 'vue-router';

/**
 * Petits outils des surcouches (sortie de Vuetify, phase 5) : reprise de `teleport`, `lazy`, `scopeId` et
 * `useBackButton` (`router`) de Vuetify 3.12.8 (licence MIT).
 */

/**
 * Conteneur `.v-overlay-container` où sont rendues les surcouches : fin de `<body>`, ou fin de l'élément donné.
 * `true` : rendu sur place.
 */
export function useTeleport(target: () => boolean | string | Element) {
    const teleportTarget = computed<HTMLElement | undefined>(() => {
        const wanted = target();
        if (wanted === true) return undefined;
        const targetElement = wanted === false ? document.body : typeof wanted === 'string' ? document.querySelector(wanted) : wanted;
        if (targetElement == null) {
            warn(`Surcouche : élément introuvable (${String(wanted)})`);
            return undefined;
        }
        let container = [...targetElement.children].find((el) => el.matches('.v-overlay-container')) as HTMLElement | undefined;
        if (!container) {
            container = document.createElement('div');
            container.className = 'v-overlay-container';
            targetElement.appendChild(container);
        }
        return container;
    });
    return { teleportTarget };
}

/** Contenu rendu à la première ouverture, puis retiré après la fermeture (sauf `eager`). */
export function useLazy(props: { eager: boolean }, active: Readonly<Ref<boolean>>) {
    const isBooted = shallowRef(false);
    const hasContent = toRef(() => isBooted.value || props.eager || active.value);
    watch(active, () => (isBooted.value = true));
    function onAfterLeave(): void {
        if (!props.eager) isBooted.value = false;
    }
    return { hasContent, onAfterLeave };
}

/** Identifiant `scoped` de la page, recopié sur ce qui est rendu hors de la racine du composant. */
export function useScopeId(): Record<string, string> | undefined {
    const scopeId = getCurrentInstance()?.vnode.scopeId;
    return scopeId ? { [scopeId]: '' } : undefined;
}

export function useRouter(): Router | undefined {
    return (getCurrentInstance()?.proxy as { $router?: Router } | null | undefined)?.$router;
}

let inTransition = false;

/** Retour arrière du navigateur ou du téléphone : `cb` peut rendre `false` pour rester sur la page. */
export function useBackButton(router: Router | undefined, cb: () => boolean | undefined): void {
    if (!router?.beforeEach) return;
    let popped = false;
    let removeBefore: (() => void) | undefined;
    let removeAfter: (() => void) | undefined;
    nextTick(() => {
        window.addEventListener('popstate', onPopstate);
        removeBefore = router.beforeEach(() => {
            if (inTransition) return popped ? cb() : undefined;
            inTransition = true;
            return new Promise((resolve) => {
                setTimeout(() => resolve(popped ? cb() : undefined));
            });
        });
        removeAfter = router.afterEach(() => {
            inTransition = false;
        });
    });
    onScopeDispose(() => {
        window.removeEventListener('popstate', onPopstate);
        removeBefore?.();
        removeAfter?.();
    });
    function onPopstate(e: PopStateEvent): void {
        if ((e.state as { replaced?: boolean } | null)?.replaced) return;
        popped = true;
        setTimeout(() => (popped = false));
    }
}
