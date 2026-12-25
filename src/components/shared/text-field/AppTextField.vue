<script lang="ts">
/**
 * Champ texte (`app-text-field`), maison : reprise de `VTextField` de Vuetify 3.12.8 (licence
 * MIT), même DOM, libellé flottant, préfixe et suffixe, effacement, compteur, messages et validation. Usages :
 * docs/components/composants-maison.md.
 */
import '@/scss/components/text-field.css';
import KitCounter from '@/components/shared/input/KitCounter';
import KitField, { KIT_FIELD_KEYS } from '@/components/shared/input/KitField';
import KitInput, { KIT_INPUT_KEYS } from '@/components/shared/input/KitInput';
import { cloneVNode, computed, defineComponent, Fragment, h, mergeProps, nextTick, ref, withDirectives, type Ref } from 'vue';
import { textFieldProps } from '@/components/shared/input/textFieldProps';
import { counterMax, useAutocomplete, useAutofocus, writeInput } from '@/components/shared/input/textInput';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { callEvent, filterInputAttrs, filterProps, forwardRefs, omit } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel, vIntersect } from '@/components/shared/kit/observers';
import { useFocus } from '@/components/shared/kit/validation';

const activeTypes = ['color', 'file', 'time', 'date', 'datetime-local', 'week', 'month'];
const trimmedTypes = ['text', 'search', 'password', 'tel', 'url'];

