import {
    computed,
    getCurrentInstance,
    inject,
    provide,
    ref,
    shallowRef,
    unref,
    watchEffect,
    type ComputedRef,
    type MaybeRef,
    type Ref
} from 'vue';

/**
 * Valeurs par défaut des composants maison : reprise de `composables/defaults.js` et de la fabrique `defineComponent` de
 * Vuetify 3.12.8 (licence MIT). Un composant peut en poser pour ceux qu'il contient (barre d'outils, liste…) ; à la
 * racine, les réglages de l'application (`APP_DEFAULTS`).
 *
 * Les défauts sont rangés sous le nom du composant d'origine (`VBtn`, `VCard`…), que chaque composant maison donne.
 */

const DEFAULTS_KEY = Symbol.for('app:defaults');

export type DefaultsInstance = Record<string, Record<string, unknown> | undefined>;
export type DefaultsOptions = Partial<DefaultsInstance>;

const FIELD_DEFAULTS = { variant: 'outlined', density: 'comfortable', color: 'primary' };

/** Réglages de l'application, pour tous les composants. */
const APP_DEFAULTS: DefaultsInstance = {
    VCard: { rounded: 'md' },
    VTextField: FIELD_DEFAULTS,
    VTextarea: FIELD_DEFAULTS,
    VSelect: FIELD_DEFAULTS,
    VListItem: { minHeight: '45px' },
    VTooltip: { location: 'top' }
};
const ROOT_DEFAULTS: Ref<DefaultsInstance> = shallowRef(APP_DEFAULTS);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
    let proto;
    return value !== null && typeof value === 'object' && ((proto = Object.getPrototypeOf(value)) === Object.prototype || proto === null);
}

/** `mergeDeep` de Vuetify : copie de `source`, puis fusion profonde de `target` (objets simples seulement). */
export function mergeDeep(
    source: Record<string, unknown> = {},
    target: Record<string, unknown> = {},
    arrayFn?: (a: unknown[], b: unknown[]) => unknown[]
): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const key in source) out[key] = source[key];
    for (const key in target) {
        const sourceProperty = source[key];
        const targetProperty = target[key];
        if (isPlainObject(sourceProperty) && isPlainObject(targetProperty)) {
            out[key] = mergeDeep(sourceProperty, targetProperty, arrayFn);
            continue;
        }
        if (arrayFn && Array.isArray(sourceProperty) && Array.isArray(targetProperty)) {
            out[key] = arrayFn(sourceProperty, targetProperty);
            continue;
        }
        out[key] = targetProperty;
    }
    return out;
}

const kebabCache = new Map<string, string>();

/** `toKebabCase` de Vuetify. */
export function toKebabCase(str = ''): string {
    const cached = kebabCache.get(str);
    if (cached !== undefined) return cached;
    const kebab = str
        .replace(/[^a-z]/gi, '-')
        .replace(/\B([A-Z])/g, '-$1')
        .toLowerCase();
    kebabCache.set(str, kebab);
    return kebab;
}

function injectDefaults(): Ref<DefaultsInstance> {
    return inject(DEFAULTS_KEY, ROOT_DEFAULTS);
}

