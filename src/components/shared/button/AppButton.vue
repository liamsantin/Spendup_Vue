<script lang="ts">
/**
 * Bouton (`v-btn`), maison (sortie de Vuetify, phase 3) : reprise de `VBtn` de Vuetify 3.12.8 (licence MIT), mêmes
 * classes, lien, icônes, chargement, voiles, onde et inscription dans un groupe (`v-btn-toggle`). Usages :
 * docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VBtn/VBtn.css';
// Styles chargés par `VBtn` dans Vuetify (groupe de boutons, importé pour sa clé de groupe), dans le même ordre.
import 'vuetify/lib/components/VBtnToggle/VBtnToggle.css';
import 'vuetify/lib/components/VBtnGroup/VBtnGroup.css';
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
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VBtn');
        const { themeClasses } = provideTheme(props);
        const { borderClasses } = useBorder(props, 'v-btn');
        const { densityClasses } = useDensity(props, 'v-btn');
        const { dimensionStyles } = useDimension(props);
        const { elevationClasses } = useElevation(props);
        const { loaderClasses } = useLoader(props, 'v-btn');
        const { locationStyles } = useLocation(props);
        const { positionClasses } = usePosition(props, 'v-btn');
        const { roundedClasses } = useRounded(props, 'v-btn');
        const { sizeClasses, sizeStyles } = useSize(props, 'v-btn');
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
        const { colorClasses, colorStyles, variantClasses } = useVariant(buttonVariant, 'v-btn');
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
                // Comme Vuetify : l'état actif des liens d'un groupe passe par `useSelectLink`.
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
                            'v-btn',
                            group?.selectedClass.value,
                            {
                                'v-btn--active': isActive.value,
                                'v-btn--block': props.block,
                                'v-btn--disabled': isDisabled.value,
                                'v-btn--elevated': isElevated.value,
                                'v-btn--flat': props.flat,
                                'v-btn--icon': !!props.icon,
                                'v-btn--loading': props.loading,
                                'v-btn--readonly': props.readonly,
                                'v-btn--slim': props.slim,
                                'v-btn--stacked': props.stacked
                            },
                            props.spaced ? ['v-btn--spaced', `v-btn--spaced-${props.spaced}`] : [],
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
                            genOverlays(true, 'v-btn'),
                            !props.icon &&
                                hasPrepend &&
                                h('span', { key: 'prepend', class: 'v-btn__prepend' }, [
                                    !slots.prepend
                                        ? h(AppIcon, { key: 'prepend-icon', icon: props.prependIcon })
                                        : h(
                                              KitDefaultsProvider,
                                              {
                                                  key: 'prepend-defaults',
                                                  disabled: !props.prependIcon,
                                                  defaults: { VIcon: { icon: props.prependIcon } }
                                              },
                                              slots.prepend
                                          )
                                ]),
                            h('span', { class: 'v-btn__content', 'data-no-activator': '' }, [
                                !slots.default && hasIcon
                                    ? h(AppIcon, { key: 'content-icon', icon: props.icon as IconValue })
                                    : h(
                                          KitDefaultsProvider,
                                          { key: 'content-defaults', disabled: !hasIcon, defaults: { VIcon: { icon: props.icon } } },
                                          { default: () => [slots.default?.() ?? toDisplayString(props.text)] }
                                      )
                            ]),
                            !props.icon &&
                                hasAppend &&
                                h('span', { key: 'append', class: 'v-btn__append' }, [
                                    !slots.append
                                        ? h(AppIcon, { key: 'append-icon', icon: props.appendIcon })
                                        : h(
                                              KitDefaultsProvider,
                                              {
                                                  key: 'append-defaults',
                                                  disabled: !props.appendIcon,
                                                  defaults: { VIcon: { icon: props.appendIcon } }
                                              },
                                              slots.append
                                          )
                                ]),
                            !!props.loading &&
                                h('span', { key: 'loader', class: 'v-btn__loader' }, [
                                    slots.loader?.() ??
                                        h(AppProgressCircular, {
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
