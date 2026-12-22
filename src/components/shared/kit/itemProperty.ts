import type { PropType } from 'vue';

/**
 * Lecture d'une propriété d'un élément de liste (`item-title`, `item-value`…) : reprise de `getPropertyFromItem` de
 * Vuetify 3.12.8 (licence MIT) — nom ou chemin (`a.b[0]`), liste de clés, ou fonction.
 */
export type ItemProperty =
    | boolean
    | string
    | readonly (string | number)[]
    | ((item: never, fallback?: never) => unknown)
    | null
    | undefined;

export const itemProperty = <T>(value: T, allowBoolean = false) => ({
    type: (allowBoolean ? [Boolean, String, Array, Function] : [String, Array, Function]) as PropType<ItemProperty>,
    default: value as ItemProperty
});

function getNestedValue(obj: unknown, path: readonly (string | number)[], fallback?: unknown): unknown {
    const last = path.length - 1;
    if (last < 0) return obj === undefined ? fallback : obj;
    let current = obj as Record<string | number, unknown> | null | undefined;
    for (let i = 0; i < last; i++) {
        if (current == null) return fallback;
        current = current[path[i]!] as Record<string | number, unknown> | null | undefined;
    }
    if (current == null) return fallback;
    return current[path[last]!] === undefined ? fallback : current[path[last]!];
}

function getValueByPath(obj: unknown, path: string, fallback?: unknown): unknown {
    if (obj == null || !path) return fallback;
    const direct = (obj as Record<string, unknown>)[path];
    if (direct !== undefined) return direct;
    return getNestedValue(
        obj,
        path
            .replace(/\[(\w+)\]/g, '.$1')
            .replace(/^\./, '')
            .split('.'),
        fallback
    );
}

export function getPropertyFromItem(item: unknown, property: ItemProperty, fallback?: unknown): unknown {
    if (property === true) return item === undefined ? fallback : item;
    if (property == null || typeof property === 'boolean') return fallback;
    if (typeof property === 'function') {
        const value = (property as (item: unknown, fallback?: unknown) => unknown)(item, fallback);
        return typeof value === 'undefined' ? fallback : value;
    }
    if (item !== Object(item)) return fallback;
    return typeof property === 'string' ? getValueByPath(item, property, fallback) : getNestedValue(item, property, fallback);
}