/** `provideDefaults` de Vuetify (options `disabled`, `scoped`, `reset`, `root`). */
export function provideDefaults(
    defaults?: MaybeRef<DefaultsOptions | undefined>,
    options?: {
        disabled?: MaybeRef<boolean | undefined>;
        reset?: MaybeRef<number | string | undefined>;
        root?: MaybeRef<boolean | string | undefined>;
        scoped?: MaybeRef<boolean | undefined>;
    }
): ComputedRef<DefaultsInstance> {
    const injectedDefaults = injectDefaults();
    const providedDefaults = ref(defaults) as Ref<DefaultsOptions | undefined>;
    const newDefaults = computed<DefaultsInstance>(() => {
        const disabled = unref(options?.disabled);
        if (disabled) return injectedDefaults.value;
        const scoped = unref(options?.scoped);
        const reset = unref(options?.reset);
        const root = unref(options?.root);
        if (providedDefaults.value == null && !(scoped || reset || root)) return injectedDefaults.value;
        let properties: Record<string, unknown> | undefined = mergeDeep(providedDefaults.value as Record<string, unknown>, {
            prev: injectedDefaults.value
        });
        if (scoped) return properties as DefaultsInstance;
        if (reset || root) {
            const len = Number(reset || Infinity);
            for (let i = 0; i <= len; i++) {
                if (!properties || !('prev' in properties)) break;
                properties = properties.prev as Record<string, unknown> | undefined;
            }
            if (properties && typeof root === 'string' && root in properties) {
                properties = mergeDeep(mergeDeep(properties, { prev: properties }), properties[root] as Record<string, unknown>);
            }
            return properties as DefaultsInstance;
        }
        return (properties.prev ? mergeDeep(properties.prev as Record<string, unknown>, properties) : properties) as DefaultsInstance;
    });
    provide(DEFAULTS_KEY, newDefaults);
    return newDefaults;
}

function propIsDefined(vnodeProps: Record<string, unknown> | null, prop: string): boolean {
    return !!vnodeProps && (typeof vnodeProps[prop] !== 'undefined' || typeof vnodeProps[toKebabCase(prop)] !== 'undefined');
}

/**
 * À appeler au début de chaque `setup` : les props lues passent par les défauts du composant
 * (`defaults[name]`), puis les défauts globaux (`defaults.global`), quand la page ne les a pas donnés. `class` et
 * `style` cumulent défaut et valeur. `provideSubDefaults` est à appeler à la fin du `setup` (sous-composants).
 */
export function useComponentDefaults<P extends Record<string, unknown>>(
    props: P,
    name: string
): { props: P; provideSubDefaults: () => void } {
    const vm = getCurrentInstance();
    if (!vm) throw new Error('[App] useComponentDefaults hors d’un setup');
    const defaults = injectDefaults();

    const componentDefaults = computed(() => defaults.value[(props._as as string | undefined) ?? name]);
    const proxied = new Proxy(props, {
        get(target, prop) {
            const propValue = Reflect.get(target, prop);
            if (prop === 'class' || prop === 'style') {
                return [componentDefaults.value?.[prop], propValue].filter((v) => v != null);
            }
            if (typeof prop !== 'string') return propValue;
            if (propIsDefined(vm.vnode.props, prop)) return propValue;
            const componentDefault = componentDefaults.value?.[prop];
            if (componentDefault !== undefined) return componentDefault;
            const globalDefault = defaults.value.global?.[prop];
            if (globalDefault !== undefined) return globalDefault;
            return propValue;
        }
    });

    const subcomponentDefaults = shallowRef<DefaultsOptions>();
    watchEffect(() => {
        if (componentDefaults.value) {
            const subComponents = Object.entries(componentDefaults.value).filter(([key]) => key.startsWith(key[0]!.toUpperCase()));
            subcomponentDefaults.value = subComponents.length ? (Object.fromEntries(subComponents) as DefaultsOptions) : undefined;
        } else {
            subcomponentDefaults.value = undefined;
        }
    });

    function provideSubDefaults(): void {
        // Ce que ce composant a fourni lui-même, sinon l'héritage de ses parents.
        const provides = (vm as unknown as { provides?: Record<symbol, Ref<DefaultsInstance>> }).provides;
        const injected = provides && DEFAULTS_KEY in provides ? provides[DEFAULTS_KEY]! : ROOT_DEFAULTS;
        provide(
            DEFAULTS_KEY,
            computed(() =>
                subcomponentDefaults.value
                    ? (mergeDeep(injected.value, subcomponentDefaults.value as Record<string, unknown>) as DefaultsInstance)
                    : injected.value
            )
        );
    }

    return { props: proxied, provideSubDefaults };
}

/** Prop `_as` : nom sous lequel lire les défauts. */
export const asProp = { _as: String };
