import {
    computed,
    effectScope,
    getCurrentInstance,
    onBeforeUnmount,
    onScopeDispose,
    readonly,
    ref,
    shallowRef,
    toRaw,
    watch,
    type ComponentPublicInstance,
    type DirectiveBinding,
    type EffectScope,
    type ObjectDirective,
    type Ref,
    type WatchSource
} from 'vue';
import { toKebabCase } from './defaults';

/**
 * Utilitaires de comportement des composants maison (sortie de Vuetify, phase 3) : reprise de Vuetify 3.12.8
 * (licence MIT) — `useIntersectionObserver`, `useResizeObserver`, `useToggleScope`, `useProxiedModel`, la directive
 * `v-intersect`, `clamp` et `PREFERS_REDUCED_MOTION`.
 */

const IN_BROWSER = typeof window !== 'undefined';
const SUPPORTS_INTERSECTION = IN_BROWSER && 'IntersectionObserver' in window;
const SUPPORTS_MATCH_MEDIA = IN_BROWSER && 'matchMedia' in window && typeof window.matchMedia === 'function';

export const PREFERS_REDUCED_MOTION = (): boolean => SUPPORTS_MATCH_MEDIA && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function clamp(value: number, min = 0, max = 1): number {
    return Math.max(min, Math.min(max, value));
}

export function useIntersectionObserver(callback?: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    const intersectionRef = ref<HTMLElement>();
    const isIntersecting = shallowRef(false);
    if (SUPPORTS_INTERSECTION) {
        const observer = new IntersectionObserver((entries) => {
            callback?.(entries, observer);
            isIntersecting.value = !!entries.find((entry) => entry.isIntersecting);
        }, options);
        onScopeDispose(() => {
            observer.disconnect();
        });
        watch(
            intersectionRef,
            (newValue, oldValue) => {
                if (oldValue) {
                    observer.unobserve(oldValue);
                    isIntersecting.value = false;
                }
                if (newValue) observer.observe(newValue);
            },
            { flush: 'post' }
        );
    }
    return { intersectionRef, isIntersecting };
}

/** Élément d'une référence de gabarit (élément ou instance de composant). */
function refElement(obj: unknown): HTMLElement | undefined {
    if (obj && '$el' in (obj as object)) {
        const el = (obj as ComponentPublicInstance).$el as Node | null;
        if (el?.nodeType === Node.TEXT_NODE) return (el as Text).nextElementSibling as HTMLElement;
        return el as HTMLElement;
    }
    return obj as HTMLElement | undefined;
}

export function useResizeObserver(callback?: ResizeObserverCallback, box: 'content' | 'border' = 'content') {
    const el = shallowRef<unknown>();
    const contentRect = ref<DOMRectReadOnly>();
    if (IN_BROWSER) {
        const observer = new ResizeObserver((entries) => {
            callback?.(entries, observer);
            if (!entries.length) return;
            contentRect.value = box === 'content' ? entries[0]!.contentRect : entries[0]!.target.getBoundingClientRect();
        });
        onBeforeUnmount(() => {
            observer.disconnect();
        });
        watch(
            () => refElement(el.value),
            (newValue, oldValue) => {
                if (oldValue) {
                    observer.unobserve(oldValue);
                    contentRect.value = undefined;
                }
                if (newValue) observer.observe(newValue);
            },
            { flush: 'post' }
        );
    }
    return { resizeRef: el, contentRect: readonly(contentRect) };
}

export function useToggleScope(source: WatchSource<boolean>, fn: (reset: () => void) => void): void {
    let scope: EffectScope | undefined;
    function start() {
        scope = effectScope();
        scope.run(() =>
            fn.length
                ? fn(() => {
                      scope?.stop();
                      start();
                  })
                : (fn as () => void)()
        );
    }
    watch(
        source,
        (active) => {
            if (active && !scope) {
                start();
            } else if (!active) {
                scope?.stop();
                scope = undefined;
            }
        },
        { immediate: true }
    );
    onScopeDispose(() => {
        scope?.stop();
    });
}

/**
 * `useProxiedModel` de Vuetify : valeur contrôlée par la page (`v-model`) ou interne au composant, avec conversions
 * d'entrée et de sortie (`transformIn`, `transformOut`).
 */
