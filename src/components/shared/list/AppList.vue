<script lang="ts">
/**
 * Liste (`v-list`), maison (sortie de Vuetify, phase 3) : reprise de `VList` de Vuetify 3.12.8 (licence MIT), mêmes
 * classes, rôle, navigation au clavier, sélection / ouverture / activation (`kit/nested`) et défauts fournis aux
 * éléments. Écart : la liste par données (`items`) n'est pas reprise (aucun usage, contenu par slots) ; un
 * avertissement le signale en développement. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VList/VList.css';
// Ordre des styles de Vuetify : ceux de l'élément de liste suivent ceux de la liste.
import './AppListItem.vue';
// Styles chargés par `VList` dans Vuetify après ceux de l'élément de liste (séparateur des listes par données).
import 'vuetify/lib/components/VDivider/VDivider.css';
import { defineComponent, h, ref, shallowRef, toRef, useId, watch, type PropType } from 'vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { asProp, provideDefaults, useComponentDefaults } from '@/components/shared/kit/defaults';
import { nestedProps, useNested } from '@/components/shared/kit/nested';
import { useProxiedModel } from '@/components/shared/kit/observers';
import {
    borderProps,
    componentProps,
    convertToUnit,
    densityProps,
    dimensionProps,
    elevationProps,
    roundedProps,
    useBackgroundColor,
    useBorder,
    useDensity,
    useDimension,
    useElevation,
    useRounded,
    variantProps
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps } from '@/components/shared/kit/theme';
import { createList, focusChild } from './listContext';

type EventHandler = ((value: unknown) => void) | ((value: unknown) => void)[];

/** `VListChildren` de Vuetify, limité au contenu par slots (voir l'écart ci-dessus). */
const KitListChildren = defineComponent({
    name: 'KitListChildren',
    props: { items: Array, returnObject: Boolean },
    setup(_props, { slots }) {
        createList();
        return () => slots.default?.();
    }
});

