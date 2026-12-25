import '@/scss/components/selection-control.css';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import AppLabel from '@/components/shared/label/AppLabel.vue';
import { SELECTION_CONTROL_GROUP_KEY, selectionControlGroupProps, type SelectionControlGroupProvide } from './KitSelectionControlGroup';
import { vRipple } from '@/components/shared/kit/ripple';
import { computed, defineComponent, Fragment, h, inject, mergeProps, nextTick, ref, shallowRef, toRef, useId, withDirectives } from 'vue';
import type { IconValue } from '@/components/shared/icon/iconComponents';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { filterInputAttrs, forwardedKeys, matchesSelector, wrapInArray } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { componentProps, useBackgroundColor, useDensity, useTextColor } from '@/components/shared/kit/styling';

/**
 * Case, bouton radio ou interrupteur seul (`kit-selection-control`), pièce interne maison :
 * reprise de `VSelectionControl` de Vuetify 3.12.8 (licence MIT) — valeurs vraie et fausse, sélection multiple, icône,
 * onde, libellé, élément `<input>` natif.
 */
export const selectionControlProps = (defaults: { falseIcon?: IconValue; trueIcon?: IconValue } = {}) => ({
    label: String,
    baseColor: String,
    trueValue: null,
    falseValue: null,
    value: null,
    ...componentProps,
    ...selectionControlGroupProps(defaults)
});

/** Props passées par les composants à leur `KitSelectionControl`. */
export const KIT_SELECTION_CONTROL_KEYS = forwardedKeys(selectionControlProps());

export default defineComponent({
    name: 'KitSelectionControl',
    inheritAttrs: false,
    props: { ...selectionControlProps(), ...asProp },
    emits: ['update:modelValue'],
    setup(rawProps, { attrs, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitSelectionControl');
        const group = inject<SelectionControlGroupProvide | undefined>(SELECTION_CONTROL_GROUP_KEY, undefined);
        const { densityClasses } = useDensity(props, 'kit-selection-control');
        const modelValue = useProxiedModel<unknown>(props, 'modelValue');
        const trueValue = computed(() =>
            props.trueValue !== undefined ? props.trueValue : props.value !== undefined ? props.value : true
        );
        const falseValue = computed(() => (props.falseValue !== undefined ? props.falseValue : false));
        const isMultiple = computed(() => !!props.multiple || (props.multiple == null && Array.isArray(modelValue.value)));
        const model = computed<boolean>({
            get() {
                const val = group ? group.modelValue.value : modelValue.value;
                return isMultiple.value
                    ? wrapInArray(val).some((v) => props.valueComparator(v, trueValue.value))
                    : props.valueComparator(val, trueValue.value);
            },
            set(val) {
                if (props.readonly) return;
                const currentValue = val ? trueValue.value : falseValue.value;
                let newVal = currentValue;
                if (isMultiple.value) {
                    newVal = val
                        ? [...wrapInArray(modelValue.value), currentValue]
                        : wrapInArray(modelValue.value).filter((item) => !props.valueComparator(item, trueValue.value));
                }
                if (group) group.modelValue.value = newVal;
                else modelValue.value = newVal;
            }
        });
        const { textColorClasses, textColorStyles } = useTextColor(() => {
            if (props.error || props.disabled) return undefined;
            return model.value ? props.color : props.baseColor;
        });
        const { backgroundColorClasses, backgroundColorStyles } = useBackgroundColor(() =>
            model.value && !props.error && !props.disabled ? props.color : props.baseColor
        );
        const icon = computed(() => (model.value ? props.trueIcon : props.falseIcon));

        const uid = useId();
        const isFocused = shallowRef(false);
        const isFocusVisible = shallowRef(false);
        const input = ref<HTMLInputElement>();
        const id = toRef(() => props.id || `input-${uid}`);
        const isInteractive = toRef(() => !props.disabled && !props.readonly);
        group?.onForceUpdate(() => {
            if (input.value) input.value.checked = model.value;
        });
        function onFocus(e: FocusEvent) {
            if (!isInteractive.value) return;
            isFocused.value = true;
            if (matchesSelector(e.target as Element, ':focus-visible') !== false) isFocusVisible.value = true;
        }
        function onBlur() {
            isFocused.value = false;
            isFocusVisible.value = false;
        }
        function onClickLabel(e: Event) {
            e.stopPropagation();
        }
        function onInput(e: Event) {
            if (!isInteractive.value) {
                // La valeur ne change pas, mais le navigateur a déjà coché la case : elle est remise en état.
                if (input.value) input.value.checked = model.value;
                return;
            }
            if (props.readonly && group) nextTick(() => group.forceUpdate());
            model.value = (e.target as HTMLInputElement).checked;
        }

        expose({ isFocused, input });
        provideSubDefaults();

        return () => {
            const label = slots.label ? slots.label({ label: props.label, props: { for: id.value } }) : props.label;
            const [rootAttrs, inputAttrs] = filterInputAttrs(attrs);
            const inputNode = h(
                'input',
                mergeProps(
                    {
                        ref: input,
                        checked: model.value,
                        disabled: !!props.disabled,
                        id: id.value,
                        onBlur,
                        onFocus,
                        onInput,
                        'aria-disabled': !!props.disabled,
                        'aria-label': props.label,
                        type: props.type,
                        value: trueValue.value,
                        name: props.name,
                        'aria-checked': props.type === 'checkbox' ? model.value : undefined,
                        'aria-invalid': (props.type === 'checkbox' && props.error) || undefined
                    } as Record<string, unknown>,
                    inputAttrs
                )
            );
            return h(
                'div',
                mergeProps(
                    {
                        class: [
                            'kit-selection-control',
                            {
                                'kit-selection-control--dirty': model.value,
                                'kit-selection-control--disabled': props.disabled,
                                'kit-selection-control--error': props.error,
                                'kit-selection-control--focused': isFocused.value,
                                'kit-selection-control--focus-visible': isFocusVisible.value,
                                'kit-selection-control--inline': props.inline
                            },
                            densityClasses.value,
                            props.class
                        ]
                    } as Record<string, unknown>,
                    rootAttrs,
                    { style: props.style } as Record<string, unknown>
                ),
                [
                    h('div', { class: ['kit-selection-control__wrapper', textColorClasses.value], style: textColorStyles.value }, [
                        slots.default?.({ backgroundColorClasses, backgroundColorStyles }),
                        withDirectives(
                            h('div', { class: ['kit-selection-control__input'] }, [
                                slots.input?.({
                                    model,
                                    textColorClasses,
                                    textColorStyles,
                                    backgroundColorClasses,
                                    backgroundColorStyles,
                                    inputNode,
                                    icon: icon.value,
                                    props: { onFocus, onBlur, id: id.value }
                                }) ?? h(Fragment, null, [icon.value && h(AppIcon, { key: 'icon', icon: icon.value }), inputNode])
                            ]),
                            [[vRipple, !props.disabled && !props.readonly && props.ripple, '', { center: true, circle: true }]]
                        )
                    ]),
                    label && h(AppLabel, { for: id.value, onClick: onClickLabel }, { default: () => [label] })
                ]
            );
        };
    }
});
