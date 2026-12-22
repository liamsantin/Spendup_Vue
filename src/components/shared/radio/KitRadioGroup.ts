import 'vuetify/lib/components/VRadioGroup/VRadioGroup.css';
import KitInput, { KIT_INPUT_KEYS, kitInputProps } from '@/components/shared/input/KitInput';
import AppLabel from '@/components/shared/label/AppLabel.vue';
import { KIT_SELECTION_CONTROL_KEYS } from '@/components/shared/selection-control/KitSelectionControl';
import KitSelectionControlGroup, { selectionControlGroupProps } from '@/components/shared/selection-control/KitSelectionControlGroup';
import { computed, defineComponent, Fragment, h, mergeProps, ref, useId, type Ref } from 'vue';
import { IconValueProp, type IconValue } from '@/components/shared/icon/iconComponents';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { filterInputAttrs, filterProps, forwardRefs, omit } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';

/**
 * Groupe de boutons radio avec cadre de champ (`v-radio-group`), pièce interne maison (sortie de Vuetify, phase 4) :
 * reprise de `VRadioGroup` de Vuetify 3.12.8 (licence MIT). Dans les pages : `AppRadioButton`.
 */
export default defineComponent({
    name: 'KitRadioGroup',
    inheritAttrs: false,
    props: {
        height: { type: [Number, String], default: 'auto' },
        ...omit(kitInputProps, ['direction']),
        ...omit(selectionControlGroupProps(), ['multiple']),
        trueIcon: { type: IconValueProp, default: '$radioOn' as IconValue },
        falseIcon: { type: IconValueProp, default: '$radioOff' as IconValue },
        type: { type: String, default: 'radio' },
        ...asProp
    },
    emits: ['update:modelValue'],
    setup(rawProps, { attrs, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VRadioGroup');
        const uid = useId();
        const groupId = computed(() => props.id || `radio-group-${uid}`);
        const model = useProxiedModel<unknown>(props, 'modelValue');
        const inputRef = ref();
        const onUpdate = (value: unknown) => {
            model.value = value;
        };

        expose(forwardRefs({}, inputRef));
        provideSubDefaults();

        return () => {
            const [rootAttrs, controlAttrs] = filterInputAttrs(attrs);
            const inputProps = filterProps(props, KIT_INPUT_KEYS);
            const controlProps = filterProps(props, KIT_SELECTION_CONTROL_KEYS);
            const label = slots.label ? slots.label({ label: props.label, props: { for: groupId.value } }) : props.label;
            return h(
                KitInput,
                mergeProps(
                    { ref: inputRef, class: ['v-radio-group', props.class], style: props.style } as Record<string, unknown>,
                    rootAttrs,
                    inputProps,
                    { modelValue: model.value, 'onUpdate:modelValue': onUpdate, id: groupId.value }
                ),
                {
                    ...slots,
                    default: ({ id, messagesId, isDisabled, isReadonly }: Record<string, Ref>) =>
                        h(Fragment, null, [
                            label && h(AppLabel, { id: id!.value }, { default: () => [label] }),
                            h(
                                KitSelectionControlGroup,
                                mergeProps(
                                    controlProps,
                                    {
                                        id: id!.value,
                                        'aria-describedby': messagesId!.value,
                                        defaultsTarget: 'VRadio',
                                        trueIcon: props.trueIcon,
                                        falseIcon: props.falseIcon,
                                        type: props.type,
                                        disabled: isDisabled!.value,
                                        readonly: isReadonly!.value,
                                        'aria-labelledby': label ? id!.value : undefined,
                                        multiple: false
                                    } as Record<string, unknown>,
                                    controlAttrs,
                                    { modelValue: model.value, 'onUpdate:modelValue': onUpdate }
                                ),
                                slots
                            )
                        ])
                }
            );
        };
    }
});
