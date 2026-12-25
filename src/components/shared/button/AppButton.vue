<script lang="ts">
/**
 * Bouton (`app-button`), maison : reprise de `VBtn` de Vuetify 3.12.8 (licence MIT), même DOM,
 * lien, icônes, chargement, voiles, onde et inscription dans un groupe (`app-button-toggle`). Usages :
 * docs/components/composants-maison.md.
 */
import '@/scss/components/button.css';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import AppProgressCircular from '@/components/shared/progress/AppProgressCircular.vue';
import { loaderProps, useLoader } from '@/components/shared/kit/loader';
import { vRipple } from '@/components/shared/kit/ripple';
import { computed, defineComponent, h, mergeProps, toDisplayString, toRef, withDirectives, type PropType } from 'vue';
import { IconValueProp, type IconValue } from '@/components/shared/icon/iconComponents';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { BTN_TOGGLE_SYMBOL, groupItemProps, useGroupItem, useSelectLink } from '@/components/shared/kit/group';
import { routerProps, useLink } from '@/components/shared/kit/link';
import {
    borderProps,
    componentProps,
    densityProps,
    dimensionProps,
    elevationProps,
    genOverlays,
    locationProps,
    positionProps,
    roundedProps,
    sizeProps,
    useBorder,
    useDensity,
    useDimension,
    useElevation,
    useLocation,
    usePosition,
    useRounded,
    useSize,
    useVariant,
    variantProps,
    type Variant
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps } from '@/components/shared/kit/theme';

