import 'vuetify/lib/components/VInput/VInput.css';
import { computed, defineComponent, h, toRef, useId, type PropType } from 'vue';
import { IconValueProp } from '@/components/shared/icon/iconComponents';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { eventProp, forwardedKeys } from '@/components/shared/kit/inputHelpers';
import { componentProps, densityProps, useDensity, useDimension } from '@/components/shared/kit/styling';
import { provideTheme, themeProps, useRtl } from '@/components/shared/kit/theme';
import { useValidation, validationProps } from '@/components/shared/kit/validation';
import { useInputIcon } from './inputIcon';
import KitMessages from './KitMessages';

/**
 * Cadre commun des champs (`v-input`), pièce interne maison (sortie de Vuetify, phase 4) : reprise de `VInput` de Vuetify
 * 3.12.8 (licence MIT) — icônes avant et après, zone du contrôle, messages, validation.
 */
export const kitInputProps = {
    id: String,
    appendIcon: IconValueProp,
    baseColor: String,
    centerAffix: { type: Boolean, default: true },
    color: String,
    glow: Boolean,
    iconColor: [Boolean, String],
    prependIcon: IconValueProp,
    hideDetails: [Boolean, String] as PropType<boolean | 'auto'>,
    hideSpinButtons: Boolean,
    hint: String,
    persistentHint: Boolean,
    messages: { type: [Array, String] as PropType<string | readonly string[]>, default: () => [] },
    direction: {
        type: String as PropType<'horizontal' | 'vertical'>,
        default: 'horizontal',
        validator: (v: unknown) => ['horizontal', 'vertical'].includes(v as string)
    },
    'onClick:prepend': eventProp,
    'onClick:append': eventProp,
    ...componentProps,
    ...densityProps(),
    maxWidth: [Number, String],
    minWidth: [Number, String],
    width: [Number, String],
    ...themeProps,
    ...validationProps
};

/** Props que les champs passent à leur cadre (`VInput.filterProps`). */
export const KIT_INPUT_KEYS = forwardedKeys(kitInputProps);

export default defineComponent({
    name: 'KitInput',
    props: { ...kitInputProps, ...asProp },
    emits: ['update:modelValue'],
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VInput');
        const { densityClasses } = useDensity(props, 'v-input');
        const { dimensionStyles } = useDimension(props);
        const { themeClasses } = provideTheme(props);
        const { rtlClasses } = useRtl();
        const { InputIcon } = useInputIcon(props);
        const uid = useId();
        const id = computed(() => props.id || `input-${uid}`);
        const {
            errorMessages,
            isDirty,
            isDisabled,
            isReadonly,
            isPristine,
            isValid,
            isValidating,
            reset,
            resetValidation,
            validate,
            validationClasses
        } = useValidation(props, 'v-input', id);

        const messages = computed(() => {
            if (props.errorMessages?.length || (!isPristine.value && errorMessages.value.length)) return errorMessages.value;
            if (props.hint && (props.persistentHint || props.focused)) return props.hint;
            return props.messages;
        });
        const hasMessages = toRef(() => messages.value.length > 0);
        const hasDetails = toRef(() => !props.hideDetails || (props.hideDetails === 'auto' && (hasMessages.value || !!slots.details)));
        const messagesId = computed(() => (hasDetails.value ? `${id.value}-messages` : undefined));
        const slotProps = computed(() => ({
            id,
            messagesId,
            isDirty,
            isDisabled,
            isReadonly,
            isPristine,
            isValid,
            isValidating,
            hasDetails,
            reset,
            resetValidation,
            validate
        }));
        const color = toRef(() => (props.error || props.disabled ? undefined : props.focused ? props.color : props.baseColor));
        const iconColor = toRef(() => {
            if (!props.iconColor) return undefined;
            return props.iconColor === true ? color.value : props.iconColor;
        });

        expose({ reset, resetValidation, validate, isValid, errorMessages });
        provideSubDefaults();

        return () => {
            const hasPrepend = !!(slots.prepend || props.prependIcon);
            const hasAppend = !!(slots.append || props.appendIcon);
            return h(
                'div',
                {
                    class: [
                        'v-input',
                        `v-input--${props.direction}`,
                        {
                            'v-input--center-affix': props.centerAffix,
                            'v-input--focused': props.focused,
                            'v-input--glow': props.glow,
                            'v-input--hide-spin-buttons': props.hideSpinButtons
                        },
                        densityClasses.value,
                        themeClasses.value,
                        rtlClasses.value,
                        validationClasses.value,
                        props.class
                    ],
                    style: [dimensionStyles.value, props.style]
                },
                [
                    hasPrepend &&
                        h('div', { key: 'prepend', class: 'v-input__prepend' }, [
                            slots.prepend
                                ? slots.prepend(slotProps.value)
                                : props.prependIcon && h(InputIcon, { key: 'prepend-icon', name: 'prepend', color: iconColor.value })
                        ]),
                    slots.default && h('div', { class: 'v-input__control' }, [slots.default(slotProps.value)]),
                    hasAppend &&
                        h('div', { key: 'append', class: 'v-input__append' }, [
                            slots.append
                                ? slots.append(slotProps.value)
                                : props.appendIcon && h(InputIcon, { key: 'append-icon', name: 'append', color: iconColor.value })
                        ]),
                    hasDetails.value &&
                        h('div', { id: messagesId.value, class: 'v-input__details', role: 'alert', 'aria-live': 'polite' }, [
                            h(KitMessages, { active: hasMessages.value, messages: messages.value }, { message: slots.message }),
                            slots.details?.(slotProps.value)
                        ])
                ]
            );
        };
    }
});
