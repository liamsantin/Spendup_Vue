import {
    computed,
    effectScope,
    getCurrentInstance,
    inject,
    mergeProps,
    nextTick,
    onScopeDispose,
    ref,
    shallowRef,
    watch,
    watchEffect,
    type ComponentInternalInstance,
    type ComponentPublicInstance,
    type EffectScope,
    type PropType,
    type Ref
} from 'vue';
import { matchesSelector } from '@/components/shared/kit/inputHelpers';

/**
 * Élément qui ouvre une surcouche (sortie de Vuetify, phase 5) : reprise de `useActivator`, `useDelay`, `bindProps` et
 * `templateRef` de Vuetify 3.12.8 (licence MIT). L'élément vient du slot `activator` (`v-bind="props"`), de la prop
 * `activator` (`parent`, sélecteur, élément, composant) ou, pour le placement seul, de la prop `target`.
 */
export const MENU_KEY = Symbol.for('vuetify:v-menu');

export interface MenuProvide {
    register: () => void;
    unregister: () => void;
    closeParents: (e?: MouseEvent) => void;
}

/** `parent`, sélecteur CSS, élément ou composant. */
export type ElementSelector = string | Element | ComponentPublicInstance;
/** Élément ou point de l'écran sur lequel se place la surcouche. */
export type OverlayTarget = HTMLElement | [x: number, y: number];

export const activatorProps = {
    target: [String, Object] as PropType<ElementSelector | [x: number, y: number]>,
    activator: [String, Object] as PropType<ElementSelector>,
    activatorProps: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
    openOnClick: { type: Boolean, default: undefined },
    openOnHover: Boolean,
    openOnFocus: { type: Boolean, default: undefined },
    closeOnContentClick: Boolean,
    closeDelay: [Number, String],
    openDelay: [Number, String]
};

interface ActivatorProps {
    target?: ElementSelector | [x: number, y: number];
    activator?: ElementSelector;
    activatorProps: Record<string, unknown>;
    openOnClick?: boolean;
    openOnHover: boolean;
    openOnFocus?: boolean;
    closeOnContentClick: boolean;
    closeDelay?: number | string;
    openDelay?: number | string;
}

// --- Références -------------------------------------------------------------------------------------------------------

type RefTarget = Element | ComponentPublicInstance | null | undefined;

/** Référence de modèle utilisable comme fonction (`ref` dans un `v-bind`) ; `el` donne l'élément d'un composant. */
export interface TemplateRef {
    (target: RefTarget): void;
    value: RefTarget;
    readonly el: HTMLElement | undefined;
}

function refElement(target: RefTarget): HTMLElement | undefined {
    if (!target || !('$el' in target)) return (target ?? undefined) as HTMLElement | undefined;
    const el = target.$el as Node | null;
    // Composant à plusieurs racines : son premier élément.
    return (el?.nodeType === Node.TEXT_NODE ? (el as Text).nextElementSibling : el) as HTMLElement | undefined;
}

export function templateRef(): TemplateRef {
    const el = shallowRef<RefTarget>();
    const fn = (target: RefTarget): void => {
        el.value = target;
    };
    Object.defineProperty(fn, 'value', { enumerable: true, get: () => el.value, set: (val: RefTarget) => (el.value = val) });
    Object.defineProperty(fn, 'el', { enumerable: true, get: () => refElement(el.value) });
    return fn as TemplateRef;
}

// --- Écouteurs posés sur un élément hors du rendu (prop `activator`) --------------------------------------------------

const boundListeners = new WeakMap<Element, Set<[name: string, fn: EventListener]>>();
const isOn = (key: string): boolean => /^on[^a-z]/.test(key);
const eventName = (key: string): string => key.charAt(2).toLowerCase() + key.slice(3);

function removeListeners(el: Element, name: string): void {
    const listeners = boundListeners.get(el);
    listeners?.forEach((entry) => {
        if (entry[0] !== name) return;
        el.removeEventListener(name, entry[1]);
        listeners.delete(entry);
    });
}

function bindProps(el: Element, props: Record<string, unknown>): void {
    for (const key of Object.keys(props)) {
        const value = props[key];
        if (!isOn(key)) {
            if (value == null) el.removeAttribute(key);
            else el.setAttribute(key, String(value));
            continue;
        }
        const name = eventName(key);
        if (value == null) {
            removeListeners(el, name);
            continue;
        }
        const listeners = boundListeners.get(el) ?? new Set();
        if ([...listeners].some(([boundName, fn]) => boundName === name && fn === value)) continue;
        el.addEventListener(name, value as EventListener);
        listeners.add([name, value as EventListener]);
        boundListeners.set(el, listeners);
    }
}

