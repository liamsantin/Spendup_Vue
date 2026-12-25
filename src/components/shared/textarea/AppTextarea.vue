<script lang="ts">
/**
 * Zone de texte (`app-textarea`), maison : reprise de `VTextarea` de Vuetify 3.12.8 (licence
 * MIT), même DOM, hauteur automatique, compteur, messages et validation. Usages :
 * docs/components/composants-maison.md.
 */
import '@/scss/components/textarea.css';
import '@/scss/components/text-field.css';
import KitCounter from '@/components/shared/input/KitCounter';
import KitField, { KIT_FIELD_KEYS, kitFieldProps } from '@/components/shared/input/KitField';
import KitInput, { KIT_INPUT_KEYS, kitInputProps } from '@/components/shared/input/KitInput';
import {
    computed,
    defineComponent,
    Fragment,
    h,
    mergeProps,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    shallowRef,
    vModelText,
    watch,
    watchEffect,
    withDirectives,
    type PropType,
    type Ref
} from 'vue';
import { counterMax, useAutocomplete, useAutofocus, writeInput } from '@/components/shared/input/textInput';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { callEvent, filterInputAttrs, filterProps, forwardRefs, omit } from '@/components/shared/kit/inputHelpers';
import { clamp, useProxiedModel, vIntersect } from '@/components/shared/kit/observers';
import { convertToUnit } from '@/components/shared/kit/styling';
import { useFocus } from '@/components/shared/kit/validation';

const isNumeric = (v: unknown) => !isNaN(parseFloat(v as string));

