/**
 * Comparaison profonde de deux valeurs (sortie de Vuetify, phase 4) : reprise de `util/deepEqual` de Vuetify 3.12.8
 * (licence MIT). Comparaison par défaut des cases, boutons radio et listes de choix.
 */

type ComparisonCache = WeakMap<object, WeakMap<object, boolean>>;

function cachedComparison(a: object, b: object, cache: ComparisonCache): boolean {
    return !!(cache.get(a)?.get(b) || cache.get(b)?.get(a));
}

export function deepEqual(a: unknown, b: unknown, cache: ComparisonCache = new WeakMap()): boolean {
    if (a === b) return true;
    if (a instanceof Date && b instanceof Date && a.getTime() !== b.getTime()) return false;
    if (a !== Object(a) || b !== Object(b)) return false;
    const objA = a as Record<string, unknown>;
    const objB = b as Record<string, unknown>;
    const props = Object.keys(objA);
    if (props.length !== Object.keys(objB).length) return false;
    if (cachedComparison(objA, objB, cache)) return true;
    if (!cache.has(objA)) cache.set(objA, new WeakMap());
    cache.get(objA)!.set(objB, true);
    return props.every((p) => deepEqual(objA[p], objB[p], cache));
}
