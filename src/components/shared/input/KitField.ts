import 'vuetify/lib/components/VField/VField.css';
import {
    computed,
    defineComponent,
    h,
    mergeProps,
    ref,
    toRef,
    useId,
    vShow,
    watch,
    withDirectives,
    Fragment,
    type ComponentPublicInstance,
    type PropType
} from 'vue';
import KitFieldLabel from './KitFieldLabel';
import { IconValueProp, type IconValue } from '@/components/shared/icon/iconComponents';
import { animate, Box, nullifyTransforms, standardEasing } from '@/components/shared/kit/animation';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { ExpandXTransition } from '@/components/shared/kit/expandTransition';
import { eventProp, forwardedKeys } from '@/components/shared/kit/inputHelpers';
import { LoaderSlot, loaderProps, useLoader } from '@/components/shared/kit/loader';
import { PREFERS_REDUCED_MOTION } from '@/components/shared/kit/observers';
import { componentProps, convertToUnit, roundedProps, useBackgroundColor, useRounded, useTextColor } from '@/components/shared/kit/styling';
import { provideTheme, themeProps, useRtl } from '@/components/shared/kit/theme';
import { focusProps, useFocus } from '@/components/shared/kit/validation';
import { useInputIcon } from './inputIcon';

const allowedVariants = ['underlined', 'outlined', 'filled', 'solo', 'solo-inverted', 'solo-filled', 'plain'] as const;
export type FieldVariant = (typeof allowedVariants)[number];

/** Props d'apparence d'un champ, communes aux champs texte, zones de texte et listes (`makeVFieldProps`). */
export const kitFieldProps = {
    appendInnerIcon: IconValueProp,
    bgColor: String,
    clearable: Boolean,
    clearIcon: { type: IconValueProp, default: '$clear' as IconValue },
    active: Boolean,
    centerAffix: { type: Boolean, default: undefined },
    color: String,
    baseColor: String,
    dirty: Boolean,
    disabled: { type: Boolean as PropType<boolean | null>, default: null },
    glow: Boolean,
    error: Boolean,
    flat: Boolean,
    iconColor: [Boolean, String],
    label: String,
    persistentClear: Boolean,
    prependInnerIcon: IconValueProp,
    reverse: Boolean,
    singleLine: Boolean,
    variant: {
        type: String as PropType<FieldVariant>,
        default: 'filled',
        validator: (v: unknown) => allowedVariants.includes(v as FieldVariant)
    },
    'onClick:clear': eventProp,
    'onClick:appendInner': eventProp,
    'onClick:prependInner': eventProp,
    ...componentProps,
    ...loaderProps,
    ...roundedProps,
    ...themeProps
};

const ownProps = { id: String, details: Boolean, labelId: String, ...focusProps, ...kitFieldProps };

/** Props que les champs passent à leur pièce `KitField` (`VField.filterProps`). */
export const KIT_FIELD_KEYS = forwardedKeys(ownProps);

/**
 * Habillage d'un champ (`v-field`), pièce interne maison (sortie de Vuetify, phase 4) : reprise de `VField` de Vuetify
 * 3.12.8 (licence MIT) — fond, contour et encoche, libellé flottant animé, icônes intérieures, bouton d'effacement.
 */
