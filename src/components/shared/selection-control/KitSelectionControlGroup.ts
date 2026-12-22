import 'vuetify/lib/components/VSelectionControlGroup/VSelectionControlGroup.css';
import { defineComponent, h, onScopeDispose, provide, toRef, useId, type PropType, type Ref } from 'vue';
import { IconValueProp, type IconValue } from '@/components/shared/icon/iconComponents';
import { deepEqual } from '@/components/shared/kit/deepEqual';
import { asProp, provideDefaults, useComponentDefaults, type DefaultsOptions } from '@/components/shared/kit/defaults';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { componentProps, densityProps } from '@/components/shared/kit/styling';
import { themeProps } from '@/components/shared/kit/theme';

/**
 * Groupe de cases ou de boutons radio (`v-selection-control-group`), pièce interne maison (sortie de Vuetify, phase 4) :
 * reprise de `VSelectionControlGroup` de Vuetify 3.12.8 (licence MIT), même clé d'injection. Le groupe donne sa valeur et
 * ses réglages (couleur, densité, icônes…) à ses éléments par les défauts de composants.
 */
export const SELECTION_CONTROL_GROUP_KEY = Symbol.for('vuetify:selection-control-group');

export interface SelectionControlGroupProvide {
    modelValue: Ref<unknown>;
    forceUpdate: () => void;
    onForceUpdate: (fn: () => void) => void;
}

export const selectionControlGroupProps = (defaults: { falseIcon?: IconValue; trueIcon?: IconValue } = {}) => ({
    color: String,
    disabled: { type: Boolean as PropType<boolean | null>, default: null },
    defaultsTarget: String,
    error: Boolean,
    id: String,
    inline: Boolean,
    falseIcon: { type: IconValueProp, default: defaults.falseIcon },
    trueIcon: { type: IconValueProp, default: defaults.trueIcon },
    ripple: { type: [Boolean, Object] as PropType<boolean | { class?: string }>, default: true },
    multiple: { type: Boolean as PropType<boolean | null>, default: null },
    name: String,
    readonly: { type: Boolean as PropType<boolean | null>, default: null },
    modelValue: null,
    type: String,
    valueComparator: { type: Function as PropType<(a: unknown, b: unknown) => boolean>, default: deepEqual },
    ...componentProps,
    ...densityProps(),
    ...themeProps
});

export default defineComponent({
    name: 'KitSelectionControlGroup',
    props: {
        ...selectionControlGroupProps(),
        defaultsTarget: { type: String, default: 'VSelectionControl' },
        ...asProp
    },
    emits: ['update:modelValue'],
    setup(rawProps, { slots }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'VSelectionControlGroup');
        const modelValue = useProxiedModel(props, 'modelValue');
        const uid = useId();
        const id = toRef(() => props.id || `v-selection-control-group-${uid}`);
        const name = toRef(() => props.name || id.value);
        const updateHandlers = new Set<() => void>();
        provide<SelectionControlGroupProvide>(SELECTION_CONTROL_GROUP_KEY, {
            modelValue,
            forceUpdate: () => {
                updateHandlers.forEach((fn) => fn());
            },
            onForceUpdate: (cb) => {
                updateHandlers.add(cb);
                onScopeDispose(() => {
                    updateHandlers.delete(cb);
                });
            }
        });
        provideDefaults({
            [props.defaultsTarget]: {
                color: toRef(() => props.color),
                disabled: toRef(() => props.disabled),
                density: toRef(() => props.density),
                error: toRef(() => props.error),
                inline: toRef(() => props.inline),
                modelValue,
                multiple: toRef(() => !!props.multiple || (props.multiple == null && Array.isArray(modelValue.value))),
                name,
                falseIcon: toRef(() => props.falseIcon),
                trueIcon: toRef(() => props.trueIcon),
                readonly: toRef(() => props.readonly),
                ripple: toRef(() => props.ripple),
                type: toRef(() => props.type),
                valueComparator: toRef(() => props.valueComparator)
            }
        } as DefaultsOptions);
        provideSubDefaults();
        return () =>
            h(
                'div',
                {
                    class: ['v-selection-control-group', { 'v-selection-control-group--inline': props.inline }, props.class],
                    style: props.style,
                    role: props.type === 'radio' ? 'radiogroup' : undefined
                },
                [slots.default?.()]
            );
    }
});
