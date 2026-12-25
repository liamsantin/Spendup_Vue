import { onScopeDispose, toRef, watch, type Ref } from 'vue';
import { focusableChildren } from '@/components/shared/list/listContext';

/**
 * Focus des surcouches : reprise de `composables/focusTrap` de Vuetify 3.12.8 (licence MIT).
 * - `retainFocus` (dialogues) : Tab tourne dans la surcouche.
 * - `captureFocus` (menus, dialogues) : le premier focus qui sort de la surcouche y revient.
 */
export const focusTrapProps = { retainFocus: Boolean, captureFocus: Boolean };

interface Trap {
    isActive: Readonly<Ref<boolean>>;
    contentEl: Readonly<Ref<HTMLElement | undefined>>;
}

const registry = new Map<symbol, Trap>();
let subscribers = 0;

/** Liste (`app-list`) : un seul arrêt de tabulation, ses éléments se parcourent aux flèches. */
const isListAround = (el: HTMLElement, active: Element): boolean => el.classList.contains('app-list') && el.contains(active);

function onKeydown(e: KeyboardEvent): void {
    const active = document.activeElement;
    if (e.key !== 'Tab' || !active) return;
    const traps = [...registry.values()]
        .filter(({ isActive, contentEl }) => isActive.value && contentEl.value?.contains(active))
        .map((trap) => trap.contentEl.value);
    let closestTrap: HTMLElement | undefined;
    let parent = active.parentElement;
    while (parent) {
        if (traps.includes(parent)) {
            closestTrap = parent;
            break;
        }
        parent = parent.parentElement;
    }
    if (!closestTrap) return;
    const focusable = focusableChildren(closestTrap).filter((x) => x.tabIndex >= 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (focusable.length === 1 && isListAround(first, active)) {
        e.preventDefault();
        return;
    }
    if (e.shiftKey && (active === first || isListAround(first, active))) {
        e.preventDefault();
        last.focus();
    }
    if (!e.shiftKey && (active === last || isListAround(last, active))) {
        e.preventDefault();
        first.focus();
    }
}

/** Vrai si `el` n'est pas derrière une modale ouverte : la plus haute doit le contenir. */
export function modalAllowsFocus(el: Element): boolean {
    let top: HTMLElement | undefined;
    let topLevel = -Infinity;
    for (const { isActive, contentEl } of registry.values()) {
        const content = contentEl.value;
        if (!isActive.value || !content) continue;
        const level = Number(content.closest<HTMLElement>('.app-overlay')?.style.zIndex || 0);
        if (level > topLevel) [top, topLevel] = [content, level];
    }
    if (!top || top.contains(el)) return true;
    // Menu ouvert depuis la modale : rendu à côté d'elle, au-dessus.
    return Number(el.closest<HTMLElement>('.app-overlay')?.style.zIndex || 0) > topLevel;
}

export function useFocusTrap(
    props: { retainFocus: boolean; captureFocus: boolean },
    { isActive, localTop, contentEl }: Trap & { localTop: Readonly<Ref<boolean>> }
): void {
    const trapId = Symbol('trap');
    let suppressed = false;
    let suppressionTimeout = -1;

    function onPointerdown(): void {
        suppressed = true;
        suppressionTimeout = window.setTimeout(() => (suppressed = false), 100);
    }

    async function captureOnFocus(e: FocusEvent): Promise<void> {
        const before = e.relatedTarget;
        const after = e.target as Node | null;
        document.removeEventListener('pointerdown', onPointerdown);
        document.removeEventListener('keydown', captureOnKeydown);
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const content = contentEl.value;
        if (
            isActive.value &&
            !suppressed &&
            before !== after &&
            content &&
            // Pas de sous-menu ni d'autre surcouche ouverte par-dessus.
            localTop.value &&
            after !== document &&
            !content.contains(after)
        ) {
            focusableChildren(content)[0]?.focus();
        }
    }

    function captureOnKeydown(e: KeyboardEvent): void {
        if (e.key !== 'Tab') return;
        document.removeEventListener('keydown', captureOnKeydown);
        const content = contentEl.value;
        if (!isActive.value || !content || !e.target || content.contains(e.target as Node)) return;
        const all = focusableChildren(document.documentElement);
        if ((e.shiftKey && e.target === all[0]) || (!e.shiftKey && e.target === all[all.length - 1])) {
            const first = focusableChildren(content)[0];
            if (first) {
                e.preventDefault();
                first.focus();
            }
        }
    }

    function stopCapture(): void {
        document.removeEventListener('pointerdown', onPointerdown);
        document.removeEventListener('focusin', captureOnFocus);
        document.removeEventListener('keydown', captureOnKeydown);
    }

    watch(
        () => props.retainFocus,
        (val) => {
            if (val) registry.set(trapId, { isActive, contentEl });
            else registry.delete(trapId);
        },
        { immediate: true }
    );
    watch(
        toRef(() => isActive.value && props.captureFocus),
        (val) => {
            if (val) {
                document.addEventListener('pointerdown', onPointerdown);
                document.addEventListener('focusin', captureOnFocus, { once: true });
                document.addEventListener('keydown', captureOnKeydown);
            } else {
                stopCapture();
            }
        },
        { immediate: true }
    );
    if (subscribers++ < 1) document.addEventListener('keydown', onKeydown);

    onScopeDispose(() => {
        registry.delete(trapId);
        clearTimeout(suppressionTimeout);
        stopCapture();
        if (--subscribers < 1) document.removeEventListener('keydown', onKeydown);
    });
}
