<script lang="ts">
/**
 * Case à cocher (`v-checkbox`), maison (sortie de Vuetify, phase 4) : reprise de `VCheckbox` de Vuetify 3.12.8 (licence
 * MIT), mêmes classes, état mixte, libellé, messages et validation. `AppCheckbox` lui donne l'apparence de Spend.Up.
 * Usages : docs/components/vuetify-wrappers.md.
 */
import 'vuetify/lib/components/VCheckbox/VCheckbox.css';
import KitCheckboxBtn, { checkboxBtnProps, KIT_CHECKBOX_BTN_KEYS } from './KitCheckboxBtn';
import KitInput, { KIT_INPUT_KEYS, kitInputProps } from '@/components/shared/input/KitInput';
import { defineComponent, h, mergeProps, ref, useId, type Ref } from 'vue';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { filterInputAttrs, filterProps, forwardRefs, omit } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { useFocus } from '@/components/shared/kit/validation';

export default defineComponent({
    name: 'AppCheckboxField',
    inheritAttrs: false,
    props: {
        ...omit(kitInputProps, ['direction']),
        ...omit(checkboxBtnProps, ['inline']),
        ...asProp
    },
    emits: ['update:modelValue', 'update:focused'],
    setup(rawProps, { attrs, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VCheckbox');
        const model = useProxiedModel<unknown>(props, 'modelValue');
        const { isFocused, focus, blur } = useFocus(props, 'v-checkbox');
        const inputRef = ref();
        const uid = useId();
        const onUpdate = (value: unknown) => {
            model.value = value;
        };

        expose(forwardRefs({}, inputRef));
        provideSubDefaults();

        return () => {
            const [rootAttrs, controlAttrs] = filterInputAttrs(attrs);
            const inputProps = filterProps(props, KIT_INPUT_KEYS);
            const checkboxProps = filterProps(props, KIT_CHECKBOX_BTN_KEYS);
            return h(
                KitInput,
                mergeProps({ ref: inputRef, class: ['v-checkbox', props.class] } as Record<string, unknown>, rootAttrs, inputProps, {
                    modelValue: model.value,
                    'onUpdate:modelValue': onUpdate,
                    id: props.id || `checkbox-${uid}`,
                    focused: isFocused.value,
                    style: props.style
                } as Record<string, unknown>),
                {
                    ...slots,
                    default: ({ id, messagesId, isDisabled, isReadonly, isValid }: Record<string, Ref>) =>
                        h(
                            KitCheckboxBtn,
                            mergeProps(
                                checkboxProps,
                                {
                                    id: id!.value,
                                    'aria-describedby': messagesId!.value,
                                    disabled: isDisabled!.value,
                                    readonly: isReadonly!.value
                                },
                                controlAttrs,
                                {
                                    error: isValid!.value === false,
                                    modelValue: model.value,
                                    'onUpdate:modelValue': onUpdate,
                                    onFocus: focus,
                                    onBlur: blur
                                }
                            ),
                            slots
                        )
                }
            );
        };
    }
});
</script>
