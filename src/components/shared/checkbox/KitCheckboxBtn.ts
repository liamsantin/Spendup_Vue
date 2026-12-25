import KitSelectionControl, {
    KIT_SELECTION_CONTROL_KEYS,
    selectionControlProps
} from '@/components/shared/selection-control/KitSelectionControl';
import { defineComponent, h, mergeProps, toRef } from 'vue';
import { IconValueProp, type IconValue } from '@/components/shared/icon/iconComponents';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { filterProps, forwardedKeys, omit } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';

/**
 * Case à cocher sans cadre de champ (`kit-checkbox-btn`), pièce interne maison : reprise de
 * `VCheckboxBtn` de Vuetify 3.12.8 (licence MIT), état mixte compris.
 */
export const checkboxBtnProps = {
    indeterminate: Boolean,
    indeterminateIcon: { type: IconValueProp, default: '$checkboxIndeterminate' as IconValue },
    ...selectionControlProps({ falseIcon: '$checkboxOff', trueIcon: '$checkboxOn' })
};

export const KIT_CHECKBOX_BTN_KEYS = forwardedKeys(checkboxBtnProps);

export default defineComponent({
    name: 'KitCheckboxBtn',
    props: { ...checkboxBtnProps, ...asProp },
    emits: ['update:modelValue', 'update:indeterminate'],
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitCheckboxBtn');
        const indeterminate = useProxiedModel<boolean>(props, 'indeterminate');
        const model = useProxiedModel<unknown>(props, 'modelValue');
        function onChange() {
            if (indeterminate.value) indeterminate.value = false;
        }
        const falseIcon = toRef(() => (indeterminate.value ? props.indeterminateIcon : props.falseIcon));
        const trueIcon = toRef(() => (indeterminate.value ? props.indeterminateIcon : props.trueIcon));
        provideSubDefaults();
        return () =>
            h(
                KitSelectionControl,
                mergeProps(omit(filterProps(props, KIT_SELECTION_CONTROL_KEYS), ['modelValue']), {
                    modelValue: model.value,
                    'onUpdate:modelValue': [
                        (value: unknown) => {
                            model.value = value;
                        },
                        onChange
                    ],
                    class: ['kit-checkbox-btn', props.class],
                    style: props.style,
                    type: 'checkbox',
                    falseIcon: falseIcon.value,
                    trueIcon: trueIcon.value,
                    indeterminate: indeterminate.value,
                    'aria-checked': indeterminate.value ? 'mixed' : undefined
                } as Record<string, unknown>),
                slots
            );
    }
});
