import { computed, defineComponent, Fragment, h, toValue, type Component, type MaybeRefOrGetter, type PropType, type VNode } from 'vue';
import { MDI_ALIASES } from '@/theme/icons';

/**
 * Rendu des icônes des composants maison (sortie de Vuetify, phase 3) : reprise de `useIcon`, `VSvgIcon`,
 * `VClassIcon` et `VComponentIcon` de Vuetify 3.12.8 (licence MIT). Les alias (`$close`…) sont ceux de
 * `theme/icons` (`MDI_ALIASES`, déjà fournis à Vuetify) ; jeux : `svg:` (tracé), `class:` (classe), `mdi` (par
 * défaut, tracé SVG), comme la configuration de `plugins/vuetify.ts`.
 */

export type IconValue = string | (string | [path: string, opacity: number])[] | Component;

export const IconValueProp = [String, Function, Object, Array] as PropType<IconValue>;

const iconProps = {
    icon: { type: IconValueProp },
    tag: { type: [String, Object, Function] as PropType<string | Component>, required: true as const }
};

export const SvgIcon = defineComponent({
    name: 'VSvgIcon',
    inheritAttrs: false,
    props: iconProps,
    setup(props, { attrs }) {
        return () =>
            h(props.tag as string, { ...attrs, style: [attrs.style, null] }, [
                h(
                    'svg',
                    {
                        class: 'v-icon__svg',
                        xmlns: 'http://www.w3.org/2000/svg',
                        viewBox: '0 0 24 24',
                        role: 'img',
                        'aria-hidden': 'true'
                    },
                    [
                        Array.isArray(props.icon)
                            ? props.icon.map((path) =>
                                  Array.isArray(path) ? h('path', { d: path[0], 'fill-opacity': path[1] }) : h('path', { d: path })
                              )
                            : h('path', { d: props.icon as string })
                    ]
                )
            ]);
    }
});

export const ClassIcon = defineComponent({
    name: 'VClassIcon',
    props: iconProps,
    setup(props) {
        return () => h(props.tag as string, { class: props.icon as string });
    }
});

export const ComponentIcon = defineComponent({
    name: 'VComponentIcon',
    props: iconProps,
    setup(props, { slots }) {
        return () => {
            const Icon = props.icon as Component | undefined;
            return h(props.tag as string, null, { default: () => [props.icon ? h(Icon as Component) : slots.default?.()] });
        };
    }
});

const ICON_SETS: Record<string, Component> = { svg: SvgIcon, class: ClassIcon, mdi: SvgIcon };
const DEFAULT_SET = 'mdi';
const ALIASES = MDI_ALIASES as Record<string, string>;

export function useIcon(value: MaybeRefOrGetter<IconValue | undefined>) {
    const iconData = computed<{ component: Component; icon?: IconValue }>(() => {
        const iconAlias = toValue(value);
        if (!iconAlias) return { component: ComponentIcon };
        let icon: IconValue | undefined = iconAlias;
        if (typeof icon === 'string') {
            icon = icon.trim();
            if (icon.startsWith('$')) icon = ALIASES[icon.slice(1)];
        }
        if (!icon && import.meta.env.DEV) console.warn(`[App] Icône introuvable : "${String(iconAlias)}"`);
        if (Array.isArray(icon)) return { component: SvgIcon, icon };
        if (typeof icon !== 'string') return { component: ComponentIcon, icon };
        const iconString = icon;
        const setName = Object.keys(ICON_SETS).find((name) => iconString.startsWith(`${name}:`));
        const iconName = setName ? iconString.slice(setName.length + 1) : iconString;
        return { component: ICON_SETS[setName ?? DEFAULT_SET]!, icon: iconName };
    });
    return { iconData };
}

/** `flattenFragments` de Vuetify. */
export function flattenFragments(nodes: VNode[]): VNode[] {
    return nodes.flatMap((node) => (node.type === Fragment ? flattenFragments(node.children as VNode[]) : [node]));
}
