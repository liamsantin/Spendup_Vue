import {
    computed,
    getCurrentInstance,
    inject,
    markRaw,
    nextTick,
    onBeforeMount,
    onBeforeUnmount,
    onMounted,
    provide,
    ref,
    shallowRef,
    toRef,
    unref,
    watch,
    type ComponentInternalInstance,
    type MaybeRef,
    type PropType,
    type Raw,
    type Ref
} from 'vue';
import { eventProp, wrapInArray } from './inputHelpers';
import { useProxiedModel, useToggleScope } from './observers';

/**
 * Focus, formulaire et validation des champs maison (sortie de Vuetify, phase 4) : reprise des composables `focus`,
 * `form` et `validation` de Vuetify 3.12.8 (licence MIT), sur la même clé d'injection (`Symbol.for('vuetify:form')`) :
 * un champ maison s'inscrit dans un `v-form`, et inversement. Les règles par nom (`labs/rules`) ne sont pas reprises :
 * l'application ne les installe pas.
 */

// --- Focus ------------------------------------------------------------------------------------------------------------

export const focusProps = { focused: Boolean, 'onUpdate:focused': eventProp };

export function useFocus(props: Record<string, unknown>, name: string) {
    const isFocused = useProxiedModel<boolean>(props, 'focused');
    return {
        focusClasses: toRef(() => ({ [`${name}--focused`]: isFocused.value })),
        isFocused,
        focus: () => {
            isFocused.value = true;
        },
        blur: () => {
            isFocused.value = false;
        }
    };
}

// --- Formulaire ---------------------------------------------------------------------------------------------------------

export const FORM_KEY = Symbol.for('vuetify:form');

export type ValidationResult = string | boolean;
export type ValidationRule =
    | ValidationResult
    | PromiseLike<ValidationResult>
    | ((value: never) => ValidationResult)
    | ((value: never) => PromiseLike<ValidationResult>);
export type ValidateOn = 'blur' | 'input' | 'submit' | 'invalid-input' | 'lazy' | 'eager' | (string & {});

export interface FormField {
    id: number | string;
    validate: () => Promise<string[]>;
    reset: () => Promise<void>;
    resetValidation: () => Promise<void>;
    vm: Raw<ComponentInternalInstance>;
    isValid: boolean | null;
    errorMessages: string[];
}

export interface FieldValidationResult {
    id: number | string;
    errorMessages: string[];
}

export interface FormValidationResult {
    valid: boolean;
    errors: FieldValidationResult[];
}

interface FormProvide {
    register: (item: {
        id: number | string;
        vm: ComponentInternalInstance;
        validate: () => Promise<string[]>;
        reset: () => Promise<void>;
        resetValidation: () => Promise<void>;
    }) => void;
    unregister: (id: number | string) => void;
    update: (id: number | string, isValid: boolean | null, errorMessages: string[]) => void;
    items: Ref<FormField[]>;
    isDisabled: Readonly<Ref<boolean>>;
    isReadonly: Readonly<Ref<boolean>>;
    isValidating: Ref<boolean>;
    isValid: Ref<boolean | null>;
    validateOn: Readonly<Ref<ValidateOn | undefined>>;
}

export const formProps = {
    disabled: Boolean,
    fastFail: Boolean,
    readonly: Boolean,
    modelValue: { type: Boolean as PropType<boolean | null>, default: null },
    validateOn: { type: String as PropType<ValidateOn>, default: 'input' }
};

