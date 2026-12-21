<script lang="ts">
/**
 * Élément de liste (`v-list-item`), maison (sortie de Vuetify, phase 3) : reprise de `VListItem` et
 * `VListItemSubtitle` de Vuetify 3.12.8 (licence MIT), mêmes classes, rôle, sélection / activation dans la liste,
 * lien, média, voiles et onde. Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VList/VListItem.css';
import AppAvatar from '@/components/shared/avatar/AppAvatar.vue';
import { vRipple } from '@/components/shared/kit/ripple';
import {
    computed,
    defineComponent,
    Fragment,
    h,
    mergeProps,
    nextTick,
    onBeforeMount,
    ref,
    toDisplayString,
    toRef,
    watch,
    withDirectives,
    type PropType
} from 'vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { routerProps, useLink } from '@/components/shared/kit/link';
import { useNestedItem } from '@/components/shared/kit/nested';
import { createSimpleFunctional } from '@/components/shared/kit/simpleFunctional';
import {
    borderProps,
    componentProps,
    convertToUnit,
    densityProps,
    dimensionProps,
    elevationProps,
    genOverlays,
    roundedProps,
    useBorder,
    useDensity,
    useDimension,
    useElevation,
    useRounded,
    useVariant,
    variantProps,
    type Variant
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps } from '@/components/shared/kit/theme';
import { useList } from './listContext';

type EventHandler = ((e: MouseEvent) => void) | ((e: MouseEvent) => void)[];

const KitListItemTitle = createSimpleFunctional('v-list-item-title', 'div', 'VListItemTitle', 'KitListItemTitle');

const KitListItemSubtitle = defineComponent({
    name: 'KitListItemSubtitle',
    props: {
        opacity: [Number, String],
        ...componentProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VListItemSubtitle');
        provideSubDefaults();
        return () =>
            h(
                props.tag as string,
                {
                    class: ['v-list-item-subtitle', props.class],
                    style: [{ '--v-list-item-subtitle-opacity': props.opacity }, props.style]
                },
                slots
            );
    }
});

let warnedActiveColor = false;

export default defineComponent({
    name: 'AppListItem',
    props: {
        active: { type: Boolean, default: undefined },
        activeClass: String,
        activeColor: String,
        appendAvatar: String,
        appendIcon: IconValueProp,
        baseColor: String,
        disabled: Boolean,
        lines: [Boolean, String] as PropType<boolean | 'one' | 'two' | 'three'>,
        link: { type: Boolean, default: undefined },
        nav: Boolean,
        prependAvatar: String,
        prependIcon: IconValueProp,
        ripple: { type: [Boolean, Object] as PropType<boolean | { class?: string; keys?: string[] }>, default: true },
        slim: Boolean,
        prependGap: [Number, String],
        subtitle: { type: [String, Number, Boolean], default: undefined },
        title: { type: [String, Number, Boolean], default: undefined },
        value: null,
        index: Number,
        tabindex: [Number, String],
        onClick: [Function, Array] as PropType<EventHandler>,
        onClickOnce: [Function, Array] as PropType<EventHandler>,
        ...borderProps,
        ...componentProps,
        ...densityProps(),
        ...dimensionProps,
        ...elevationProps,
        ...roundedProps,
        ...routerProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...themeProps,
        ...variantProps('text'),
        ...asProp
    },
    emits: ['click'],
    setup(rawProps, { attrs, slots, emit }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VListItem');
        const link = useLink(props, attrs);
        const rootEl = ref<HTMLElement>();
        const id = computed(() => (props.value === undefined ? link.href.value : props.value));
        const {
            activate,
            isActivated,
            select,
            isOpen,
            isSelected,
            isIndeterminate,
            isGroupActivator,
            root,
            parent,
            openOnSelect,
            scrollToActive
        } = useNestedItem(id, () => props.disabled, false);
        const list = useList();
        const isActive = computed(
            () =>
                props.active !== false &&
                (props.active || link.isActive?.value || (root.activatable.value ? isActivated.value : isSelected.value))
        );
        const isLink = toRef(() => props.link !== false && link.isLink.value);
        const isSelectable = computed(() => !!list && (root.selectable.value || root.activatable.value || props.value != null));
        const isClickable = computed(
            () => !props.disabled && props.link !== false && (props.link || link.isClickable.value || isSelectable.value)
        );
        const isTracked = computed(
            () => list && list.navigationStrategy.value === 'track' && props.index !== undefined && list.trackingIndex.value === props.index
        );
        const role = computed(() => (list ? (isLink.value ? 'link' : isSelectable.value ? 'option' : 'listitem') : undefined));
        const ariaSelected = computed(() => {
            if (!isSelectable.value) return undefined;
            return root.activatable.value ? isActivated.value : root.selectable.value ? isSelected.value : isActive.value;
        });
        const roundedValue = toRef(() => props.rounded || props.nav);
        const color = toRef(() => props.color ?? props.activeColor);
        const itemVariant = toRef(() => ({
            color: isActive.value ? (color.value ?? props.baseColor) : props.baseColor,
            variant: props.variant as Variant
        }));

        // Comme Vuetify : l'inscription dans la liste se fait avant le montage, d'où un observateur non immédiat.
        watch(
            () => link.isActive?.value,
            (val) => {
                if (!val) return;
                handleActiveLink();
            }
        );
        watch(isActivated, (val) => {
            if (!val || !scrollToActive) return;
            rootEl.value?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        });
        watch(isTracked, (val) => {
            if (!val) return;
            rootEl.value?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        });
        onBeforeMount(() => {
            if (link.isActive?.value) nextTick(() => handleActiveLink());
        });
        function handleActiveLink() {
            if (parent.value != null) root.open(parent.value, true);
            openOnSelect(true);
        }

        const { themeClasses } = provideTheme(props);
        const { borderClasses } = useBorder(props, 'v-list-item');
        const { colorClasses, colorStyles, variantClasses } = useVariant(itemVariant, 'v-list-item');
        const { densityClasses } = useDensity(props, 'v-list-item');
        const { dimensionStyles } = useDimension(props);
        const { elevationClasses } = useElevation(props);
        const { roundedClasses } = useRounded(roundedValue, 'v-list-item');
        const lineClasses = toRef(() => (props.lines ? `v-list-item--${props.lines}-line` : undefined));
        const rippleOptions = toRef(() =>
            props.ripple !== undefined && !!props.ripple && list?.filterable ? { keys: ['Enter'] } : props.ripple
        );
        const slotProps = computed(() => ({
            isActive: isActive.value,
            select,
            isOpen: isOpen.value,
            isSelected: isSelected.value,
            isIndeterminate: isIndeterminate.value,
            isDisabled: props.disabled
        }));

        function onClick(e: MouseEvent) {
            emit('click', e);
            if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement | null)?.tagName ?? '')) return;
            if (!isClickable.value) return;
            link.navigate.value?.(e);
            if (isGroupActivator) return;
            if (root.activatable.value) activate(!isActivated.value, e);
            else if (root.selectable.value) select(!isSelected.value, e);
            else if (props.value != null && !isLink.value) select(!isSelected.value, e);
        }

        function onKeyDown(e: KeyboardEvent) {
            const target = e.target as HTMLElement;
            if (['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
            if (e.key === 'Enter' || (e.key === ' ' && !list?.filterable)) {
                e.preventDefault();
                e.stopPropagation();
                target.dispatchEvent(new MouseEvent('click', e));
            }
        }
        provideSubDefaults();

        return () => {
            const Tag = isLink.value ? 'a' : props.tag;
            const hasTitle = slots.title || props.title != null;
            const hasSubtitle = slots.subtitle || props.subtitle != null;
            const hasAppendMedia = !!(props.appendAvatar || props.appendIcon);
            const hasAppend = !!(hasAppendMedia || slots.append);
            const hasPrependMedia = !!(props.prependAvatar || props.prependIcon);
            const hasPrepend = !!(hasPrependMedia || slots.prepend);
            list?.updateHasPrepend(hasPrepend);
            if (props.activeColor && !warnedActiveColor && import.meta.env.DEV) {
                warnedActiveColor = true;
                console.warn('[App] active-color est obsolète (Vuetify) : utiliser color ou base-color');
            }
            return withDirectives(
                h(
                    Tag as string,
                    mergeProps(link.linkProps, {
                        ref: rootEl,
                        id: props.index !== undefined && list ? `v-list-item-${list.uid}-${props.index}` : undefined,
                        class: [
                            'v-list-item',
                            {
                                'v-list-item--active': isActive.value,
                                'v-list-item--disabled': props.disabled,
                                'v-list-item--link': isClickable.value,
                                'v-list-item--nav': props.nav,
                                'v-list-item--prepend': !hasPrepend && list?.hasPrepend.value,
                                'v-list-item--slim': props.slim,
                                'v-list-item--focus-visible': isTracked.value,
                                [`${props.activeClass}`]: props.activeClass && isActive.value
                            },
                            themeClasses.value,
                            borderClasses.value,
                            colorClasses.value,
                            densityClasses.value,
                            elevationClasses.value,
                            lineClasses.value,
                            roundedClasses.value,
                            variantClasses.value,
                            props.class
                        ],
                        style: [
                            { '--v-list-prepend-gap': convertToUnit(props.prependGap) },
                            colorStyles.value,
                            dimensionStyles.value,
                            props.style
                        ],
                        tabindex: props.tabindex ?? (isClickable.value ? (list ? -2 : 0) : undefined),
                        'aria-selected': ariaSelected.value,
                        role: role.value,
                        onClick,
                        onKeydown: isClickable.value && !isLink.value && onKeyDown
                    }),
                    {
                        default: () => [
                            genOverlays(!!(isClickable.value || isActive.value), 'v-list-item'),
                            hasPrepend &&
                                h('div', { key: 'prepend', class: 'v-list-item__prepend' }, [
                                    !slots.prepend
                                        ? h(Fragment, null, [
                                              props.prependAvatar &&
                                                  h(AppAvatar, {
                                                      key: 'prepend-avatar',
                                                      density: props.density,
                                                      image: props.prependAvatar
                                                  }),
                                              props.prependIcon &&
                                                  h(AppIcon, { key: 'prepend-icon', density: props.density, icon: props.prependIcon })
                                          ])
                                        : h(
                                              KitDefaultsProvider,
                                              {
                                                  key: 'prepend-defaults',
                                                  defaults: {
                                                      VAvatar: { density: props.density, image: props.prependAvatar },
                                                      VIcon: { density: props.density, icon: props.prependIcon },
                                                      VListItemAction: { start: true },
                                                      VCheckboxBtn: { density: props.density }
                                                  }
                                              },
                                              { default: () => [slots.prepend?.(slotProps.value)] }
                                          ),
                                    h('div', { class: 'v-list-item__spacer' })
                                ]),
                            h('div', { class: 'v-list-item__content', 'data-no-activator': '' }, [
                                hasTitle &&
                                    h(
                                        KitListItemTitle,
                                        { key: 'title' },
                                        { default: () => [slots.title?.({ title: props.title }) ?? toDisplayString(props.title)] }
                                    ),
                                hasSubtitle &&
                                    h(
                                        KitListItemSubtitle,
                                        { key: 'subtitle' },
                                        {
                                            default: () => [
                                                slots.subtitle?.({ subtitle: props.subtitle }) ?? toDisplayString(props.subtitle)
                                            ]
                                        }
                                    ),
                                slots.default?.(slotProps.value)
                            ]),
                            hasAppend &&
                                h('div', { key: 'append', class: 'v-list-item__append' }, [
                                    !slots.append
                                        ? h(Fragment, null, [
                                              props.appendIcon &&
                                                  h(AppIcon, { key: 'append-icon', density: props.density, icon: props.appendIcon }),
                                              props.appendAvatar &&
                                                  h(AppAvatar, { key: 'append-avatar', density: props.density, image: props.appendAvatar })
                                          ])
                                        : h(
                                              KitDefaultsProvider,
                                              {
                                                  key: 'append-defaults',
                                                  defaults: {
                                                      VAvatar: { density: props.density, image: props.appendAvatar },
                                                      VIcon: { density: props.density, icon: props.appendIcon },
                                                      VListItemAction: { end: true },
                                                      VCheckboxBtn: { density: props.density }
                                                  }
                                              },
                                              { default: () => [slots.append?.(slotProps.value)] }
                                          ),
                                    h('div', { class: 'v-list-item__spacer' })
                                ])
                        ]
                    }
                ),
                [[vRipple, isClickable.value && rippleOptions.value]]
            );
        };
    }
});
</script>
