import { effectScope, onScopeDispose, watchEffect, type EffectScope, type PropType, type Ref } from 'vue';
import { getScrollParents, hasScrollbar } from '@/components/shared/kit/scrollParent';
import { convertToUnit } from '@/components/shared/kit/styling';
import type { OverlayTarget } from './activator';

/**
 * Défilement de la page sous une surcouche ouverte (sortie de Vuetify, phase 5) : reprise de `scrollStrategies` et
 * `requestNewFrame` de Vuetify 3.12.8 (licence MIT).
 * - `block` (dialogues) : la page ne défile plus ; sa position est gardée puis rendue.
 * - `reposition` (menus, infobulles) : la surcouche suit l'élément qui l'ouvre.
 * - `close` : le défilement ferme la surcouche. `none` : rien.
 */
export type ScrollStrategy = 'none' | 'close' | 'block' | 'reposition';

export const scrollStrategyProps = {
    scrollStrategy: {
        type: String as PropType<ScrollStrategy>,
        default: 'block',
        validator: (val: unknown) => ['none', 'close', 'block', 'reposition'].includes(val as string)
    }
};

interface ScrollData {
    root: Readonly<Ref<HTMLElement | undefined>>;
    contentEl: Readonly<Ref<HTMLElement | undefined>>;
    target: Readonly<Ref<OverlayTarget | undefined>>;
    isActive: Ref<boolean>;
    updateLocation: Readonly<Ref<(() => void) | undefined>>;
}

export function useScrollStrategies(props: { scrollStrategy: ScrollStrategy; contained: boolean }, data: ScrollData): void {
    let scope: EffectScope | undefined;
    watchEffect(async () => {
        scope?.stop();
        const strategy = data.isActive.value ? props.scrollStrategy : 'none';
        if (strategy === 'none') return;
        const current = effectScope();
        scope = current;
        await new Promise((resolve) => setTimeout(resolve));
        if (!current.active) return;
        current.run(() => {
            if (strategy === 'close') closeOnScroll(data);
            else if (strategy === 'block') blockScroll(data, props.contained);
            else repositionOnScroll(data, current);
        });
    });
    onScopeDispose(() => scope?.stop());
}

function getTargetEl(target: OverlayTarget | undefined, contentEl: HTMLElement | undefined): Element | undefined {
    return Array.isArray(target) ? document.elementsFromPoint(...target).find((el) => !contentEl?.contains(el)) : (target ?? contentEl);
}

function bindScroll(el: Element | undefined, onScroll: () => void): void {
    const scrollElements = [document, ...getScrollParents(el)];
    scrollElements.forEach((element) => element.addEventListener('scroll', onScroll, { passive: true }));
    onScopeDispose(() => scrollElements.forEach((element) => element.removeEventListener('scroll', onScroll)));
}

function closeOnScroll({ target, contentEl, isActive }: ScrollData): void {
    bindScroll(getTargetEl(target.value, contentEl.value), () => (isActive.value = false));
}

function blockScroll({ root, target, contentEl }: ScrollData, contained: boolean): void {
    const offsetParent = root.value?.offsetParent;
    const stopAt = contained ? offsetParent : undefined;
    const targetEl = getTargetEl(target.value, contentEl.value);
    const scrollElements = [...new Set([...getScrollParents(targetEl, stopAt), ...getScrollParents(contentEl.value, stopAt)])].filter(
        (el) => !el.classList.contains('v-overlay-scroll-blocked')
    );
    const scrollbarWidth = window.innerWidth - document.documentElement.offsetWidth;
    const isPageScrollable = hasScrollbar(offsetParent || document.documentElement);
    if (isPageScrollable) root.value?.classList.add('v-overlay--scroll-blocked');
    scrollElements.forEach((el) => {
        el.style.setProperty('--v-body-scroll-x', convertToUnit(-el.scrollLeft)!);
        el.style.setProperty('--v-body-scroll-y', convertToUnit(-el.scrollTop)!);
        if (el !== document.documentElement) el.style.setProperty('--v-scrollbar-offset', convertToUnit(scrollbarWidth)!);
        el.classList.add('v-overlay-scroll-blocked');
    });
    onScopeDispose(() => {
        scrollElements.forEach((el) => {
            const x = parseFloat(el.style.getPropertyValue('--v-body-scroll-x'));
            const y = parseFloat(el.style.getPropertyValue('--v-body-scroll-y'));
            const scrollBehavior = el.style.scrollBehavior;
            el.style.scrollBehavior = 'auto';
            el.style.removeProperty('--v-body-scroll-x');
            el.style.removeProperty('--v-body-scroll-y');
            el.style.removeProperty('--v-scrollbar-offset');
            el.classList.remove('v-overlay-scroll-blocked');
            el.scrollLeft = -x;
            el.scrollTop = -y;
            el.style.scrollBehavior = scrollBehavior;
        });
        if (isPageScrollable) root.value?.classList.remove('v-overlay--scroll-blocked');
    });
}

function repositionOnScroll({ target, contentEl, updateLocation }: ScrollData, scope: EffectScope): void {
    let slow = false;
    let raf = -1;
    let ric = -1;
    function update(): void {
        requestNewFrame(() => {
            const start = performance.now();
            updateLocation.value?.();
            slow = (performance.now() - start) / (1000 / 60) > 2;
        });
    }
    function start(): void {
        scope.run(() => {
            bindScroll(getTargetEl(target.value, contentEl.value), () => {
                if (!slow) {
                    update();
                    return;
                }
                // Calcul trop lent : attendre deux images sans défilement.
                cancelAnimationFrame(raf);
                raf = requestAnimationFrame(() => {
                    raf = requestAnimationFrame(update);
                });
            });
        });
    }
    // Safari n'a pas `requestIdleCallback`.
    if (typeof requestIdleCallback === 'undefined') start();
    else ric = requestIdleCallback(start);
    onScopeDispose(() => {
        if (typeof cancelIdleCallback !== 'undefined') cancelIdleCallback(ric);
        cancelAnimationFrame(raf);
    });
}

// --- Une tâche lourde par image ---------------------------------------------------------------------------------------

let clean = true;
let frame = -1;
const frames: (() => void)[] = [];

function runFrames(): void {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
        frames.shift()?.();
        if (frames.length) runFrames();
        else clean = true;
    });
}

function requestNewFrame(cb: () => void): void {
    if (!clean || frames.length) {
        frames.push(cb);
    } else {
        clean = false;
        cb();
    }
    runFrames();
}