function unbindProps(el: Element, props: Record<string, unknown>): void {
    for (const key of Object.keys(props)) {
        if (isOn(key)) removeListeners(el, eventName(key));
        else el.removeAttribute(key);
    }
}

// --- Délais d'ouverture et de fermeture -------------------------------------------------------------------------------

function defer(timeout: number, cb: () => void): () => void {
    if (timeout === 0) {
        cb();
        return () => {};
    }
    const id = window.setTimeout(cb, timeout);
    return () => window.clearTimeout(id);
}

function useDelay(props: { openDelay?: number | string; closeDelay?: number | string }, cb: (isOpening: boolean) => void) {
    let clearDelay = (): void => {};
    function runDelay(isOpening: boolean, minDelay = 0): void {
        clearDelay();
        const delay = isOpening ? props.openDelay : props.closeDelay;
        clearDelay = defer(Math.max(minDelay, Number(delay ?? 0)), () => cb(isOpening));
    }
    return { runOpenDelay: () => runDelay(true), runCloseDelay: (minDelay?: number) => runDelay(false, minDelay) };
}

// --- Activateur -------------------------------------------------------------------------------------------------------

function getTarget(
    selector: ElementSelector | [x: number, y: number] | undefined,
    vm: ComponentInternalInstance
): HTMLElement | [x: number, y: number] | undefined {
    if (!selector) return undefined;
    if (selector === 'parent') {
        let el = (vm.proxy?.$el as Node | undefined)?.parentNode as HTMLElement | null | undefined;
        while (el?.hasAttribute('data-no-activator')) el = el.parentNode as HTMLElement | null;
        return el ?? undefined;
    }
    if (typeof selector === 'string') return document.querySelector<HTMLElement>(selector) ?? undefined;
    if ('$el' in selector) return selector.$el as HTMLElement;
    return selector as HTMLElement | [x: number, y: number];
}