export function createForm(props: {
    disabled?: boolean;
    fastFail?: boolean;
    readonly?: boolean;
    modelValue?: boolean | null;
    validateOn?: ValidateOn;
}) {
    const model = useProxiedModel<boolean | null>(props as Record<string, unknown>, 'modelValue');
    const isDisabled = toRef(() => !!props.disabled);
    const isReadonly = toRef(() => !!props.readonly);
    const isValidating = shallowRef(false);
    const items = ref([]) as Ref<FormField[]>;
    const errors = ref<FieldValidationResult[]>([]);

    async function validate(): Promise<FormValidationResult> {
        const results: FieldValidationResult[] = [];
        let valid = true;
        errors.value = [];
        isValidating.value = true;
        for (const item of items.value) {
            const itemErrorMessages = await item.validate();
            if (itemErrorMessages.length > 0) {
                valid = false;
                results.push({ id: item.id, errorMessages: itemErrorMessages });
            }
            if (!valid && props.fastFail) break;
        }
        errors.value = results;
        isValidating.value = false;
        return { valid, errors: errors.value };
    }
    function reset(): void {
        items.value.forEach((item) => item.reset());
    }
    function resetValidation(): void {
        items.value.forEach((item) => item.resetValidation());
    }

    watch(
        items,
        () => {
            let valid = 0;
            let invalid = 0;
            const results: FieldValidationResult[] = [];
            for (const item of items.value) {
                if (item.isValid === false) {
                    invalid++;
                    results.push({ id: item.id, errorMessages: item.errorMessages });
                } else if (item.isValid === true) valid++;
            }
            errors.value = results;
            model.value = invalid > 0 ? false : valid === items.value.length ? true : null;
        },
        { deep: true, flush: 'post' }
    );

    const form: FormProvide = {
        register: ({ id, vm, validate: validateItem, reset: resetItem, resetValidation: resetItemValidation }) => {
            if (import.meta.env.DEV && items.value.some((item) => item.id === id)) {
                console.warn(`[App] Deux champs du même nom dans un formulaire : "${id}"`);
            }
            items.value.push({
                id,
                validate: validateItem,
                reset: resetItem,
                resetValidation: resetItemValidation,
                vm: markRaw(vm),
                isValid: null,
                errorMessages: []
            });
        },
        unregister: (id) => {
            items.value = items.value.filter((item) => item.id !== id);
        },
        update: (id, isValid, errorMessages) => {
            const found = items.value.find((item) => item.id === id);
            if (!found) return;
            found.isValid = isValid;
            found.errorMessages = errorMessages;
        },
        isDisabled,
        isReadonly,
        isValidating,
        isValid: model,
        items,
        validateOn: toRef(() => props.validateOn)
    };
    provide(FORM_KEY, form);

    return { errors, isDisabled, isReadonly, isValidating, isValid: model as Ref<boolean | null>, items, validate, reset, resetValidation };
}

export function useForm(props: { readonly?: boolean | null; disabled?: boolean | null }) {
    const form = inject<FormProvide | null>(FORM_KEY, null);
    return {
        form,
        isReadonly: computed(() => !!(props.readonly ?? form?.isReadonly.value)),
        isDisabled: computed(() => !!(props.disabled ?? form?.isDisabled.value))
    };
}

// --- Validation d'un champ ------------------------------------------------------------------------------------------------

export const validationProps = {
    disabled: { type: Boolean as PropType<boolean | null>, default: null },
    error: Boolean,
    errorMessages: { type: [Array, String] as PropType<string | readonly string[] | null>, default: () => [] },
    maxErrors: { type: [Number, String], default: 1 },
    name: String,
    label: String,
    readonly: { type: Boolean as PropType<boolean | null>, default: null },
    rules: { type: Array as PropType<readonly ValidationRule[]>, default: () => [] },
    modelValue: null,
    validateOn: String as PropType<ValidateOn>,
    validationValue: null,
    ...focusProps
};

export interface ValidationState {
    disabled?: boolean | null;
    error?: boolean;
    errorMessages?: string | readonly string[] | null;
    focused?: boolean;
    maxErrors?: string | number;
    name?: string;
    readonly?: boolean | null;
    rules: readonly ValidationRule[];
    validateOn?: ValidateOn;
    validationValue?: unknown;
}

