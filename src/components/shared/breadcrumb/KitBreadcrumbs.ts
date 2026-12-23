import '@/scss/components/breadcrumbs.css';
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
 * Fil d'Ariane maison : reprise de `VBreadcrumbs`, `VBreadcrumbsItem` et
 * `VBreadcrumbsDivider` de Vuetify 3.12.8 (licence MIT), mêmes éléments `ul` / `li`, liens et séparateurs. Rendu par
 * `AppBreadcrumb`.
 */

type BreadcrumbItem = string | (Record<string, unknown> & { title?: string });

export const KitBreadcrumbsDivider = defineComponent({
    name: 'KitBreadcrumbsDivider',
    props: { divider: [Number, String], ...componentProps, ...asProp },
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitBreadcrumbsDivider');
        provideSubDefaults();
        return () =>
            h('li', { 'aria-hidden': 'true', class: ['kit-breadcrumbs-divider', props.class], style: props.style }, [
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
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitBreadcrumbsItem');
        const link = useLink(props, attrs);
        const isActive = computed(() => props.active || link.isActive?.value);
        // Largeurs seulement (`width`, `maxWidth`).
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
                        'kit-breadcrumbs-item',
                        {
                            'kit-breadcrumbs-item--active': isActive.value,
                            'kit-breadcrumbs-item--disabled': props.disabled,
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
                            : h('a', mergeProps({ class: 'kit-breadcrumbs-item--link', onClick: link.navigate.value }, link.linkProps), [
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
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitBreadcrumbs');
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.bgColor);
        const { densityClasses } = useDensity(props, 'kit-breadcrumbs');
        const { roundedClasses } = useRounded(props, 'kit-breadcrumbs');
        provideDefaults({
            KitBreadcrumbsDivider: { divider: toRef(() => props.divider) },
            KitBreadcrumbsItem: {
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
                    class: ['kit-breadcrumbs', backgroundColorClasses.value, densityClasses.value, roundedClasses.value, props.class],
                    style: [backgroundColorStyles.value, props.style]
                },
                {
                    default: () => [
                        hasPrepend &&
                            h('li', { key: 'prepend', class: 'kit-breadcrumbs__prepend' }, [
                                !slots.prepend
                                    ? h(AppIcon, { key: 'prepend-icon', start: true, icon: props.icon })
                                    : h(
                                          KitDefaultsProvider,
                                          {
                                              key: 'prepend-defaults',
                                              disabled: !props.icon,
                                              defaults: { AppIcon: { icon: props.icon, start: true } }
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