export function useProxiedModel<Inner = unknown, Outer = Inner>(
    props: Record<string, unknown>,
    prop: string,
    defaultValue?: Outer,
    transformIn: (value?: Outer) => Inner = (v) => v as unknown as Inner,
    transformOut: (value: Inner) => Outer = (v) => v as unknown as Outer
): Ref<Inner> & { readonly externalValue: Outer } {
    const vm = getCurrentInstance();
    if (!vm) throw new Error('[App] useProxiedModel hors d’un setup');
    const internal = ref(props[prop] !== undefined ? props[prop] : defaultValue) as Ref<unknown>;
    const kebabProp = toKebabCase(prop);
    const checkKebab = kebabProp !== prop;
    const has = (key: string) => !!vm.vnode.props && Object.prototype.hasOwnProperty.call(vm.vnode.props, key);
    const isControlled = checkKebab
        ? computed(() => {
              void props[prop];
              return (has(prop) || has(kebabProp)) && (has(`onUpdate:${prop}`) || has(`onUpdate:${kebabProp}`));
          })
        : computed(() => {
              void props[prop];
              return has(prop) && has(`onUpdate:${prop}`);
          });
    useToggleScope(
        () => !isControlled.value,
        () => {
            watch(
                () => props[prop],
                (val) => {
                    internal.value = val;
                }
            );
        }
    );
    const model = computed({
        get() {
            const externalValue = props[prop];
            return transformIn((isControlled.value ? externalValue : internal.value) as Outer);
        },
        set(internalValue: Inner) {
            const newValue = transformOut(internalValue);
            const value = toRaw(isControlled.value ? props[prop] : internal.value) as Outer;
            if (value === newValue || transformIn(value) === internalValue) return;
            internal.value = newValue;
            vm.emit(`update:${prop}`, newValue);
        }
    });
    Object.defineProperty(model, 'externalValue', {
        get: () => (isControlled.value ? props[prop] : internal.value)
    });
    return model as unknown as Ref<Inner> & { readonly externalValue: Outer };
}

// --- Directive v-intersect --------------------------------------------------------------------------------------------

type IntersectHandler = (isIntersecting: boolean, entries: IntersectionObserverEntry[], observer: IntersectionObserver) => void;

export interface IntersectValue {
    handler: IntersectHandler;
    options?: IntersectionObserverInit;
}

type ObserveElement = HTMLElement & {
    _observe?: Record<number, { init: boolean; observer: IntersectionObserver } | undefined>;
};

type IntersectBinding = DirectiveBinding<IntersectHandler | IntersectValue> & { modifiers: { once?: boolean; quiet?: boolean } };

function instanceUid(binding: DirectiveBinding): number {
    return (binding.instance as ComponentPublicInstance & { $: { uid: number } }).$.uid;
}

function intersectMounted(el: ObserveElement, binding: IntersectBinding): void {
    if (!SUPPORTS_INTERSECTION) return;
    const modifiers = binding.modifiers || {};
    const value = binding.value;
    const { handler, options } = typeof value === 'object' ? value : { handler: value, options: {} };
    const observer = new IntersectionObserver((entries = [], obs) => {
        const observe = el._observe?.[instanceUid(binding)];
        if (!observe) return;
        const isIntersecting = entries.some((entry) => entry.isIntersecting);
        if (handler && (!modifiers.quiet || observe.init) && (!modifiers.once || isIntersecting || observe.init)) {
            handler(isIntersecting, entries, obs);
        }
        if (isIntersecting && modifiers.once) intersectUnmounted(el, binding);
        else observe.init = true;
    }, options);
    el._observe = Object(el._observe);
    el._observe![instanceUid(binding)] = { init: false, observer };
    observer.observe(el);
}

function intersectUnmounted(el: ObserveElement, binding: IntersectBinding): void {
    const observe = el._observe?.[instanceUid(binding)];
    if (!observe) return;
    observe.observer.unobserve(el);
    delete el._observe![instanceUid(binding)];
}

export const vIntersect: ObjectDirective<ObserveElement, IntersectHandler | IntersectValue> = {
    mounted: (el, binding) => intersectMounted(el, binding as IntersectBinding),
    unmounted: (el, binding) => intersectUnmounted(el, binding as IntersectBinding),
    updated: (el, binding) => {
        if (el._observe?.[instanceUid(binding)]) {
            intersectUnmounted(el, binding as IntersectBinding);
            intersectMounted(el, binding as IntersectBinding);
        }
    }
};
