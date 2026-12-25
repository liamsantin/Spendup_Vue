import { computed, getCurrentInstance, onScopeDispose, shallowRef, toRef, warn, watch, type Ref } from 'vue';
import type { Router } from 'vue-router';

/**
 * Petits outils des surcouches : reprise de `teleport`, `lazy` et `scopeId` de Vuetify 3.12.8 (licence MIT), et le
 * retour arrière.
 */

/**
 * Conteneur `.app-overlay-container` où sont rendues les surcouches : fin de `<body>`, ou fin de l'élément donné.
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
        let container = [...targetElement.children].find((el) => el.matches('.app-overlay-container')) as HTMLElement | undefined;
        if (!container) {
            container = document.createElement('div');
            container.className = 'app-overlay-container';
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

/**
 * Retour arrière (ou avance) du navigateur ou du téléphone : `cb` peut rendre `false` pour rester sur la page.
 *
 * L'adresse a alors déjà changé quand les gardes s'exécutent ; pour un lien, elle ne change qu'à la fin. Le repère vaut pour
 * toute entrée de l'historique, même derrière une garde asynchrone (session).
 */
export function useBackButton(router: Router | undefined, cb: () => boolean | undefined): void {
    const history = router?.options?.history;
    if (!router?.beforeEach || !history) return;
    onScopeDispose(router.beforeEach((to) => (history.location === to.fullPath ? cb() : undefined)));
}