export default defineComponent({
    name: 'KitField',
    inheritAttrs: false,
    props: { ...ownProps, ...asProp },
    emits: ['update:focused', 'update:modelValue'],
    setup(rawProps, { attrs, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VField');
        const { themeClasses } = provideTheme(props);
        const { loaderClasses } = useLoader(props, 'v-field');
        const { focusClasses, isFocused, focus, blur } = useFocus(props, 'v-field');
        const { InputIcon } = useInputIcon(props);
        const { roundedClasses } = useRounded(props, 'v-field');
        const { rtlClasses } = useRtl();

        const isActive = toRef(() => props.dirty || props.active);
        const hasLabel = toRef(() => !!(props.label || slots.label));
        const hasFloatingLabel = toRef(() => !props.singleLine && hasLabel.value);
        const uid = useId();
        const id = computed(() => props.id || `input-${uid}`);
        const messagesId = toRef(() => (!props.details ? undefined : `${id.value}-messages`));
        const labelRef = ref<ComponentPublicInstance>();
        const floatingLabelRef = ref<ComponentPublicInstance>();
        const controlRef = ref<HTMLElement>();
        const isPlainOrUnderlined = computed(() => ['plain', 'underlined'].includes(props.variant));
        const color = computed(() =>
            props.error || props.disabled ? undefined : isActive.value && isFocused.value ? props.color : props.baseColor
        );
        const iconColor = computed(() => {
            if (!props.iconColor || (props.glow && !isFocused.value)) return undefined;
            return props.iconColor === true ? color.value : props.iconColor;
        });
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() => props.bgColor);
        const { textColorClasses, textColorStyles } = useTextColor(color);

        // Passage du libellé entre sa place dans le champ et l'encoche du contour.
        watch(
            isActive,
            (val) => {
                if (!hasFloatingLabel.value || PREFERS_REDUCED_MOTION()) return;
                const el = labelRef.value!.$el as HTMLElement;
                const targetEl = floatingLabelRef.value!.$el as HTMLElement;
                requestAnimationFrame(() => {
                    const rect = nullifyTransforms(el);
                    const targetRect = new Box(targetEl);
                    const x = targetRect.x - rect.x;
                    const y = targetRect.y - rect.y - (rect.height / 2 - targetRect.height / 2);
                    const targetWidth = targetRect.width / 0.75;
                    const width = Math.abs(targetWidth - rect.width) > 1 ? { maxWidth: convertToUnit(targetWidth) } : undefined;
                    const style = getComputedStyle(el);
                    const targetStyle = getComputedStyle(targetEl);
                    const duration = parseFloat(style.transitionDuration) * 1000 || 150;
                    const scale = parseFloat(targetStyle.getPropertyValue('--v-field-label-scale'));
                    const labelColor = targetStyle.getPropertyValue('color');
                    el.style.visibility = 'visible';
                    targetEl.style.visibility = 'hidden';
                    animate(
                        el,
                        {
                            transform: `translate(${x}px, ${y}px) scale(${scale})`,
                            color: labelColor,
                            ...width
                        } as PropertyIndexedKeyframes,
                        { duration, easing: standardEasing, direction: val ? 'normal' : 'reverse' }
                    ).finished.then(() => {
                        el.style.removeProperty('visibility');
                        targetEl.style.removeProperty('visibility');
                    });
                });
            },
            { flush: 'post' }
        );

        const slotProps = computed(() => ({ isActive, isFocused, controlRef, iconColor, blur, focus }));
        const floatingLabelProps = toRef(() => {
            const ariaHidden = !isActive.value;
            return { 'aria-hidden': ariaHidden, for: ariaHidden ? undefined : id.value };
        });
        const mainLabelProps = toRef(() => {
            const ariaHidden = hasFloatingLabel.value && isActive.value;
            return { 'aria-hidden': ariaHidden, for: ariaHidden ? undefined : id.value };
        });
        function onClick(e: MouseEvent) {
            if (e.target !== document.activeElement) e.preventDefault();
        }

        expose({ controlRef, fieldIconColor: iconColor });
        provideSubDefaults();

        return () => {
            const isOutlined = props.variant === 'outlined';
            const hasPrepend = !!(slots['prepend-inner'] || props.prependInnerIcon);
            const hasClear = !!(props.clearable || slots.clear) && !props.disabled;
            const hasAppend = !!(slots['append-inner'] || props.appendInnerIcon || hasClear);
            const label = () =>
                slots.label ? slots.label({ ...slotProps.value, label: props.label, props: { for: id.value } }) : props.label;
            return h(
                'div',
                mergeProps(
                    {
                        class: [
                            'v-field',
                            {
                                'v-field--active': isActive.value,
                                'v-field--appended': hasAppend,
                                'v-field--center-affix': props.centerAffix ?? !isPlainOrUnderlined.value,
                                'v-field--disabled': props.disabled,
                                'v-field--dirty': props.dirty,
                                'v-field--error': props.error,
                                'v-field--glow': props.glow,
                                'v-field--flat': props.flat,
                                'v-field--has-background': !!props.bgColor,
                                'v-field--persistent-clear': props.persistentClear,
                                'v-field--prepended': hasPrepend,
                                'v-field--reverse': props.reverse,
                                'v-field--single-line': props.singleLine,
                                'v-field--no-label': !label(),
                                [`v-field--variant-${props.variant}`]: true
                            },
                            themeClasses.value,
                            backgroundColorClasses.value,
                            focusClasses.value,
                            loaderClasses.value,
                            roundedClasses.value,
                            rtlClasses.value,
                            props.class
                        ],
                        style: [backgroundColorStyles.value, props.style],
                        onClick
                    } as Record<string, unknown>,
                    attrs
                ),
                [
                    h('div', { class: 'v-field__overlay' }),
                    h(
                        LoaderSlot,
                        {
                            name: 'v-field',
                            active: !!props.loading,
                            color: props.error ? 'error' : typeof props.loading === 'string' ? props.loading : props.color
                        },
                        { default: slots.loader }
                    ),
                    hasPrepend &&
                        h('div', { key: 'prepend', class: 'v-field__prepend-inner' }, [
                            slots['prepend-inner']
                                ? slots['prepend-inner'](slotProps.value)
                                : props.prependInnerIcon &&
                                  h(InputIcon, { key: 'prepend-icon', name: 'prependInner', color: iconColor.value })
                        ]),
                    h('div', { class: 'v-field__field', 'data-no-activator': '' }, [
                        ['filled', 'solo', 'solo-inverted', 'solo-filled'].includes(props.variant) &&
                            hasFloatingLabel.value &&
                            h(
                                KitFieldLabel,
                                mergeProps(
                                    { key: 'floating-label', ref: floatingLabelRef, class: [textColorClasses.value], floating: true },
                                    floatingLabelProps.value,
                                    { style: textColorStyles.value }
                                ),
                                { default: () => [label()] }
                            ),
                        hasLabel.value &&
                            h(KitFieldLabel, mergeProps({ key: 'label', ref: labelRef, id: props.labelId }, mainLabelProps.value), {
                                default: () => [label()]
                            }),
                        slots.default?.({
                            ...slotProps.value,
                            props: { id: id.value, class: 'v-field__input', 'aria-describedby': messagesId.value },
                            focus,
                            blur
                        }) ?? h('div', { id: id.value, class: 'v-field__input', 'aria-describedby': messagesId.value })
                    ]),
                    hasClear &&
                        h(
                            ExpandXTransition,
                            { key: 'clear' },
                            {
                                default: () => [
                                    withDirectives(
                                        h(
                                            'div',
                                            {
                                                class: 'v-field__clearable',
                                                onMousedown: (e: MouseEvent) => {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                }
                                            },
                                            [
                                                h(
                                                    KitDefaultsProvider,
                                                    { defaults: { VIcon: { icon: props.clearIcon } } },
                                                    {
                                                        default: () => [
                                                            slots.clear
                                                                ? slots.clear({
                                                                      ...slotProps.value,
                                                                      props: {
                                                                          onFocus: focus,
                                                                          onBlur: blur,
                                                                          onClick: props['onClick:clear'],
                                                                          tabindex: -1
                                                                      }
                                                                  })
                                                                : h(InputIcon, {
                                                                      name: 'clear',
                                                                      onFocus: focus,
                                                                      onBlur: blur,
                                                                      tabindex: -1
                                                                  })
                                                        ]
                                                    }
                                                )
                                            ]
                                        ),
                                        [[vShow, props.dirty]]
                                    )
                                ]
                            }
                        ),
                    hasAppend &&
                        h('div', { key: 'append', class: 'v-field__append-inner' }, [
                            slots['append-inner']
                                ? slots['append-inner'](slotProps.value)
                                : props.appendInnerIcon && h(InputIcon, { key: 'append-icon', name: 'appendInner', color: iconColor.value })
                        ]),
                    h('div', { class: ['v-field__outline', textColorClasses.value], style: textColorStyles.value }, [
                        isOutlined &&
                            h(Fragment, null, [
                                h('div', { class: 'v-field__outline__start' }),
                                hasFloatingLabel.value &&
                                    h('div', { class: 'v-field__outline__notch' }, [
                                        h(KitFieldLabel, mergeProps({ ref: floatingLabelRef, floating: true }, floatingLabelProps.value), {
                                            default: () => [label()]
                                        })
                                    ]),
                                h('div', { class: 'v-field__outline__end' })
                            ]),
                        isPlainOrUnderlined.value &&
                            hasFloatingLabel.value &&
                            h(KitFieldLabel, mergeProps({ ref: floatingLabelRef, floating: true }, floatingLabelProps.value), {
                                default: () => [label()]
                            })
                    ])
                ]
            );
        };
    }
});
