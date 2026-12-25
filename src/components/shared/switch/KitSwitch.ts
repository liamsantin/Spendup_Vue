import '@/scss/components/switch.css';
import AppIcon from '@/components/shared/icon/AppIcon.vue';
import KitInput, { KIT_INPUT_KEYS, kitInputProps } from '@/components/shared/input/KitInput';
import AppProgressCircular from '@/components/shared/progress/AppProgressCircular.vue';
import KitSelectionControl, {
    KIT_SELECTION_CONTROL_KEYS,
    selectionControlProps
} from '@/components/shared/selection-control/KitSelectionControl';
import { defineComponent, Fragment, h, mergeProps, ref, toRef, useId, type Ref, type VNode } from 'vue';
import type { IconValue } from '@/components/shared/icon/iconComponents';
import { ScaleTransition } from '@/components/shared/kit/cssTransition';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import KitDefaultsProvider from '@/components/shared/kit/DefaultsProvider';
import { filterInputAttrs, filterProps, forwardRefs } from '@/components/shared/kit/inputHelpers';
import { LoaderSlot, useLoader } from '@/components/shared/kit/loader';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { useFocus } from '@/components/shared/kit/validation';

/**
 * Interrupteur (`kit-switch`), pièce interne maison : reprise de `VSwitch` de Vuetify 3.12.8
 * (licence MIT). Dans les pages : `AppSwitch`, qui lui donne l'apparence de Spend.Up.
 */
export default defineComponent({
    name: 'KitSwitch',
    inheritAttrs: false,
    props: {
        indeterminate: Boolean,
        inset: Boolean,
        flat: Boolean,
        loading: { type: [Boolean, String], default: false },
        ...kitInputProps,
        ...selectionControlProps(),
        ...asProp
    },
    emits: ['update:focused', 'update:modelValue', 'update:indeterminate'],
    setup(rawProps, { attrs, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'KitSwitch');
        const indeterminate = useProxiedModel<boolean>(props, 'indeterminate');
        const model = useProxiedModel<unknown>(props, 'modelValue');
        const { loaderClasses } = useLoader(props, 'kit-switch');
        const { isFocused, focus, blur } = useFocus(props, 'kit-switch');
        const control = ref<{ input?: HTMLInputElement }>();
        const inputRef = ref();
        const isForcedColorsModeActive =
            typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(forced-colors: active)').matches;
        const loaderColor = toRef(() => (typeof props.loading === 'string' && props.loading !== '' ? props.loading : props.color));
        const uid = useId();
        const switchId = toRef(() => props.id || `switch-${uid}`);
        const onUpdate = (value: unknown) => {
            model.value = value;
        };
        function onChange() {
            if (indeterminate.value) indeterminate.value = false;
        }
        function onTrackClick(e: Event) {
            e.stopPropagation();
            e.preventDefault();
            control.value?.input?.click();
        }

        expose(forwardRefs({}, inputRef));
        provideSubDefaults();

        return () => {
            const [rootAttrs, controlAttrs] = filterInputAttrs(attrs);
            const inputProps = filterProps(props, KIT_INPUT_KEYS);
            const controlProps = filterProps(props, KIT_SELECTION_CONTROL_KEYS);
            return h(
                KitInput,
                mergeProps(
                    {
                        ref: inputRef,
                        class: [
                            'kit-switch',
                            { 'kit-switch--flat': props.flat },
                            { 'kit-switch--inset': props.inset },
                            { 'kit-switch--indeterminate': indeterminate.value },
                            loaderClasses.value,
                            props.class
                        ]
                    } as Record<string, unknown>,
                    rootAttrs,
                    inputProps,
                    {
                        modelValue: model.value,
                        'onUpdate:modelValue': onUpdate,
                        id: switchId.value,
                        focused: isFocused.value,
                        style: props.style
                    } as Record<string, unknown>
                ),
                {
                    ...slots,
                    default: ({ id, messagesId, isDisabled, isReadonly, isValid }: Record<string, Ref>) => {
                        const slotProps = { model, isValid };
                        return h(
                            KitSelectionControl,
                            mergeProps(
                                { ref: control },
                                controlProps,
                                {
                                    modelValue: model.value,
                                    'onUpdate:modelValue': [onUpdate, onChange],
                                    id: id!.value,
                                    'aria-describedby': messagesId!.value,
                                    type: 'checkbox',
                                    role: 'switch',
                                    'aria-checked': indeterminate.value ? 'mixed' : undefined,
                                    disabled: isDisabled!.value,
                                    readonly: isReadonly!.value,
                                    onFocus: focus,
                                    onBlur: blur
                                } as Record<string, unknown>,
                                controlAttrs
                            ),
                            {
                                ...slots,
                                default: ({ backgroundColorClasses, backgroundColorStyles }: Record<string, Ref>) =>
                                    h(
                                        'div',
                                        {
                                            class: [
                                                'kit-switch__track',
                                                !isForcedColorsModeActive ? backgroundColorClasses!.value : undefined
                                            ],
                                            style: backgroundColorStyles!.value,
                                            onClick: onTrackClick
                                        },
                                        [
                                            slots['track-true'] &&
                                                h('div', { key: 'prepend', class: 'kit-switch__track-true' }, [
                                                    slots['track-true'](slotProps)
                                                ]),
                                            slots['track-false'] &&
                                                h('div', { key: 'append', class: 'kit-switch__track-false' }, [
                                                    slots['track-false'](slotProps)
                                                ])
                                        ]
                                    ),
                                input: ({
                                    inputNode,
                                    icon,
                                    backgroundColorClasses,
                                    backgroundColorStyles
                                }: {
                                    inputNode: VNode;
                                    icon?: IconValue;
                                    backgroundColorClasses: Ref<string[]>;
                                    backgroundColorStyles: Ref;
                                }) =>
                                    h(Fragment, null, [
                                        inputNode,
                                        h(
                                            'div',
                                            {
                                                class: [
                                                    'kit-switch__thumb',
                                                    { 'kit-switch__thumb--filled': icon || props.loading },
                                                    props.inset || isForcedColorsModeActive ? undefined : backgroundColorClasses.value
                                                ],
                                                style: props.inset ? undefined : backgroundColorStyles.value
                                            },
                                            [
                                                slots.thumb
                                                    ? h(
                                                          KitDefaultsProvider,
                                                          { defaults: { AppIcon: { icon, size: 'x-small' } } },
                                                          { default: () => [slots.thumb!({ ...slotProps, icon })] }
                                                      )
                                                    : h(ScaleTransition, null, {
                                                          default: () => [
                                                              !props.loading
                                                                  ? icon && h(AppIcon, { key: String(icon), icon, size: 'x-small' })
                                                                  : h(
                                                                        LoaderSlot,
                                                                        {
                                                                            name: 'kit-switch',
                                                                            active: true,
                                                                            color: isValid!.value === false ? undefined : loaderColor.value
                                                                        },
                                                                        {
                                                                            default: (loader: { isActive?: boolean; color?: string }) =>
                                                                                slots.loader
                                                                                    ? slots.loader(loader)
                                                                                    : h(AppProgressCircular, {
                                                                                          active: loader.isActive,
                                                                                          color: loader.color,
                                                                                          indeterminate: true,
                                                                                          size: '16',
                                                                                          width: '2'
                                                                                      } as Record<string, unknown>)
                                                                        }
                                                                    )
                                                          ]
                                                      })
                                            ]
                                        )
                                    ])
                            }
                        );
                    }
                }
            );
        };
    }
});
