import '@/scss/components/alert.css';
// Bouton de fermeture : ses styles passent après ceux de l’alerte.
import AppButton from '@/components/shared/button/AppButton.vue';
import { defineComponent, h, mergeProps, toRef, type PropType } from 'vue';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import { IconValueProp, type IconValue } from '@/components/shared/icon/iconComponents';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { createSimpleFunctional } from '@/components/shared/kit/simpleFunctional';
import {
    componentProps,
    densityProps,
    dimensionProps,
    elevationProps,
    genOverlays,
    locationProps,
    positionProps,
    roundedProps,
    useDensity,
    useDimension,
    useElevation,
    useLocation,
    usePosition,
    useRounded,
    useTextColor,
    useVariant,
    variantProps,
    type Variant
} from '@/components/shared/kit/styling';
import { provideTheme, themeProps, useLocale } from '@/components/shared/kit/theme';

/**
 * Alerte maison : reprise de `VAlert` et `VAlertTitle` de Vuetify 3.12.8 (licence MIT),
 * même DOM, bordure, icône du type, titre, texte et bouton de fermeture. Rendue par `AppAlert`.
 */

const ALLOWED_TYPES = ['success', 'info', 'warning', 'error'];

export const KitAlertTitle = createSimpleFunctional('kit-alert-title', 'div', 'KitAlertTitle', 'KitAlertTitle');

export default defineComponent({
    name: 'KitAlert',
    props: {
        border: {
            type: [Boolean, String] as PropType<boolean | 'top' | 'end' | 'bottom' | 'start'>,
            validator: (val: unknown) => typeof val === 'boolean' || ['top', 'end', 'bottom', 'start'].includes(val as string)
        },
        borderColor: String,
        closable: Boolean,
        closeIcon: { type: IconValueProp, default: '$close' },
        closeLabel: { type: String, default: '$ui.close' },
        icon: { type: [Boolean, String, Function, Object, Array] as PropType<false | IconValue | null>, default: null },
        modelValue: { type: Boolean, default: true },
        prominent: Boolean,
        title: String,
        text: String,
        type: {
            type: String as PropType<'success' | 'info' | 'warning' | 'error'>,
            validator: (val: unknown) => ALLOWED_TYPES.includes(val as string)
        },
        ...componentProps,
        ...densityProps(),
        ...dimensionProps,
        ...elevationProps,
        iconSize: [Number, String],
        iconSizes: {
            type: Array as PropType<[string, number][]>,
            default: () => [
                ['x-small', 10],
                ['small', 16],
                ['default', 24],
                ['large', 28],
                ['x-large', 32]
            ]
        },
        ...locationProps(),
        ...positionProps,
        ...roundedProps,
        tag: { type: [String, Object, Function] as PropType<string | object>, default: 'div' },
        ...themeProps,
        ...variantProps('flat'),
        ...asProp
    },
    emits: ['click:close', 'update:modelValue'],
    setup(rawProps, { emit, slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitAlert');
        const isActive = useProxiedModel<boolean>(props, 'modelValue');
        const icon = toRef(() => {
            if (props.icon === false) return undefined;
            if (!props.type) return props.icon;
            return props.icon ?? `$${props.type}`;
        });
        // Tailles d’icône par densité.
        const iconSize = toRef(() => {
            const iconSizeMap = new Map(props.iconSizes);
            const size = props.iconSize ?? (props.prominent ? 44 : undefined) ?? 'default';
            return iconSizeMap.has(size as string) ? iconSizeMap.get(size as string) : size;
        });
        const { themeClasses } = provideTheme(props);
        const { colorClasses, colorStyles, variantClasses } = useVariant(
            () => ({ color: props.color ?? props.type, variant: props.variant as Variant }),
            'kit-alert'
        );
        const { densityClasses } = useDensity(props, 'kit-alert');
        const { dimensionStyles } = useDimension(props);
        const { elevationClasses } = useElevation(props);
        const { locationStyles } = useLocation(props);
        const { positionClasses } = usePosition(props, 'kit-alert');
        const { roundedClasses } = useRounded(props, 'kit-alert');
        const { textColorClasses, textColorStyles } = useTextColor(() => props.borderColor);
        const { t } = useLocale();
        const closeProps = toRef(() => ({
            'aria-label': t(props.closeLabel),
            onClick(e: MouseEvent) {
                isActive.value = false;
                emit('click:close', e);
            }
        }));
        provideSubDefaults();

        return () => {
            const hasPrepend = !!(slots.prepend || icon.value);
            const hasTitle = !!(slots.title || props.title);
            const hasClose = !!(slots.close || props.closable);
            const iconProps = {
                density: props.density,
                icon: icon.value,
                size: props.iconSize || props.prominent ? iconSize.value : undefined
            };
            return (
                isActive.value &&
                h(
                    props.tag as string,
                    {
                        class: [
                            'kit-alert',
                            props.border && {
                                'kit-alert--border': !!props.border,
                                [`kit-alert--border-${props.border === true ? 'start' : props.border}`]: true
                            },
                            { 'kit-alert--prominent': props.prominent },
                            themeClasses.value,
                            colorClasses.value,
                            densityClasses.value,
                            elevationClasses.value,
                            positionClasses.value,
                            roundedClasses.value,
                            variantClasses.value,
                            props.class
                        ],
                        style: [colorStyles.value, dimensionStyles.value, locationStyles.value, props.style],
                        role: 'alert'
                    },
                    {
                        default: () => [
                            genOverlays(false, 'kit-alert'),
                            props.border &&
                                h('div', {
                                    key: 'border',
                                    class: ['kit-alert__border', textColorClasses.value],
                                    style: textColorStyles.value
                                }),
                            hasPrepend &&
                                h('div', { key: 'prepend', class: 'kit-alert__prepend' }, [
                                    !slots.prepend
                                        ? h(AppIcon, mergeProps({ key: 'prepend-icon' }, iconProps))
                                        : h(
                                              KitDefaultsProvider,
                                              { key: 'prepend-defaults', disabled: !icon.value, defaults: { AppIcon: { ...iconProps } } },
                                              slots.prepend
                                          )
                                ]),
                            h('div', { class: 'kit-alert__content' }, [
                                hasTitle && h(KitAlertTitle, { key: 'title' }, { default: () => [slots.title?.() ?? props.title] }),
                                slots.text?.() ?? props.text,
                                slots.default?.()
                            ]),
                            slots.append && h('div', { key: 'append', class: 'kit-alert__append' }, [slots.append()]),
                            hasClose &&
                                h('div', { key: 'close', class: 'kit-alert__close' }, [
                                    !slots.close
                                        ? h(
                                              AppButton,
                                              mergeProps(
                                                  { key: 'close-btn', icon: props.closeIcon, size: 'x-small', variant: 'text' },
                                                  closeProps.value
                                              )
                                          )
                                        : h(
                                              KitDefaultsProvider,
                                              {
                                                  key: 'close-defaults',
                                                  defaults: { AppButton: { icon: props.closeIcon, size: 'x-small', variant: 'text' } }
                                              },
                                              { default: () => [slots.close?.({ props: closeProps.value })] }
                                          )
                                ])
                        ]
                    }
                )
            );
        };
    }
});