export default defineComponent({
    name: 'AppButton',
    props: {
        active: { type: Boolean, default: undefined },
        activeColor: String,
        baseColor: String,
        symbol: { type: null, default: BTN_TOGGLE_SYMBOL },
        flat: Boolean,
        icon: [Boolean, String, Function, Object, Array] as PropType<boolean | IconValue>,
        prependIcon: IconValueProp,
        appendIcon: IconValueProp,
        block: Boolean,
        readonly: Boolean,
        slim: Boolean,
        stacked: Boolean,
        spaced: String,
        ripple: { type: [Boolean, Object] as PropType<boolean | { class?: string }>, default: true },
        text: { type: [String, Number, Boolean], default: undefined },
        ...borderProps,
        ...componentProps,
        ...densityProps(),
        ...dimensionProps,
        ...elevationProps,
        ...groupItemProps,
        ...loaderProps,
        ...locationProps(),
        ...positionProps,
        ...roundedProps,
        ...routerProps,
        ...sizeProps(),
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'button' },
        ...themeProps,
        ...variantProps('elevated'),
        ...asProp
    },
    emits: ['group:selected'],
    setup(rawProps, { attrs, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppButton');
        const { themeClasses } = provideTheme(props);
        const { borderClasses } = useBorder(props, 'app-button');
        const { densityClasses } = useDensity(props, 'app-button');
        const { dimensionStyles } = useDimension(props);
        const { elevationClasses } = useElevation(props);
        const { loaderClasses } = useLoader(props, 'app-button');
        const { locationStyles } = useLocation(props);
        const { positionClasses } = usePosition(props, 'app-button');
        const { roundedClasses } = useRounded(props, 'app-button');
        const { sizeClasses, sizeStyles } = useSize(props, 'app-button');
        const group = useGroupItem(props, props.symbol as symbol, false);
        const link = useLink(props, attrs);

        const isActive = computed(() => {
            if (props.active !== undefined) return props.active;
            if (link.isRouterLink.value) return link.isActive?.value;
            return group?.isSelected.value;
        });
        const color = toRef(() => (isActive.value ? (props.activeColor ?? props.color) : props.color));
        const buttonVariant = computed(() => {
            const showColor = (group?.isSelected.value && (!link.isLink.value || link.isActive?.value)) || !group || link.isActive?.value;
            return {
                color: showColor ? (color.value ?? props.baseColor) : props.baseColor,
                variant: props.variant as Variant
            };
        });
        const { colorClasses, colorStyles, variantClasses } = useVariant(buttonVariant, 'app-button');
        const isDisabled = computed(() => group?.disabled.value || props.disabled);
        const isElevated = toRef(() => props.variant === 'elevated' && !(props.disabled || props.flat || props.border));
        const valueAttr = computed(() => {
            if (props.value === undefined || typeof props.value === 'symbol') return undefined;
            return Object(props.value) === props.value ? JSON.stringify(props.value, null, 0) : props.value;
        });

        function onClick(e: MouseEvent) {
            if (
                isDisabled.value ||
                (link.isLink.value && (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || attrs.target === '_blank'))
            )
                return;
            if (link.isRouterLink.value) {
                link.navigate.value?.(e);
            } else {
                // L'état actif des liens d'un groupe passe par `useSelectLink`.
                group?.toggle();
            }
        }
        useSelectLink(link, group?.select);
        expose({ group });
        provideSubDefaults();

        return () => {
            const Tag = link.isLink.value ? 'a' : props.tag;
            const hasPrepend = !!(props.prependIcon || slots.prepend);
            const hasAppend = !!(props.appendIcon || slots.append);
            const hasIcon = !!(props.icon && props.icon !== true);
            return withDirectives(
                h(
                    Tag as string,
                    mergeProps(link.linkProps, {
                        type: Tag === 'a' ? undefined : 'button',
                        class: [
                            'app-button',
                            group?.selectedClass.value,
                            {
                                'app-button--active': isActive.value,
                                'app-button--block': props.block,
                                'app-button--disabled': isDisabled.value,
                                'app-button--elevated': isElevated.value,
                                'app-button--flat': props.flat,
                                'app-button--icon': !!props.icon,
                                'app-button--loading': props.loading,
                                'app-button--readonly': props.readonly,
                                'app-button--slim': props.slim,
                                'app-button--stacked': props.stacked
                            },
                            props.spaced ? ['app-button--spaced', `app-button--spaced-${props.spaced}`] : [],
                            themeClasses.value,
                            borderClasses.value,
                            colorClasses.value,
                            densityClasses.value,
                            elevationClasses.value,
                            loaderClasses.value,
                            positionClasses.value,
                            roundedClasses.value,
                            sizeClasses.value,
                            variantClasses.value,
                            props.class
                        ],
                        style: [colorStyles.value, dimensionStyles.value, locationStyles.value, sizeStyles.value, props.style],
                        'aria-busy': props.loading ? true : undefined,
                        disabled: (isDisabled.value && Tag !== 'a') || undefined,
                        tabindex: props.loading || props.readonly ? -1 : undefined,
                        onClick,
                        value: valueAttr.value
                    }),
                    {
                        default: () => [
                            genOverlays(true, 'app-button'),
                            !props.icon &&
                                hasPrepend &&
                                h('span', { key: 'prepend', class: 'app-button__prepend' }, [
                                    !slots.prepend
                                        ? h(AppIcon, { key: 'prepend-icon', icon: props.prependIcon })
                                        : h(
                                              KitDefaultsProvider,
                                              {
                                                  key: 'prepend-defaults',
                                                  disabled: !props.prependIcon,
                                                  defaults: { AppIcon: { icon: props.prependIcon } }
                                              },
                                              slots.prepend
                                          )
                                ]),
                            h('span', { class: 'app-button__content', 'data-no-activator': '' }, [
                                !slots.default && hasIcon
                                    ? h(AppIcon, { key: 'content-icon', icon: props.icon as IconValue })
                                    : h(
                                          KitDefaultsProvider,
                                          { key: 'content-defaults', disabled: !hasIcon, defaults: { AppIcon: { icon: props.icon } } },
                                          { default: () => [slots.default?.() ?? toDisplayString(props.text)] }
                                      )
                            ]),
                            !props.icon &&
                                hasAppend &&
                                h('span', { key: 'append', class: 'app-button__append' }, [
                                    !slots.append
                                        ? h(AppIcon, { key: 'append-icon', icon: props.appendIcon })
                                        : h(
                                              KitDefaultsProvider,
                                              {
                                                  key: 'append-defaults',
                                                  disabled: !props.appendIcon,
                                                  defaults: { AppIcon: { icon: props.appendIcon } }
                                              },
                                              slots.append
                                          )
                                ]),
                            !!props.loading &&
                                h('span', { key: 'loader', class: 'app-button__loader' }, [
                                    slots.loader?.() ??
                                        h(AppProgressCircular, {
                                            // Le bouton annonce déjà l'attente (`aria-busy`).
                                            'aria-hidden': 'true',
                                            color: typeof props.loading === 'boolean' ? undefined : props.loading,
                                            indeterminate: true,
                                            width: '2'
                                        })
                                ])
                        ]
                    }
                ),
                [[vRipple, !isDisabled.value && props.ripple, '', { center: !!props.icon }]]
            );
        };
    }
});
</script>
