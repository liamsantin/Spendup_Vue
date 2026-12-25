import { computed, shallowRef, toRef, useId, watch, type ComponentPublicInstance, type PropType, type Ref } from 'vue';
import { IconValueProp, type IconValue } from '@/components/shared/icon/iconComponents';
import { outerLabel } from '@/components/shared/kit/inputHelpers';
import { focusableChildren } from '@/components/shared/list/listContext';
import { listItemsProps, type ListItem } from './listItems';

/**
 * Comportements communs de la liste de choix et de l'autocomplétion : reprise de
 * `makeSelectProps`, `useScrolling`, `useFocusRepair`, `useFocusGroups` et `useMenuActivator` de Vuetify 3.12.8
 * (licence MIT).
 */
export const selectProps = {
    chips: Boolean,
    closableChips: Boolean,
    eager: Boolean,
    hideNoData: Boolean,
    hideSelected: Boolean,
    listProps: Object as PropType<Record<string, unknown>>,
    menu: Boolean,
    menuIcon: { type: IconValueProp, default: '$dropdown' as IconValue },
    menuProps: Object as PropType<Record<string, unknown> & { activatorProps?: Record<string, unknown>; contentClass?: unknown }>,
    multiple: Boolean,
    noDataText: { type: String, default: '$ui.noDataText' },
    openOnClear: Boolean,
    itemColor: String,
    noAutoScroll: Boolean,
    closeText: { type: String, default: '$ui.close' },
    openText: { type: String, default: '$ui.open' },
    ...listItemsProps
};

/** Champ texte intérieur, vu par sa référence (voir `forwardRefs`). */
export interface TextFieldRef {
    $el: HTMLElement;
    controlRef?: HTMLElement;
    fieldIconColor?: string;
    selectionStart?: number | null;
    value: string;
    focus: (options?: FocusOptions) => void;
    setSelectionRange: (start: number | null, end: number | null) => void;
}

export interface ListRef {
    $el: HTMLElement;
    focus: (location?: 'next' | 'prev' | 'first' | 'last' | number, options?: FocusOptions & { focusVisible?: boolean }) => void;
}

export interface MenuRef {
    contentEl?: HTMLElement;
    ΨopenChildren?: Set<unknown>;
}

export interface VirtualScrollRef {
    calculateVisibleItems: () => void;
    scrollToIndex: (index: number) => void;
}

export type SelectModel = Ref<ListItem[]> & { readonly externalValue: unknown };

export function isPrintable(e: KeyboardEvent): boolean {
    return e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
}

/** Le menu s'accroche au cadre du champ, mais c'est le champ qui porte le rôle et l'état de la liste : rien sur le cadre. */
export const FRAME_ACTIVATOR_PROPS = { 'aria-haspopup': undefined, 'aria-expanded': undefined, 'aria-controls': undefined };

/** Identifiant du menu et attributs ARIA du champ qui l'ouvre. */
export function useMenuActivator(isOpen: Ref<boolean>) {
    const uid = useId();
    const menuId = computed(() => `menu-${uid}`);
    return { menuId, ariaExpanded: toRef(() => isOpen.value), ariaControls: toRef(() => menuId.value) };
}