export function useActivator(
    props: ActivatorProps,
    {
        isActive,
        isTop,
        contentEl
    }: { isActive: Ref<boolean>; isTop: Readonly<Ref<boolean>>; contentEl: Readonly<Ref<HTMLElement | undefined>> }
) {
    const instance = getCurrentInstance();
    if (!instance) throw new Error('[App] useActivator hors d’un setup');
    const vm: ComponentInternalInstance = instance;
    const menu = inject<MenuProvide | null>(MENU_KEY, null);
    const activatorEl = ref<HTMLElement>();
    let isHovered = false;
    let isFocused = false;
    let firstEnter = true;
    const openOnFocus = computed(() => props.openOnFocus || (props.openOnFocus == null && props.openOnHover));
    const openOnClick = computed(() => props.openOnClick || (props.openOnClick == null && !props.openOnHover && !openOnFocus.value));
    const { runOpenDelay, runCloseDelay } = useDelay(props, (value) => {
        const wanted = (props.openOnHover && isHovered) || (openOnFocus.value && isFocused);
        if (value === wanted && !(props.openOnHover && isActive.value && !isTop.value)) {
            if (isActive.value !== value) firstEnter = true;
            isActive.value = value;
        }
    });

    const cursorTarget = ref<[x: number, y: number]>();
    const setActivator = (e: Event): void => {
        activatorEl.value = (e.currentTarget || e.target) as HTMLElement;
    };
    const onEnter = (): void => {
        isHovered = true;
        runOpenDelay();
    };
    const onLeave = (): void => {
        isHovered = false;
        runCloseDelay();
    };
    const availableEvents = {
        onClick: (e: MouseEvent) => {
            e.stopPropagation();
            setActivator(e);
            if (!isActive.value) cursorTarget.value = [e.clientX, e.clientY];
            isActive.value = !isActive.value;
        },
        onMouseenter: (e: MouseEvent) => {
            setActivator(e);
            onEnter();
        },
        onMouseleave: onLeave,
        onFocus: (e: FocusEvent) => {
            if (matchesSelector(e.target as Element, ':focus-visible') === false) return;
            isFocused = true;
            e.stopPropagation();
            setActivator(e);
            runOpenDelay();
        },
        onBlur: (e: FocusEvent) => {
            isFocused = false;
            e.stopPropagation();
            runCloseDelay(1);
        }
    };
    const activatorEvents = computed(() => {
        const events: Partial<typeof availableEvents> = {};
        if (openOnClick.value) events.onClick = availableEvents.onClick;
        if (props.openOnHover) {
            events.onMouseenter = availableEvents.onMouseenter;
            events.onMouseleave = availableEvents.onMouseleave;
        }
        if (openOnFocus.value) {
            events.onFocus = availableEvents.onFocus;
            events.onBlur = availableEvents.onBlur;
        }
        return events as Record<string, unknown>;
    });
    const contentEvents = computed(() => {
        const events: Record<string, unknown> = {};
        if (props.openOnHover) {
            events.onMouseenter = onEnter;
            events.onMouseleave = onLeave;
        }
        if (openOnFocus.value) {
            events.onFocusin = (e: FocusEvent) => {
                if (!(e.target as Element).matches(':focus-visible')) return;
                isFocused = true;
                runOpenDelay();
            };
            events.onFocusout = () => {
                isFocused = false;
                runCloseDelay(1);
            };
        }
        if (props.closeOnContentClick) {
            events.onClick = () => {
                isActive.value = false;
                menu?.closeParents();
            };
        }
        return events;
    });
    const scrimEvents = computed(() => {
        const events: Record<string, unknown> = {};
        if (props.openOnHover) {
            events.onMouseenter = () => {
                if (!firstEnter) return;
                firstEnter = false;
                onEnter();
            };
            events.onMouseleave = onLeave;
        }
        return events;
    });

    // La surcouche posée par-dessus vient de se fermer : celle-ci se ferme aussi si plus rien ne la retient.
    watch(isTop, (val) => {
        const unhovered = props.openOnHover && !isHovered && (!openOnFocus.value || !isFocused);
        const unfocused = openOnFocus.value && !isFocused && (!props.openOnHover || !isHovered);
        if (val && (unhovered || unfocused) && !contentEl.value?.contains(document.activeElement)) runCloseDelay();
    });
    watch(
        isActive,
        (val) => {
            if (!val) setTimeout(() => (cursorTarget.value = undefined));
        },
        { flush: 'post' }
    );

    const activatorRef = templateRef();
    watchEffect(() => {
        if (!activatorRef.value) return;
        nextTick(() => {
            activatorEl.value = activatorRef.el;
        });
    });
    const targetRef = templateRef();
    const target = computed<OverlayTarget | undefined>(() => {
        if (props.target === 'cursor' && cursorTarget.value) return cursorTarget.value;
        if (targetRef.value) return targetRef.el;
        return getTarget(props.target, vm) || activatorEl.value;
    });

    let scope: EffectScope | undefined;
    watch(
        () => !!props.activator,
        (val) => {
            if (val) {
                scope = effectScope();
                scope.run(() => bindActivator(props, vm, activatorEl, activatorEvents));
            } else {
                scope?.stop();
            }
        },
        { flush: 'post', immediate: true }
    );
    onScopeDispose(() => scope?.stop());

    return { activatorEl, activatorRef, target, targetRef, activatorEvents, contentEvents, scrimEvents };
}

/** Prop `activator` : écouteurs et attributs posés directement sur l'élément désigné. */
function bindActivator(
    props: ActivatorProps,
    vm: ComponentInternalInstance,
    activatorEl: Ref<HTMLElement | undefined>,
    activatorEvents: Readonly<Ref<Record<string, unknown>>>
): void {
    function getActivator(selector = props.activator): HTMLElement | undefined {
        const activator = getTarget(selector, vm) as HTMLElement | undefined;
        activatorEl.value = activator?.nodeType === Node.ELEMENT_NODE ? activator : undefined;
        return activatorEl.value;
    }
    function bind(): void {
        const el = getActivator();
        if (el) bindProps(el, mergeProps(activatorEvents.value, props.activatorProps));
    }
    function unbind(el = getActivator()): void {
        if (el) unbindProps(el, mergeProps(activatorEvents.value, props.activatorProps));
    }
    watch(
        () => props.activator,
        (val, oldVal) => {
            if (oldVal && val !== oldVal) {
                const activator = getActivator(oldVal);
                if (activator) unbind(activator);
            }
            if (val) nextTick(() => bind());
        },
        { immediate: true }
    );
    watch(() => props.activatorProps, bind);
    onScopeDispose(() => unbind());
}
