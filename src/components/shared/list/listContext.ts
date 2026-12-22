import { inject, provide, shallowRef, useId, type Ref } from 'vue';

/**
 * Contexte de liste des composants maison (sortie de Vuetify, phase 3) : reprise de `createList` / `useList` de
 * Vuetify 3.12.8 (licence MIT), même clé d'injection (`Symbol.for('vuetify:list')`), donc partagé avec les listes de
 * Vuetify.
 */

export const LIST_KEY = Symbol.for('vuetify:list');

export interface ListContext {
    filterable: boolean;
    hasPrepend: Ref<boolean>;
    updateHasPrepend: (value: boolean) => void;
    trackingIndex: Ref<number>;
    navigationStrategy: Readonly<Ref<string>>;
    uid: string;
}

export function createList(
    options: { filterable?: boolean; trackingIndex?: Ref<number>; navigationStrategy?: Readonly<Ref<string>>; uid?: string } = {
        filterable: false
    }
): ListContext {
    const parent = inject<ListContext>(LIST_KEY, {
        filterable: false,
        hasPrepend: shallowRef(false),
        updateHasPrepend: () => null,
        trackingIndex: shallowRef(-1),
        navigationStrategy: shallowRef('focus'),
        uid: ''
    });
    const {
        filterable,
        trackingIndex = parent.trackingIndex,
        navigationStrategy = parent.navigationStrategy,
        uid = parent.uid || useId()
    } = options;
    const data: ListContext = {
        filterable: parent.filterable || !!filterable,
        hasPrepend: shallowRef(false),
        updateHasPrepend: (value) => {
            if (value) data.hasPrepend.value = value;
        },
        trackingIndex,
        navigationStrategy,
        uid
    };
    provide(LIST_KEY, data);
    return parent;
}

export function useList(): ListContext | null {
    return inject<ListContext | null>(LIST_KEY, null);
}

// --- Focus (utilitaires de Vuetify) -----------------------------------------------------------------------------------

export function focusableChildren(el: Element, filterByTabIndex = true): HTMLElement[] {
    const targets = [
        'button',
        '[href]',
        'input:not([type="hidden"])',
        'select',
        'textarea',
        'details:not(:has(> summary))',
        'details > summary',
        '[tabindex]',
        '[contenteditable]:not([contenteditable="false"])',
        'audio[controls]',
        'video[controls]'
    ]
        .map((s) => `${s}${filterByTabIndex ? ':not([tabindex="-1"])' : ''}:not([disabled], [inert])`)
        .join(', ');
    let elements: HTMLElement[];
    try {
        elements = [...el.querySelectorAll<HTMLElement>(targets)];
    } catch (err) {
        console.error(`[App] ${String(err)}`);
        return [];
    }
    return elements
        .filter((x) => !x.closest('[inert]'))
        .filter((x) => !!x.offsetParent || x.getClientRects().length > 0)
        .filter(
            (x) => !x.parentElement?.closest('details:not([open])') || (x.tagName === 'SUMMARY' && x.parentElement?.tagName === 'DETAILS')
        );
}

export function getNextElement(
    elements: HTMLElement[],
    location: 'next' | 'prev',
    condition: (el: HTMLElement) => boolean = () => true
): HTMLElement | undefined {
    let el: HTMLElement | undefined;
    let idx = elements.indexOf(document.activeElement as HTMLElement);
    const inc = location === 'next' ? 1 : -1;
    do {
        idx += inc;
        el = elements[idx];
    } while ((!el || el.offsetParent == null || !condition(el)) && idx < elements.length && idx >= 0);
    return el;
}

export function focusChild(el: Element, location?: 'next' | 'prev' | 'first' | 'last' | number, options?: FocusOptions): void {
    const focusable = focusableChildren(el);
    if (location == null) {
        if (el === document.activeElement || !el.contains(document.activeElement)) focusable[0]?.focus(options);
    } else if (location === 'first') {
        focusable[0]?.focus(options);
    } else if (location === 'last') {
        focusable[focusable.length - 1]?.focus(options);
    } else if (typeof location === 'number') {
        focusable[location]?.focus(options);
    } else {
        const next = getNextElement(focusable, location);
        if (next) next.focus();
        else focusChild(el, location === 'next' ? 'first' : 'last', options);
    }
}