/** Nom de la liste : le libellé du champ, sinon celui que l'écran écrit hors du champ (relevé à l'ouverture). */
export function useListLabel(props: { label?: string }, isOpen: Ref<boolean>, field: Ref<TextFieldRef | undefined>) {
    const outer = shallowRef<string>();
    watch(isOpen, (open) => {
        if (open && !props.label) outer.value = outerLabel(field.value?.$el.querySelector('input'));
    });
    return (id: string) => (props.label ? { 'aria-labelledby': `${id}-label` } : { 'aria-label': outer.value });
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Pages haut et bas, début et fin : attend la fin du défilement, puis donne le focus au premier élément visible. */
export function useScrolling(listRef: Ref<ListRef | undefined>, textFieldRef: Ref<TextFieldRef | undefined>) {
    const isScrolling = shallowRef(false);
    let scrollTimeout = -1;
    function onScrollPassive() {
        cancelAnimationFrame(scrollTimeout);
        isScrolling.value = true;
        scrollTimeout = requestAnimationFrame(() => {
            scrollTimeout = requestAnimationFrame(() => {
                isScrolling.value = false;
            });
        });
    }
    async function finishScrolling() {
        await nextFrame();
        await nextFrame();
        await nextFrame();
        if (!isScrolling.value) return;
        await new Promise<void>((resolve) => {
            const stop = watch(isScrolling, () => {
                stop();
                resolve();
            });
        });
    }
    async function onKeydown(e: KeyboardEvent) {
        if (e.key === 'Tab') textFieldRef.value?.focus();
        if (!['PageDown', 'PageUp', 'Home', 'End'].includes(e.key)) return;
        const el = listRef.value?.$el;
        if (!el) return;
        if (e.key === 'Home' || e.key === 'End') {
            el.scrollTo({ top: e.key === 'Home' ? 0 : el.scrollHeight, behavior: 'smooth' });
        }
        await finishScrolling();
        const children = [...el.querySelectorAll<HTMLElement>(':scope > :not(.app-virtual-scroll__spacer)')];
        if (e.key === 'PageDown' || e.key === 'Home') {
            const top = el.getBoundingClientRect().top;
            children.find((child) => child.getBoundingClientRect().top >= top)?.focus();
        } else {
            const bottom = el.getBoundingClientRect().bottom;
            children
                .reverse()
                .find((child) => child.getBoundingClientRect().bottom <= bottom)
                ?.focus();
        }
    }
    return { onScrollPassive, onKeydown };
}

/** L'élément qui avait le focus a disparu (liste filtrée) : le focus revient dans le menu, sinon dans le champ. */
export function useFocusRepair(active: Ref<boolean>, content: () => HTMLElement | undefined, fallback: () => HTMLElement | undefined) {
    return function repairOrphanedFocus(e: FocusEvent): boolean {
        if (e.relatedTarget || document.activeElement !== document.body || !active.value) return false;
        requestAnimationFrame(() => {
            if (!active.value) return;
            const el = content();
            const target = (el && focusableChildren(el)[0]) ?? fallback();
            target?.focus({ preventScroll: true });
        });
        return true;
    };
}

type FocusGroup =
    | { type: 'element'; contentRef: Ref<HTMLElement | undefined> }
    | { type: 'list'; contentRef: Ref<ListRef | undefined>; displayItemsCount: () => number };

/** Tabulation entre l'en-tête du menu, la liste et le pied du menu. */
export function useFocusGroups({ groups, onLeave }: { groups: FocusGroup[]; onLeave: () => void }) {
    const contentOf = (group: FocusGroup): HTMLElement | undefined =>
        group.type === 'list' ? (group.contentRef.value as unknown as ComponentPublicInstance | undefined)?.$el : group.contentRef.value;

    function onTabKeydown(e: KeyboardEvent) {
        const target = e.target as HTMLElement;
        const isForward = !e.shiftKey;
        const children = groups.map((group) => {
            const content = contentOf(group);
            return content ? focusableChildren(content) : [];
        });
        const currentIndex = groups.findIndex((group) => contentOf(group)?.contains(target));
        // La liste gère son propre focus : on peut toujours la quitter. Ailleurs, il faut être au bord.
        const isAtEdge =
            groups[currentIndex]!.type === 'list' ||
            (isForward ? children[currentIndex]!.at(-1) === target : children[currentIndex]!.at(0) === target);
        if (!isAtEdge) return;
        const nextIndex = findNextGroup(children, currentIndex, isForward ? 1 : -1);
        if (nextIndex === null) {
            onLeave();
            return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        const nextGroup = groups[nextIndex]!;
        if (nextGroup.type === 'list' && nextGroup.displayItemsCount() > 0) nextGroup.contentRef.value?.focus(0);
        else children[nextIndex]!.at(isForward ? 0 : -1)!.focus();
    }
    function findNextGroup(children: HTMLElement[][], currentIndex: number, step: number): number | null {
        for (let i = currentIndex + step; i >= 0 && i < groups.length; i += step) {
            const group = groups[i]!;
            if (children[i]!.length > 0 || (group.type === 'list' && group.displayItemsCount() > 0)) return i;
        }
        return null;
    }
    return { onTabKeydown };
}
