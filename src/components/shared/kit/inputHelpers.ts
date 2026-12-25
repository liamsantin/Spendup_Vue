import type { PropType, Ref } from 'vue';

/**
 * Petits outils des champs de saisie maison : reprise de `util/helpers`,
 * `util/defineComponent` (`filterProps`) et `composables/forwardRefs` de Vuetify 3.12.8 (licence MIT).
 */

export type EventHandler = ((...args: never[]) => unknown) | ((...args: never[]) => unknown)[];

/** `EventProp` de Vuetify : écouteur déclaré comme prop (`'onClick:clear'`…). */
export const eventProp = [Function, Array] as PropType<EventHandler>;

export function callEvent(handler: unknown, ...args: unknown[]): void {
    if (Array.isArray(handler)) {
        for (const fn of handler) (fn as (...a: unknown[]) => void)(...args);
    } else if (typeof handler === 'function') {
        (handler as (...a: unknown[]) => void)(...args);
    }
}

/** Libellé d'un champ écrit hors du composant : `aria-label` posé sur le champ, sinon le `<label for>` qui le vise. */
export function outerLabel(input: HTMLInputElement | null | undefined): string | undefined {
    return input?.getAttribute('aria-label') || input?.labels?.[0]?.textContent?.trim() || undefined;
}

export function wrapInArray<T>(v: T | readonly T[] | null | undefined): T[] {
    return v == null ? [] : Array.isArray(v) ? (v as T[]) : [v as T];
}

export function omit<T extends object, K extends keyof T>(obj: T, exclude: readonly K[]): Omit<T, K> {
    const clone = { ...obj };
    exclude.forEach((prop) => delete clone[prop]);
    return clone;
}

export function pick<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Pick<T, K> {
    const found = {} as Pick<T, K>;
    for (const key of keys) if (Object.prototype.hasOwnProperty.call(obj, key)) found[key] = obj[key];
    return found;
}

/** Noms de props transmis par `filterProps` de Vuetify : tous, sauf `class` et `style`. */
export function forwardedKeys(props: object): string[] {
    return Object.keys(props).filter((key) => key !== 'class' && key !== 'style');
}

/** `Composant.filterProps(props)` de Vuetify : ce que `props` donne parmi les props de `keys` (voir `forwardedKeys`). */
export function filterProps(props: object, keys: readonly string[]): Record<string, unknown> {
    return pick(props as Record<string, unknown>, keys);
}

const onRE = /^on[^a-z]/;
const bubblingEvents = [
    'onAfterscriptexecute',
    'onAnimationcancel',
    'onAnimationend',
    'onAnimationiteration',
    'onAnimationstart',
    'onAuxclick',
    'onBeforeinput',
    'onBeforescriptexecute',
    'onChange',
    'onClick',
    'onCompositionend',
    'onCompositionstart',
    'onCompositionupdate',
    'onContextmenu',
    'onCopy',
    'onCut',
    'onDblclick',
    'onFocusin',
    'onFocusout',
    'onFullscreenchange',
    'onFullscreenerror',
    'onGesturechange',
    'onGestureend',
    'onGesturestart',
    'onGotpointercapture',
    'onInput',
    'onKeydown',
    'onKeypress',
    'onKeyup',
    'onLostpointercapture',
    'onMousedown',
    'onMousemove',
    'onMouseout',
    'onMouseover',
    'onMouseup',
    'onMousewheel',
    'onPaste',
    'onPointercancel',
    'onPointerdown',
    'onPointerenter',
    'onPointerleave',
    'onPointermove',
    'onPointerout',
    'onPointerover',
    'onPointerup',
    'onReset',
    'onSelect',
    'onSubmit',
    'onTouchcancel',
    'onTouchend',
    'onTouchmove',
    'onTouchstart',
    'onTransitioncancel',
    'onTransitionend',
    'onTransitionrun',
    'onTransitionstart',
    'onWheel'
];
const rootAttrNames = ['class', 'style', 'id', 'inert'];

/**
 * `filterInputAttrs` de Vuetify : attributs de la racine (classe, style, `id`, `data-*`, tous les écouteurs) et attributs
 * de l'élément de saisie (le reste, plus les écouteurs d'événements qui ne remontent pas).
 */
export function filterInputAttrs(attrs: Record<string, unknown>): [root: Record<string, unknown>, input: Record<string, unknown>] {
    const root: Record<string, unknown> = Object.create(null);
    const input: Record<string, unknown> = Object.create(null);
    const events: Record<string, unknown> = {};
    for (const key in attrs) {
        if (onRE.test(key)) events[key] = attrs[key];
        else if (rootAttrNames.includes(key) || /^data-/.test(key)) root[key] = attrs[key];
        else input[key] = attrs[key];
    }
    Object.assign(root, events);
    Object.assign(input, omit(events, bubblingEvents));
    return [root, input];
}

/** `:focus-visible` et consorts : `null` si le navigateur ne connaît pas le sélecteur. */
export function matchesSelector(el: Element | undefined, selector: string): boolean | null {
    const supportsSelector =
        typeof window !== 'undefined' &&
        typeof CSS !== 'undefined' &&
        typeof CSS.supports !== 'undefined' &&
        CSS.supports(`selector(${selector})`);
    if (!supportsSelector) return null;
    try {
        return !!el && el.matches(selector);
    } catch {
        return null;
    }
}

/**
 * `forwardRefs` de Vuetify : ce qu'expose un champ (`target`), complété par ce qu'exposent ses pièces, dans l'ordre
 * (cadre, champ, élément `<input>`) — d'où `focus()`, `select()`, `validate()`… sur la référence d'un champ.
 */
export function forwardRefs<T extends object>(target: T, ...refs: Ref<unknown>[]): T & Record<string, unknown> {
    const isInternal = (key: string | symbol): boolean => typeof key === 'symbol' || key.startsWith('$') || key.startsWith('__');
    const owner = (key: string | symbol): object | undefined => {
        if (isInternal(key)) return undefined;
        for (const ref of refs) {
            const value = ref.value as object | null | undefined;
            if (value && Reflect.has(value, key)) return value;
        }
        return undefined;
    };
    return new Proxy(target, {
        get(obj, key) {
            if (Reflect.has(obj, key)) return Reflect.get(obj, key);
            const found = owner(key);
            if (!found) return undefined;
            const val = Reflect.get(found, key);
            return typeof val === 'function' ? val.bind(found) : val;
        },
        has: (obj, key) => Reflect.has(obj, key) || !!owner(key),
        set(obj, key, value) {
            if (Reflect.has(obj, key)) return Reflect.set(obj, key, value);
            const found = owner(key);
            return found ? Reflect.set(found, key, value) : false;
        }
    }) as T & Record<string, unknown>;
}