export default defineComponent({
    name: 'AppList',
    props: {
        baseColor: String,
        activeColor: String,
        activeClass: String,
        bgColor: String,
        disabled: Boolean,
        filterable: Boolean,
        expandIcon: IconValueProp,
        collapseIcon: IconValueProp,
        lines: { type: [Boolean, String] as PropType<false | 'one' | 'two' | 'three'>, default: 'one' },
        slim: Boolean,
        prependGap: [Number, String],
        indent: [Number, String],
        nav: Boolean,
        navigationStrategy: { type: String as PropType<'focus' | 'track'>, default: 'focus' },
        navigationIndex: Number,
        'onClick:open': [Function, Array] as PropType<EventHandler>,
        'onClick:select': [Function, Array] as PropType<EventHandler>,
        'onUpdate:opened': [Function, Array] as PropType<EventHandler>,
        ...nestedProps({ selectStrategy: 'single-leaf', openStrategy: 'list' }),
        ...borderProps,
        ...componentProps,
        ...densityProps(),
        ...dimensionProps,
        ...elevationProps,
        items: { type: Array, default: () => [] },
        itemTitle: { type: [String, Array, Function], default: 'title' },
        itemValue: { type: [String, Array, Function], default: 'value' },
        itemChildren: { type: [Boolean, String, Array, Function], default: 'children' },
        itemProps: { type: [Boolean, String, Array, Function], default: 'props' },
        itemType: { type: [Boolean, String, Array, Function], default: 'type' },
        returnObject: Boolean,
        valueComparator: Function,
        ...roundedProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...themeProps,
        ...variantProps('text'),
        ...asProp
    },
    emits: [
        'update:selected',
        'update:activated',
        'update:opened',
        'update:navigationIndex',
        'click:open',
        'click:activate',
        'click:select'
    ],
    setup(rawProps, { attrs, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VList');
        // Liste par données non reprise : aucune entrée (voir l'écart en tête de fichier).
        const items = shallowRef([]);
        if (import.meta.env.DEV) {
            watch(
                () => props.items.length,
                (length) => {
                    if (length) console.warn('[App] AppList : la prop items n’est pas reprise (contenu par slots seulement)');
                },
                { immediate: true }
            );
        }
        const { themeClasses } = provideTheme(props);
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.bgColor);
        const { borderClasses } = useBorder(props, 'v-list');
        const { densityClasses } = useDensity(props, 'v-list');
        const { dimensionStyles } = useDimension(props);
        const { elevationClasses } = useElevation(props);
        const { roundedClasses } = useRounded(props, 'v-list');
        useNested(props, {
            items,
            returnObject: toRef(() => props.returnObject),
            scrollToActive: toRef(() => props.navigationStrategy === 'track')
        });
        const lineClasses = toRef(() => (props.lines ? `v-list--${props.lines}-line` : undefined));
        const activeColor = toRef(() => props.activeColor);
        const baseColor = toRef(() => props.baseColor);
        const color = toRef(() => props.color);
        const isSelectable = toRef(() => props.selectable || props.activatable);
        const navigationIndex = useProxiedModel<number, number | undefined>(props, 'navigationIndex', -1, (v) => v ?? -1);
        const uid = useId();
        createList({
            filterable: props.filterable,
            trackingIndex: navigationIndex,
            navigationStrategy: toRef(() => props.navigationStrategy),
            uid
        });
        watch(items, () => {
            if (props.navigationStrategy === 'track') navigationIndex.value = -1;
        });
        provideDefaults({
            VListGroup: {
                activeColor,
                baseColor,
                color,
                expandIcon: toRef(() => props.expandIcon),
                collapseIcon: toRef(() => props.collapseIcon)
            },
            VListItem: {
                activeClass: toRef(() => props.activeClass),
                activeColor,
                baseColor,
                color,
                density: toRef(() => props.density),
                disabled: toRef(() => props.disabled),
                lines: toRef(() => props.lines),
                nav: toRef(() => props.nav),
                slim: toRef(() => props.slim),
                variant: toRef(() => props.variant),
                tabindex: toRef(() => (props.navigationStrategy === 'track' ? -1 : undefined))
            }
        });

        const isFocused = shallowRef(false);
        const contentRef = ref<HTMLElement>();
        function onFocusin() {
            isFocused.value = true;
        }
        function onFocusout() {
            isFocused.value = false;
        }
        function onFocus(e: FocusEvent) {
            if (props.navigationStrategy === 'track') {
                if (!~navigationIndex.value) navigationIndex.value = getNextIndex();
            } else if (!isFocused.value && !(e.relatedTarget && contentRef.value?.contains(e.relatedTarget as Node))) focus();
        }
        function onBlur() {
            if (props.navigationStrategy === 'track') navigationIndex.value = -1;
        }
        function getNavigationDirection(key: string): 'next' | 'prev' | 'first' | 'last' | null {
            switch (key) {
                case 'ArrowDown':
                    return 'next';
                case 'ArrowUp':
                    return 'prev';
                case 'Home':
                    return 'first';
                case 'End':
                    return 'last';
                default:
                    return null;
            }
        }
        // Liste par données non reprise : sans entrée, pas d'index suivant (comme Vuetify avec une liste vide).
        function getNextIndex(): number {
            return -1;
        }
        function onKeydown(e: KeyboardEvent) {
            const target = e.target as HTMLElement;
            if (!contentRef.value || (target.tagName === 'INPUT' && ['Home', 'End'].includes(e.key)) || target.tagName === 'TEXTAREA')
                return;
            const direction = getNavigationDirection(e.key);
            if (direction !== null) {
                e.preventDefault();
                if (props.navigationStrategy === 'track') {
                    const nextIndex = getNextIndex();
                    if (nextIndex !== -1) navigationIndex.value = nextIndex;
                } else {
                    focus(direction);
                }
            }
        }
        function onMousedown() {
            isFocused.value = true;
        }
        function focus(location?: 'next' | 'prev' | 'first' | 'last' | number, options?: FocusOptions) {
            if (contentRef.value) return focusChild(contentRef.value, location, options);
        }

        expose({ focus });
        provideSubDefaults();

        return () => {
            const indent = props.indent ?? (props.prependGap ? Number(props.prependGap) + 24 : undefined);
            const ariaMultiselectable = isSelectable.value
                ? (attrs.ariaMultiselectable ?? !String(props.selectStrategy).startsWith('single-'))
                : undefined;
            return h(
                props.tag as string,
                {
                    ref: contentRef,
                    class: [
                        'v-list',
                        { 'v-list--disabled': props.disabled, 'v-list--nav': props.nav, 'v-list--slim': props.slim },
                        themeClasses.value,
                        backgroundColorClasses.value,
                        borderClasses.value,
                        densityClasses.value,
                        elevationClasses.value,
                        lineClasses.value,
                        roundedClasses.value,
                        props.class
                    ],
                    style: [
                        {
                            '--v-list-indent': convertToUnit(indent),
                            '--v-list-group-prepend': indent ? '0px' : undefined,
                            '--v-list-prepend-gap': convertToUnit(props.prependGap)
                        },
                        backgroundColorStyles.value,
                        dimensionStyles.value,
                        props.style
                    ],
                    tabindex: props.disabled ? -1 : 0,
                    role: isSelectable.value ? 'listbox' : 'list',
                    'aria-activedescendant':
                        props.navigationStrategy === 'track' && navigationIndex.value >= 0
                            ? `v-list-item-${uid}-${navigationIndex.value}`
                            : undefined,
                    'aria-multiselectable': ariaMultiselectable,
                    onFocusin,
                    onFocusout,
                    onFocus,
                    onBlur,
                    onKeydown,
                    onMousedown
                },
                { default: () => [h(KitListChildren, { items: items.value, returnObject: props.returnObject }, slots)] }
            );
        };
    }
});
</script>