export function useValidation(props: ValidationState, name: string, id: MaybeRef<string | number>) {
    const model = useProxiedModel(props as unknown as Record<string, unknown>, 'modelValue');
    const validationModel = computed(() => (props.validationValue === undefined ? model.value : props.validationValue));
    const { form, isReadonly, isDisabled } = useForm(props);
    const internalErrorMessages = ref<string[]>([]);
    const isPristine = shallowRef(true);
    const isDirty = computed(
        () =>
            !!(
                wrapInArray(model.value === '' ? null : model.value).length ||
                wrapInArray(validationModel.value === '' ? null : validationModel.value).length
            )
    );
    const errorMessages = computed(() =>
        props.errorMessages?.length
            ? wrapInArray(props.errorMessages as string | string[])
                  .concat(internalErrorMessages.value)
                  .slice(0, Math.max(0, Number(props.maxErrors)))
            : internalErrorMessages.value
    );
    const validateOn = computed(() => {
        let value = (props.validateOn ?? form?.validateOn.value) || 'input';
        if (value === 'lazy') value = 'input lazy';
        if (value === 'eager') value = 'input eager';
        const set = new Set(value.split(' '));
        return {
            input: set.has('input'),
            blur: set.has('blur') || set.has('input') || set.has('invalid-input'),
            invalidInput: set.has('invalid-input'),
            lazy: set.has('lazy'),
            eager: set.has('eager')
        };
    });
    const isValid = computed(() => {
        if (props.error || props.errorMessages?.length) return false;
        if (!props.rules.length) return true;
        if (isPristine.value) return internalErrorMessages.value.length || validateOn.value.lazy ? null : true;
        return !internalErrorMessages.value.length;
    });
    const isValidating = shallowRef(false);
    const validationClasses = computed(() => ({
        [`${name}--error`]: isValid.value === false,
        [`${name}--dirty`]: isDirty.value,
        [`${name}--disabled`]: isDisabled.value,
        [`${name}--readonly`]: isReadonly.value
    }));

    const vm = getCurrentInstance();
    if (!vm) throw new Error('[App] useValidation hors d’un setup');
    const uid = computed(() => props.name ?? unref(id));

    onBeforeMount(() => {
        form?.register({ id: uid.value, vm, validate, reset, resetValidation });
    });
    onBeforeUnmount(() => {
        form?.unregister(uid.value);
    });
    onMounted(async () => {
        if (!validateOn.value.lazy) await validate(!validateOn.value.eager);
        form?.update(uid.value, isValid.value, errorMessages.value);
    });

    useToggleScope(
        () => validateOn.value.input || (validateOn.value.invalidInput && isValid.value === false),
        () => {
            watch(validationModel, () => {
                if (validationModel.value != null) {
                    validate();
                } else if (props.focused) {
                    const unwatch = watch(
                        () => props.focused,
                        (val) => {
                            if (!val) validate();
                            unwatch();
                        }
                    );
                }
            });
        }
    );
    useToggleScope(
        () => validateOn.value.blur,
        () => {
            watch(
                () => props.focused,
                (val) => {
                    if (!val) validate();
                }
            );
        }
    );
    watch([isValid, errorMessages], () => {
        form?.update(uid.value, isValid.value, errorMessages.value);
    });

    async function reset(): Promise<void> {
        model.value = null;
        await nextTick();
        await resetValidation();
    }
    async function resetValidation(): Promise<void> {
        isPristine.value = true;
        if (!validateOn.value.lazy) await validate(!validateOn.value.eager);
        else internalErrorMessages.value = [];
    }
    async function validate(silent = false): Promise<string[]> {
        const results: string[] = [];
        isValidating.value = true;
        for (const rule of props.rules) {
            if (results.length >= Number(props.maxErrors ?? 1)) break;
            const handler = (typeof rule === 'function' ? rule : () => rule) as (
                value: unknown
            ) => ValidationResult | PromiseLike<ValidationResult>;
            const result = await handler(validationModel.value);
            if (result === true) continue;
            if (result !== false && typeof result !== 'string') {
                console.warn(`[App] ${String(result)} n’est pas un résultat de règle valide : rendre vrai, ou un texte.`);
                continue;
            }
            results.push(result || '');
        }
        internalErrorMessages.value = results;
        isValidating.value = false;
        isPristine.value = silent;
        return internalErrorMessages.value;
    }

    return {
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
    };
}