export default defineComponent({
    name: 'AppTextarea',
    inheritAttrs: false,
    props: {
        autoGrow: Boolean,
        autofocus: Boolean,
        counter: [Boolean, Number, String],
        counterValue: Function as PropType<(value: never) => number>,
        prefix: String,
        placeholder: String,
        persistentPlaceholder: Boolean,
        persistentCounter: Boolean,
        noResize: Boolean,
        rows: { type: [Number, String], default: 5, validator: isNumeric },
        maxHeight: { type: [Number, String], validator: isNumeric },
        maxRows: { type: [Number, String], validator: isNumeric },
        suffix: String,
        modelModifiers: Object as PropType<Record<string, boolean>>,
        autocomplete: String,
        ...omit(kitInputProps, ['direction']),
        ...kitFieldProps,
        ...asProp
    },
    emits: ['click:control', 'mousedown:control', 'update:focused', 'update:modelValue', 'update:rows'],
    setup(rawProps, { attrs, emit, slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppTextarea');
        const model = useProxiedModel<unknown>(props, 'modelValue');
        const { isFocused, focus, blur } = useFocus(props, 'app-textarea');
        const { onIntersect } = useAutofocus(props);
        const counterValue = computed(() =>
            typeof props.counterValue === 'function' ? props.counterValue(model.value as never) : String(model.value || '').length
        );
        const max = computed(() => counterMax(attrs, props.counter));
        const vInputRef = ref();
        const vFieldRef = ref();
        const controlHeight = shallowRef<string | undefined>('');
        const textareaRef = ref<HTMLTextAreaElement>();
        const scrollbarWidth = ref(0);
        const isFirefox = typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent);
        const autocomplete = useAutocomplete(props);
        const isActive = computed(() => props.persistentPlaceholder || isFocused.value || props.active);

        function onFocus() {
            if (autocomplete.isSuppressing.value) autocomplete.update();
            if (textareaRef.value !== document.activeElement) textareaRef.value?.focus();
            if (!isFocused.value) focus();
        }
        function onControlClick(e: MouseEvent) {
            onFocus();
            emit('click:control', e);
        }
        function onControlMousedown(e: MouseEvent) {
            emit('mousedown:control', e);
        }
        function onClear(e: MouseEvent) {
            e.stopPropagation();
            onFocus();
            nextTick(() => {
                model.value = '';
                callEvent(props['onClick:clear'], e);
            });
        }
        function onInput(e: Event) {
            writeInput(e, model, !!props.modelModifiers?.trim);
        }

        const sizerRef = ref<HTMLTextAreaElement>();
        const rows = ref(Number(props.rows));
        const isPlainOrUnderlined = computed(() => ['plain', 'underlined'].includes(props.variant));
        watchEffect(() => {
            if (!props.autoGrow) rows.value = Number(props.rows);
        });

        // Hauteur automatique : mesurée sur une copie cachée du texte (`app-textarea__sizer`).
        function calculateInputHeight() {
            nextTick(() => {
                if (!textareaRef.value) return;
                if (isFirefox) {
                    scrollbarWidth.value = 12;
                    return;
                }
                const { offsetWidth, clientWidth } = textareaRef.value;
                scrollbarWidth.value = Math.max(0, offsetWidth - clientWidth);
            });
            if (!props.autoGrow) return;
            nextTick(() => {
                if (!sizerRef.value || !vFieldRef.value) return;
                const style = getComputedStyle(sizerRef.value);
                const fieldStyle = getComputedStyle(vFieldRef.value.$el);
                const padding =
                    parseFloat(style.getPropertyValue('--kit-field-padding-top')) +
                    parseFloat(style.getPropertyValue('--kit-input-padding-top')) +
                    parseFloat(style.getPropertyValue('--kit-field-padding-bottom'));
                const height = sizerRef.value.scrollHeight;
                const lineHeight = parseFloat(style.lineHeight);
                const minHeight = Math.max(
                    parseFloat(props.rows as string) * lineHeight + padding,
                    parseFloat(fieldStyle.getPropertyValue('--kit-input-control-height'))
                );
                const maxHeight = props.maxHeight
                    ? parseFloat(props.maxHeight as string)
                    : parseFloat(props.maxRows as string) * lineHeight + padding || Infinity;
                const newHeight = clamp(height ?? 0, minHeight, maxHeight);
                rows.value = Math.floor((newHeight - padding) / lineHeight);
                controlHeight.value = convertToUnit(newHeight);
            });
        }
        onMounted(calculateInputHeight);
        watch(model, calculateInputHeight);
        watch(() => props.rows, calculateInputHeight);
        watch(() => props.maxHeight, calculateInputHeight);
        watch(() => props.maxRows, calculateInputHeight);
        watch(() => props.density, calculateInputHeight);
        watch(rows, (val) => {
            emit('update:rows', val);
        });
        let observer: ResizeObserver | undefined;
        watch(sizerRef, (val) => {
            if (val) {
                observer = new ResizeObserver(calculateInputHeight);
                observer.observe(val);
            } else {
                observer?.disconnect();
            }
        });
        onBeforeUnmount(() => {
            observer?.disconnect();
        });

        expose(forwardRefs({}, vInputRef, vFieldRef, textareaRef));
        provideSubDefaults();

        return () => {
            const hasCounter = !!(slots.counter || props.counter || props.counterValue);
            const hasOwnDetails = !!(hasCounter || slots.details);
            const [rootAttrs, inputAttrs] = filterInputAttrs(attrs);
            const inputProps = omit(filterProps(props, KIT_INPUT_KEYS), ['modelValue']);
            const fieldProps = { ...filterProps(props, KIT_FIELD_KEYS), 'onClick:clear': onClear };
            const centerAffix = rows.value === 1 && !isPlainOrUnderlined.value;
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
                            'app-textarea app-text-field',
                            {
                                'app-textarea--prefixed': props.prefix,
                                'app-textarea--suffixed': props.suffix,
                                'app-text-field--prefixed': props.prefix,
                                'app-text-field--suffixed': props.suffix,
                                'app-textarea--auto-grow': props.autoGrow,
                                'app-textarea--no-resize': props.noResize || props.autoGrow,
                                'kit-input--plain-underlined': isPlainOrUnderlined.value
                            },
                            props.class
                        ],
                        style: [
                            {
                                '--app-textarea-max-height': props.maxHeight ? convertToUnit(props.maxHeight) : undefined,
                                '--app-textarea-scroll-bar-width': convertToUnit(scrollbarWidth.value)
                            },
                            props.style
                        ]
                    } as Record<string, unknown>,
                    rootAttrs,
                    inputProps,
                    { centerAffix, focused: isFocused.value }
                ),
                {
                    ...slots,
                    default: ({ id, isDisabled, isDirty, isReadonly, isValid, hasDetails }: Record<string, Ref>) =>
                        h(
                            KitField,
                            mergeProps(
                                {
                                    ref: vFieldRef,
                                    style: { '--app-textarea-control-height': controlHeight.value },
                                    onClick: onControlClick,
                                    onMousedown: onControlMousedown,
                                    'onClick:prependInner': props['onClick:prependInner'],
                                    'onClick:appendInner': props['onClick:appendInner']
                                } as Record<string, unknown>,
                                fieldProps,
                                {
                                    id: id!.value,
                                    active: isActive.value || isDirty!.value,
                                    labelId: `${id!.value}-label`,
                                    centerAffix,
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
                                    return h(Fragment, null, [
                                        props.prefix && h('span', { class: 'app-text-field__prefix' }, [props.prefix]),
                                        withDirectives(
                                            h(
                                                'textarea',
                                                mergeProps(
                                                    {
                                                        ref: (val: unknown) => {
                                                            textareaRef.value = controlRef.value = val as HTMLTextAreaElement;
                                                        },
                                                        class: fieldClass,
                                                        value: model.value,
                                                        onInput,
                                                        autofocus: props.autofocus,
                                                        readonly: isReadonly!.value,
                                                        disabled: isDisabled!.value,
                                                        placeholder: props.placeholder,
                                                        rows: props.rows,
                                                        name: autocomplete.fieldName.value,
                                                        autocomplete: autocomplete.fieldAutocomplete.value,
                                                        onFocus,
                                                        onBlur: blur,
                                                        'aria-labelledby': `${id!.value}-label`,
                                                        'aria-invalid': isValid!.value === false || undefined
                                                    } as Record<string, unknown>,
                                                    slotProps,
                                                    inputAttrs
                                                )
                                            ),
                                            [[vIntersect, { handler: onIntersect }, undefined, { once: true }]]
                                        ),
                                        props.autoGrow &&
                                            withDirectives(
                                                h('textarea', {
                                                    class: [fieldClass, 'app-textarea__sizer'],
                                                    id: `${slotProps.id}-sizer`,
                                                    'onUpdate:modelValue': (value: unknown) => {
                                                        model.value = value;
                                                    },
                                                    ref: sizerRef,
                                                    readonly: true,
                                                    'aria-hidden': 'true'
                                                }),
                                                [[vModelText, model.value]]
                                            ),
                                        props.suffix && h('span', { class: 'app-text-field__suffix' }, [props.suffix])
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