export default defineComponent({
    name: 'AppTextField',
    inheritAttrs: false,
    props: { ...textFieldProps, ...asProp },
    emits: ['click:control', 'mousedown:control', 'update:focused', 'update:modelValue'],
    setup(rawProps, { attrs, emit, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppTextField');
        const model = useProxiedModel<unknown>(props, 'modelValue', undefined, (v) => (Object.is(v, -0) ? '-0' : v));
        const { isFocused, focus, blur } = useFocus(props, 'app-text-field');
        const { onIntersect } = useAutofocus(props);
        const counterValue = computed(() =>
            typeof props.counterValue === 'function'
                ? props.counterValue(model.value as never)
                : typeof props.counterValue === 'number'
                  ? props.counterValue
                  : String(model.value ?? '').length
        );
        const max = computed(() => counterMax(attrs, props.counter));
        const isPlainOrUnderlined = computed(() => ['plain', 'underlined'].includes(props.variant));
        const vInputRef = ref();
        const vFieldRef = ref();
        const inputRef = ref<HTMLInputElement>();
        const autocomplete = useAutocomplete(props);
        const isActive = computed(() => activeTypes.includes(props.type) || props.persistentPlaceholder || isFocused.value || props.active);

        function onFocus() {
            if (autocomplete.isSuppressing.value) autocomplete.update();
            if (!isFocused.value) focus();
            nextTick(() => {
                if (inputRef.value !== document.activeElement) inputRef.value?.focus();
            });
        }
        function onControlMousedown(e: MouseEvent) {
            emit('mousedown:control', e);
            if (e.target === inputRef.value) return;
            onFocus();
            e.preventDefault();
        }
        function onControlClick(e: MouseEvent) {
            emit('click:control', e);
        }
        function onClear(e: MouseEvent, reset: () => void) {
            e.stopPropagation();
            onFocus();
            nextTick(() => {
                reset();
                callEvent(props['onClick:clear'], e);
            });
        }
        function onInput(e: Event) {
            writeInput(e, model, !!props.modelModifiers?.trim && trimmedTypes.includes(props.type));
        }

        expose(forwardRefs({}, vInputRef, vFieldRef, inputRef));
        provideSubDefaults();

        return () => {
            const hasCounter = !!(slots.counter || (props.counter !== false && props.counter != null));
            const hasOwnDetails = !!(hasCounter || slots.details);
            const [rootAttrs, inputAttrs] = filterInputAttrs(attrs);
            const inputProps = omit(filterProps(props, KIT_INPUT_KEYS), ['modelValue']);
            const fieldProps = filterProps(props, KIT_FIELD_KEYS);
            return h(
                KitInput,
                mergeProps(
                    {
                        ref: vInputRef,
                        modelValue: model.value,
                        'onUpdate:modelValue': (value: unknown) => {
                            model.value = value;
                        },
                        class: [
                            'app-text-field',
                            {
                                'app-text-field--prefixed': props.prefix,
                                'app-text-field--suffixed': props.suffix,
                                'kit-input--plain-underlined': isPlainOrUnderlined.value
                            },
                            props.class
                        ],
                        style: props.style
                    } as Record<string, unknown>,
                    rootAttrs,
                    inputProps,
                    { centerAffix: !isPlainOrUnderlined.value, focused: isFocused.value }
                ),
                {
                    ...slots,
                    default: ({
                        id,
                        isDisabled,
                        isDirty,
                        isReadonly,
                        isValid,
                        hasDetails,
                        reset
                    }: Record<string, Ref> & { reset: () => void }) =>
                        h(
                            KitField,
                            mergeProps(
                                {
                                    ref: vFieldRef,
                                    onMousedown: onControlMousedown,
                                    onClick: onControlClick,
                                    'onClick:clear': (e: MouseEvent) => onClear(e, reset)
                                } as Record<string, unknown>,
                                omit(fieldProps, ['onClick:clear']),
                                {
                                    id: id!.value,
                                    labelId: `${id!.value}-label`,
                                    active: isActive.value || isDirty!.value,
                                    dirty: isDirty!.value || props.dirty,
                                    disabled: isDisabled!.value,
                                    focused: isFocused.value,
                                    details: hasDetails!.value,
                                    error: isValid!.value === false
                                }
                            ),
                            {
                                ...slots,
                                default: ({ props: fieldSlotProps, controlRef }: { props: Record<string, unknown>; controlRef: Ref }) => {
                                    const { class: fieldClass, ...slotProps } = fieldSlotProps;
                                    const inputNode = h(
                                        'input',
                                        mergeProps(
                                            {
                                                ref: (val: unknown) => {
                                                    inputRef.value = controlRef.value = val as HTMLInputElement;
                                                },
                                                value: model.value,
                                                onInput,
                                                autofocus: props.autofocus,
                                                readonly: isReadonly!.value,
                                                disabled: isDisabled!.value,
                                                name: autocomplete.fieldName.value,
                                                autocomplete: autocomplete.fieldAutocomplete.value,
                                                placeholder: props.placeholder,
                                                size: 1,
                                                role: props.role,
                                                type: props.type,
                                                onFocus: focus,
                                                onBlur: blur,
                                                'aria-labelledby': `${id!.value}-label`,
                                                'aria-invalid': isValid!.value === false || undefined
                                            } as Record<string, unknown>,
                                            slotProps,
                                            inputAttrs
                                        )
                                    );
                                    return h(Fragment, null, [
                                        props.prefix &&
                                            h('span', { class: 'app-text-field__prefix' }, [
                                                h('span', { class: 'app-text-field__prefix__text' }, [props.prefix])
                                            ]),
                                        withDirectives(
                                            slots.default
                                                ? h('div', { class: fieldClass, 'data-no-activator': '' }, [
                                                      slots.default({ id }),
                                                      inputNode
                                                  ])
                                                : cloneVNode(inputNode, { class: fieldClass }),
                                            [[vIntersect, onIntersect, undefined, { once: true }]]
                                        ),
                                        props.suffix &&
                                            h('span', { class: 'app-text-field__suffix' }, [
                                                h('span', { class: 'app-text-field__suffix__text' }, [props.suffix])
                                            ])
                                    ]);
                                }
                            }
                        ),
                    details: hasOwnDetails
                        ? (slotProps: unknown) =>
                              h(Fragment, null, [
                                  slots.details?.(slotProps),
                                  hasCounter &&
                                      h(Fragment, null, [
                                          h('span'),
                                          h(
                                              KitCounter,
                                              {
                                                  active: props.persistentCounter || isFocused.value,
                                                  value: counterValue.value,
                                                  max: max.value,
                                                  disabled: props.disabled as boolean | undefined
                                              },
                                              slots.counter
                                          )
                                      ])
                              ])
                        : undefined
                }
            );
        };
    }
});
</script>
