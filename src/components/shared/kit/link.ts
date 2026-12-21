import { computed, getCurrentInstance, reactive, resolveDynamicComponent, toRef, type ComputedRef, type PropType, type Ref } from 'vue';
import type { RouteLocationRaw, RouterLink } from 'vue-router';

/**
 * Liens des composants maison (sortie de Vuetify, phase 3) : reprise de `useLink` et des props `href`, `to`, `replace`,
 * `exact` de Vuetify 3.12.8 (licence MIT). Même rendu : `<a href>` pour `href` et `to`, `aria-current="page"` sur le
 * lien actif, navigation du routeur au clic.
 */

export const routerProps = {
    href: String,
    replace: Boolean,
    to: [String, Object] as PropType<RouteLocationRaw>,
    exact: Boolean
};

type RouterLinkInstance = ReturnType<(typeof RouterLink)['useLink']>;

/** `hasEvent` de Vuetify : écouteur présent, sous l'une de ses formes. */
export function hasEvent(props: Record<string, unknown>, name: string): boolean {
    const key = 'on' + name.charAt(0).toUpperCase() + name.slice(1);
    return !!(props[key] || props[`${key}Once`] || props[`${key}Capture`] || props[`${key}OnceCapture`] || props[`${key}CaptureOnce`]);
}

function deepEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (a instanceof Date && b instanceof Date && a.getTime() !== b.getTime()) return false;
    if (a !== Object(a) || b !== Object(b)) return false;
    const props = Object.keys(a as object);
    if (props.length !== Object.keys(b as object).length) return false;
    return props.every((p) => deepEqual((a as Record<string, unknown>)[p], (b as Record<string, unknown>)[p]));
}

export interface LinkState {
    isLink: Readonly<Ref<boolean>>;
    isRouterLink: Readonly<Ref<boolean>>;
    isClickable: ComputedRef<boolean>;
    isActive?: ComputedRef<boolean>;
    route: Readonly<Ref<unknown>>;
    navigate: Readonly<Ref<((e?: MouseEvent) => Promise<unknown>) | undefined>>;
    href: Readonly<Ref<string | undefined>>;
    linkProps: Record<string, unknown>;
}

export function useLink(
    props: { href?: string; to?: RouteLocationRaw; replace?: boolean; exact?: boolean; disabled?: boolean; onClick?: unknown },
    attrs: Record<string, unknown>
): LinkState {
    const RouterLinkComponent = resolveDynamicComponent('RouterLink') as typeof RouterLink | string;
    const isLink = toRef(() => !!(props.href || props.to));
    const isClickable = computed(() => isLink.value || hasEvent(attrs, 'click') || hasEvent(props as Record<string, unknown>, 'click'));

    if (typeof RouterLinkComponent === 'string' || !('useLink' in RouterLinkComponent)) {
        const href = toRef(() => props.href);
        return {
            isLink,
            isRouterLink: toRef(() => false),
            isClickable,
            href,
            linkProps: reactive({ href }),
            route: toRef(() => undefined),
            navigate: toRef(() => undefined)
        };
    }

    const routerLink = RouterLinkComponent.useLink({
        to: toRef(() => props.to || ''),
        replace: toRef(() => props.replace)
    });
    const link = computed<RouterLinkInstance | undefined>(() => (props.to ? routerLink : undefined));
    const vm = getCurrentInstance();
    const route = computed(() => (vm?.proxy as { $route?: { query: unknown } } | undefined)?.$route);
    const isActive = computed(() => {
        if (!link.value) return false;
        if (!props.exact) return link.value.isActive?.value ?? false;
        if (!route.value) return link.value.isExactActive?.value ?? false;
        return link.value.isExactActive?.value && deepEqual(link.value.route.value.query, route.value.query);
    });
    const href = computed(() => (props.to ? link.value?.route.value.href : props.href));
    return {
        isLink,
        isRouterLink: toRef(() => !!props.to),
        isClickable,
        isActive,
        route: toRef(() => link.value?.route.value),
        navigate: toRef(() => link.value?.navigate as ((e?: MouseEvent) => Promise<unknown>) | undefined),
        href,
        linkProps: reactive({
            href,
            'aria-current': toRef(() => (isActive.value ? 'page' : undefined)),
            'aria-disabled': toRef(() => (props.disabled && isLink.value ? 'true' : undefined)),
            tabindex: toRef(() => (props.disabled && isLink.value ? '-1' : undefined))
        })
    };
}
