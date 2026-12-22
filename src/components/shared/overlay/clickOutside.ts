import type { DirectiveBinding, ObjectDirective } from 'vue';

/**
 * Directive « clic à côté » (sortie de Vuetify, phase 5) : reprise de `v-click-outside` de Vuetify 3.12.8 (licence MIT),
 * sans la prise en charge du Shadow DOM (inutilisé ici). L'appui et le relâchement doivent tous deux être dehors.
 */
export interface ClickOutsideValue {
    handler: (e: MouseEvent) => void;
    closeConditional?: (e: Event) => boolean;
    /** Éléments traités comme l'intérieur (l'élément qui ouvre la surcouche). */
    include?: () => (HTMLElement | undefined)[];
}

type Binding = DirectiveBinding<ClickOutsideValue>;

interface Listeners {
    onClick: (e: MouseEvent) => void;
    onMousedown: (e: MouseEvent) => void;
}

interface ClickOutsideElement extends HTMLElement {
    _clickOutside?: { lastMousedownWasOutside: boolean; listeners: Map<number, Listeners> };
}

const uidOf = (binding: Binding): number => (binding.instance as unknown as { $: { uid: number } }).$.uid;

const checkIsActive = (e: Event, binding: Binding): boolean => binding.value.closeConditional?.(e) ?? true;

function isOutside(e: MouseEvent, el: HTMLElement, binding: Binding): boolean {
    if (!checkIsActive(e, binding)) return false;
    const elements = [...(binding.value.include?.() ?? []), el];
    return !elements.some((element) => element?.contains(e.target as Node));
}

export const vClickOutside: ObjectDirective<ClickOutsideElement, ClickOutsideValue> = {
    mounted(el, binding) {
        const state = (el._clickOutside ??= { lastMousedownWasOutside: false, listeners: new Map() });
        const onClick = (e: MouseEvent): void => {
            if (!state.lastMousedownWasOutside || !isOutside(e, el, binding)) return;
            setTimeout(() => {
                if (checkIsActive(e, binding)) binding.value.handler(e);
            }, 0);
        };
        const onMousedown = (e: MouseEvent): void => {
            state.lastMousedownWasOutside = isOutside(e, el, binding);
        };
        document.addEventListener('click', onClick, true);
        document.addEventListener('mousedown', onMousedown, true);
        state.listeners.set(uidOf(binding), { onClick, onMousedown });
    },
    beforeUnmount(el, binding) {
        const listeners = el._clickOutside?.listeners.get(uidOf(binding));
        if (!listeners) return;
        document.removeEventListener('click', listeners.onClick, true);
        document.removeEventListener('mousedown', listeners.onMousedown, true);
        el._clickOutside?.listeners.delete(uidOf(binding));
    }
};
