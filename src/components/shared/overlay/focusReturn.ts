import { nextTick, watch, type Ref } from 'vue';
import { focusableChildren } from '@/components/shared/list/listContext';
import { modalAllowsFocus } from './focusTrap';

/**
 * Focus rendu à la fermeture (WCAG 2.4.3). Un menu ou un dialogue le rend à l'élément qui l'a ouvert quand il est resté
 * dedans ou s'est perdu (clic dans le vide, entrée retirée). Un focus déjà parti ailleurs y reste.
 */
export const focusReturnProps = { returnFocus: Boolean };

interface Overlay {
    isActive: Readonly<Ref<boolean>>;
    contentEl: Readonly<Ref<HTMLElement | undefined>>;
    activatorEl: Readonly<Ref<HTMLElement | undefined>>;
}

/** Contenu d'une surcouche → ce qui l'a ouverte : l'entrée d'un menu refermé n'existe plus, son bouton si. */
const openers = new WeakMap<Element, () => (HTMLElement | undefined)[]>();

/** L'élément, ou son premier champ s'il ne reçoit pas lui-même le focus (cadre d'un champ date). */
export function focusTarget(el: HTMLElement | null | undefined): HTMLElement | undefined {
    if (!el) return undefined;
    return el.tabIndex >= 0 || el.hasAttribute('tabindex') ? el : focusableChildren(el)[0];
}

/**
 * Donne le focus sans faire défiler la page ; s'il est déjà dans l'élément, il n'y bouge pas. Faux si l'élément ne le
 * prend pas (retiré, caché, désactivé, derrière une modale).
 */
export function giveFocus(el: HTMLElement | null | undefined): boolean {
    if (el?.contains(document.activeElement)) return true;
    const target = focusTarget(el);
    if (!target || !modalAllowsFocus(target)) return false;
    target.focus({ preventScroll: true });
    return document.activeElement === target;
}

/** Le contenu d'un menu reste caché (`visibility`) deux images au début de son entrée, et ne peut pas prendre le focus. */
export function whenVisible(find: () => HTMLElement | null | undefined, run: (el: HTMLElement) => void, frames = 10): void {
    const el = find();
    if (el && getComputedStyle(el).visibility !== 'hidden') run(el);
    else if (frames > 0) requestAnimationFrame(() => whenVisible(find, run, frames - 1));
}

export function useFocusReturn(props: { returnFocus: boolean }, { isActive, contentEl, activatorEl }: Overlay): void {
    let before: HTMLElement[] = [];
    const candidates = (): (HTMLElement | undefined)[] => [activatorEl.value, ...before];

    /** Élément qui a le focus, puis ce qui a ouvert la surcouche où il se trouve. */
    function remember(): void {
        const active = document.activeElement as HTMLElement | null;
        before = active && active !== document.body ? [active] : [];
        const content = active?.closest('.app-overlay__content');
        for (const el of (content && openers.get(content)?.()) || []) if (el) before.push(el);
    }

    watch(
        isActive,
        async (val, wasActive) => {
            if (!props.returnFocus) return;
            if (val) remember();
            if (val || !wasActive) return;
            await nextTick();
            const active = document.activeElement;
            if (isActive.value || (active && active !== document.body && !contentEl.value?.contains(active))) return;
            candidates().some(giveFocus);
        },
        { immediate: true, flush: 'sync' }
    );
    watch(
        contentEl,
        (el) => {
            if (el) openers.set(el, candidates);
        },
        { flush: 'post' }
    );
}
