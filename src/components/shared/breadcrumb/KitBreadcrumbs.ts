import 'vuetify/lib/components/VBreadcrumbs/VBreadcrumbs.css';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { computed, defineComponent, Fragment, h, mergeProps, toRef, type PropType } from 'vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { asProp, provideDefaults, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { routerProps, useLink } from '@/components/shared/kit/link';
import {
    componentProps,
    convertToUnit,
    densityProps,
    roundedProps,
    useBackgroundColor,
    useDensity,
    useRounded,
    useTextColor
} from '@/components/shared/kit/styling';

/**
 * Fil d'Ariane maison (sortie de Vuetify, phase 3) : reprise de `VBreadcrumbs`, `VBreadcrumbsItem` et
 * `VBreadcrumbsDivider` de Vuetify 3.12.8 (licence MIT), mêmes éléments `ul` / `li`, liens et séparateurs. Rendu par
 * `AppBreadcrumb`.
 */

type BreadcrumbItem = string | (Record<string, unknown> & { title?: string });

export const KitBreadcrumbsDivider = defineComponent({
    name: 'KitBreadcrumbsDivider',
    props: { divider: [Number, String], ...componentProps, ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VBreadcrumbsDivider');
        provideSubDefaults();
        return () =>
            h('li', { 'aria-hidden': 'true', class: ['v-breadcrumbs-divider', props.class], style: props.style }, [
                slots?.default?.() ?? props.divider
            ]);
    }
});

export const KitBreadcrumbsItem = defineComponent({
    name: 'KitBreadcrumbsItem',
    props: {
        active: Boolean,
        activeClass: String,
        activeColor: String,
        color: String,
        disabled: Boolean,
        title: String,
        ...componentProps,
        width: [Number, String],
        maxWidth: [Number, String],
        ...routerProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'li' },
        ...asProp
    },
    setup(rawProps, { slots, attrs }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VBreadcrumbsItem');
        const link = useLink(props, attrs);
        const isActive = computed(() => props.active || link.isActive?.value);
        // `useDimension` de Vuetify, limité à `width` / `maxWidth` comme `VBreadcrumbsItem`.
        const dimensionStyles = computed(() => {
            const styles: Record<string, string | undefined> = {};
            const maxWidth = convertToUnit(props.maxWidth);
            const width = convertToUnit(props.width);
            if (maxWidth) styles.maxWidth = maxWidth;
            if (width) styles.width = width;
            return styles;
        });
        const { textColorClasses, textColorStyles } = useTextColor(() => (isActive.value ? props.activeColor : props.color));
        provideSubDefaults();
        return () =>
            h(
                props.tag as string,
                {
                    class: [
                        'v-breadcrumbs-item',
                        {
                            'v-breadcrumbs-item--active': isActive.value,
                            'v-breadcrumbs-item--disabled': props.disabled,
                            [`${props.activeClass}`]: isActive.value && props.activeClass
                        },
                        textColorClasses.value,
                        props.class
                    ],
                    style: [textColorStyles.value, dimensionStyles.value, props.style],
                    'aria-current': isActive.value ? 'page' : undefined
                },
                {
                    default: () => [
                        !link.isLink.value
                            ? (slots.default?.() ?? props.title)
                            : h('a', mergeProps({ class: 'v-breadcrumbs-item--link', onClick: link.navigate.value }, link.linkProps), [
                                  slots.default?.() ?? props.title
                              ])
                    ]
                }
            );
    }
});

export default defineComponent({
    name: 'KitBreadcrumbs',
    props: {
        activeClass: String,
        activeColor: String,
        bgColor: String,
        color: String,
        disabled: Boolean,
        divider: { type: String, default: '/' },
        icon: IconValueProp,
        items: { type: Array as PropType<BreadcrumbItem[]>, default: () => [] },
        ...componentProps,
        ...densityProps(),
        ...roundedProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'ul' },
        ...asProp
    },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VBreadcrumbs');
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.bgColor);
        const { densityClasses } = useDensity(props, 'v-breadcrumbs');
        const { roundedClasses } = useRounded(props, 'v-breadcrumbs');
        provideDefaults({
            VBreadcrumbsDivider: { divider: toRef(() => props.divider) },
            VBreadcrumbsItem: {
                activeClass: toRef(() => props.activeClass),
                activeColor: toRef(() => props.activeColor),
                color: toRef(() => props.color),
                disabled: toRef(() => props.disabled)
            }
        });
        const items = computed(() =>
            props.items.map((item) => (typeof item === 'string' ? { item: { title: item }, raw: item } : { item, raw: item }))
        );
        provideSubDefaults();
        return () => {
            const hasPrepend = !!(slots.prepend || props.icon);
            return h(
                props.tag as string,
                {
                    class: ['v-breadcrumbs', backgroundColorClasses.value, densityClasses.value, roundedClasses.value, props.class],
                    style: [backgroundColorStyles.value, props.style]
                },
                {
                    default: () => [
                        hasPrepend &&
                            h('li', { key: 'prepend', class: 'v-breadcrumbs__prepend' }, [
                                !slots.prepend
                                    ? h(AppIcon, { key: 'prepend-icon', start: true, icon: props.icon })
                                    : h(
                                          KitDefaultsProvider,
                                          {
                                              key: 'prepend-defaults',
                                              disabled: !props.icon,
                                              defaults: { VIcon: { icon: props.icon, start: true } }
                                          },
                                          slots.prepend
                                      )
                            ]),
                        items.value.map(({ item, raw }, index, array) =>
                            h(Fragment, null, [
                                slots.item?.({ item, index }) ??
                                    h(
                                        KitBreadcrumbsItem,
                                        mergeProps(
                                            { key: index, disabled: index >= array.length - 1 },
                                            typeof item === 'string' ? { title: item } : item
                                        ),
                                        { default: slots.title ? () => slots.title?.({ item, index }) : undefined }
                                    ),
                                index < array.length - 1 &&
                                    h(KitBreadcrumbsDivider, null, {
                                        default: slots.divider ? () => slots.divider?.({ item: raw, index }) : undefined
                                    })
                            ])
                        ),
                        slots.default?.()
                    ]
                }
            );
        };
    }
});
