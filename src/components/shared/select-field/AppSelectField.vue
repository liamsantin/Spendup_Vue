<script lang="ts">
/**
 * Liste de choix (`app-select-field`), maison : reprise de `VSelect` de Vuetify 3.12.8 (licence MIT),
 * même DOM, choix simple ou multiple, puces, recherche par les premières lettres, clavier et validation. Le menu
 * est `AppMenu`. Usages : docs/components/composants-maison.md.
 */
import '@/scss/components/select-field.css';
import {
    camelize,
    computed,
    defineComponent,
    Fragment,
    h,
    mergeProps,
    nextTick,
    ref,
    shallowRef,
    toRef,
    watch,
    type PropType,
    type Ref
} from 'vue';
import { useInputIcon } from '@/components/shared/input/inputIcon';
import { TEXT_FIELD_KEYS, textFieldProps } from '@/components/shared/input/textFieldProps';
import { useAutocomplete } from '@/components/shared/input/textInput';
import { deepEqual } from '@/components/shared/kit/deepEqual';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { DialogTransition } from '@/components/shared/kit/dialogTransition';
import { filterProps, forwardRefs, matchesSelector, omit, wrapInArray } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { useLocale } from '@/components/shared/kit/theme';
import type { TransitionValue } from '@/components/shared/kit/transition';
import { useForm } from '@/components/shared/kit/validation';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import { highlightResult, listFilterProps, useFilter } from './listFilter';
import { useItems, type ListItem } from './listItems';
import {
    isPrintable,
    selectProps,
    useFocusGroups,
    useFocusRepair,
    useMenuActivator,
    useScrolling,
    type ListRef,
    type MenuRef,
    type TextFieldRef,
    type VirtualScrollRef
} from './selectBehavior';
import { renderMenuContent, renderMenuIcon, renderSelections } from './selectRender';

/** Accepte `prepend-icon` et `prepend-avatar` dans les props d'un élément. */
function camelizeProps(props: ListItem['props']): ListItem['props'] {
    return Object.fromEntries(Object.entries(props).map(([key, value]) => [camelize(key), value])) as ListItem['props'];
}

/** Délai (ms) au-delà duquel une lettre tapée commence une nouvelle recherche. */
const KEYBOARD_LOOKUP_THRESHOLD = 1000;

export default defineComponent({
    name: 'AppSelectField',
    props: {
        search: String,
        ...listFilterProps,
        ...selectProps,
        ...omit(textFieldProps, ['validationValue', 'dirty']),
        modelValue: { type: null, default: null },
        role: { type: String, default: 'combobox' },
        transition: {
            type: null as unknown as PropType<TransitionValue>,
            default: (): TransitionValue => ({ component: DialogTransition }),
            validator: (val: unknown) => val !== true
        },
        ...asProp
    },
    emits: ['update:focused', 'update:modelValue', 'update:menu', 'update:search'],
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppSelectField');
        const { t } = useLocale();
        const textFieldRef = ref<TextFieldRef>();
        const menuRef = ref<MenuRef>();
        const headerRef = ref<HTMLElement>();
        const footerRef = ref<HTMLElement>();
        const virtualScrollRef = ref<VirtualScrollRef>();
        const listRef = ref<ListRef>();
        const { items, transformIn, transformOut } = useItems(props);
        const search = useProxiedModel<string>(props, 'search', '');
        const { filteredItems, getMatches } = useFilter(props, items, () => search.value);
        const model = useProxiedModel<ListItem[], unknown>(
            props,
            'modelValue',
            [],
            (v) => transformIn(v === null ? [null] : wrapInArray(v)),
            (v) => {
                const transformed = transformOut(v);
                return props.multiple ? transformed : (transformed[0] ?? null);
            }
        );
        const isSame = (a: unknown, b: unknown): boolean => (props.valueComparator || deepEqual)(a, b);
        const counterValue = computed(() =>
            typeof props.counterValue === 'function'
                ? props.counterValue(model.value as never)
                : typeof props.counterValue === 'number'
                  ? props.counterValue
                  : model.value.length
        );
        const form = useForm(props);
        const autocomplete = useAutocomplete(props);
        const selectedValues = computed(() => model.value.map((selection) => selection.value));
        const isFocused = shallowRef(false);
        const closableChips = toRef(() => props.closableChips && !form.isReadonly.value && !form.isDisabled.value);
        const { InputIcon } = useInputIcon(props);
        const displayItems = computed(() => {
            const baseItems = search.value ? filteredItems.value : items.value;
            return props.hideSelected ? baseItems.filter((item) => !model.value.some((s) => isSame(s, item))) : baseItems;
        });
        const menuDisabled = computed(
            () => (props.hideNoData && !displayItems.value.length) || form.isReadonly.value || form.isDisabled.value
        );
        const menuModel = useProxiedModel<boolean>(props, 'menu');
        const menu = computed({
            get: () => menuModel.value,
            set: (v) => {
                if (menuModel.value && !v && menuRef.value?.ΨopenChildren?.size) return;
                if (v && menuDisabled.value) return;
                menuModel.value = v;
            }
        });
        const { menuId, ariaExpanded, ariaControls } = useMenuActivator(menu);
        const menuProps = computed(() => ({
            ...props.menuProps,
            activatorProps: { ...(props.menuProps?.activatorProps || {}), 'aria-haspopup': 'listbox' }
        }));
        const listEvents = useScrolling(listRef, textFieldRef);
        const repairOrphanedFocus = useFocusRepair(
            menu,
            () => menuRef.value?.contentEl,
            () => textFieldRef.value?.controlRef
        );
        const { onTabKeydown } = useFocusGroups({
            groups: [
                { type: 'element', contentRef: headerRef },
                { type: 'list', contentRef: listRef, displayItemsCount: () => displayItems.value.length },
                { type: 'element', contentRef: footerRef }
            ],
            onLeave: () => {
                menu.value = false;
                textFieldRef.value?.focus();
            }
        });

        function onClear() {
            if (props.openOnClear) menu.value = true;
        }
        function onMousedownControl() {
            if (menuDisabled.value) return;
            menu.value = !menu.value;
        }
        function onMenuKeydown(e: KeyboardEvent) {
            if (e.key === 'Tab') onTabKeydown(e);
            if (listRef.value?.$el.contains(e.target as Node) && isPrintable(e)) onKeydown(e);
        }

        // Recherche par les premières lettres, comme une liste de choix du navigateur.
        let lookupPrefix = '';
        let lookupIndex = 0;
        let lookupLastTime: number | undefined;
        function findByPrefix(): [ListItem, number] | undefined {
            const list = displayItems.value;
            for (let i = lookupIndex; i < list.length; i++) {
                if (list[i]!.title.toLowerCase().startsWith(lookupPrefix)) return [list[i]!, i];
            }
            return undefined;
        }
        function lookup(key: string): [ListItem, number] | undefined {
            let result = findByPrefix();
            if (result) return result;
            if (lookupPrefix.at(-1) === lookupPrefix.at(-2)) {
                // Même lettre répétée : élément suivant qui commence par elle.
                lookupPrefix = lookupPrefix.slice(0, -1);
                lookupIndex++;
                result = findByPrefix();
                if (result) return result;
            }
            // Rien plus bas : on repart du haut, puis de la dernière lettre seule.
            lookupIndex = 0;
            result = findByPrefix();
            if (result) return result;
            lookupPrefix = key;
            return findByPrefix();
        }

        function onKeydown(e: KeyboardEvent) {
            if (!e.key || form.isReadonly.value) return;
            if (['Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) e.preventDefault();
            if (['Enter', 'ArrowDown', ' '].includes(e.key)) menu.value = true;
            if (['Escape', 'Tab'].includes(e.key)) menu.value = false;
            if (props.clearable && e.key === 'Backspace') {
                e.preventDefault();
                model.value = [];
                onClear();
                return;
            }
            if (e.key === 'Home') listRef.value?.focus('first');
            else if (e.key === 'End') listRef.value?.focus('last');
            if (!isPrintable(e)) return;
            const now = performance.now();
            if (lookupLastTime !== undefined && now - lookupLastTime > KEYBOARD_LOOKUP_THRESHOLD) {
                lookupPrefix = '';
                lookupIndex = 0;
            }
            const key = e.key.toLowerCase();
            lookupPrefix += key;
            lookupLastTime = now;
            const result = lookup(key);
            if (!result) return;
            const [item, index] = result;
            lookupIndex = index;
            listRef.value?.focus(index);
            if (!props.multiple) model.value = [item];
        }

        /** `set` à `null` : ajoute ou retire selon l'état. */
        function select(item: ListItem, set: boolean | null = true) {
            if (item.props.disabled) return;
            if (props.multiple) {
                const index = model.value.findIndex((selection) => isSame(selection.value, item.value));
                const add = set == null ? !~index : set;
                if (~index) {
                    const value = add ? [...model.value, item] : [...model.value];
                    value.splice(index, 1);
                    model.value = value;
                } else if (add) {
                    model.value = [...model.value, item];
                }
            } else {
                model.value = set !== false ? [item] : [];
                nextTick(() => {
                    menu.value = false;
                });
            }
        }
        function onBlur(e: FocusEvent) {
            if (!textFieldRef.value?.$el.contains(e.target as Node)) menu.value = false;
        }
        const isSelected = (item: ListItem): boolean => model.value.some((s) => isSame(s.value, item.value));
        function getSelectedFocusableIndex(): number {
            if (!model.value.length) return -1;
            let focusableIndex = 0;
            for (const item of displayItems.value) {
                if (isSelected(item)) return item.props.disabled ? -1 : focusableIndex;
                if (!item.props.disabled) focusableIndex++;
            }
            return -1;
        }
        function onAfterEnter() {
            if (props.eager) virtualScrollRef.value?.calculateVisibleItems();
            if (listRef.value && isFocused.value) {
                const index = getSelectedFocusableIndex();
                listRef.value.focus(index >= 0 ? index : 'first', { focusVisible: false });
            }
        }
        function onAfterLeave() {
            search.value = '';
            if (isFocused.value) textFieldRef.value?.focus();
        }
        function onFocusin() {
            isFocused.value = true;
        }
        function onFocusout(e: FocusEvent) {
            if (textFieldRef.value?.$el.contains(e.relatedTarget as Node | null)) return;
            if (repairOrphanedFocus(e)) return;
            isFocused.value = false;
        }
        function onModelUpdate(v: unknown) {
            const field = textFieldRef.value as unknown as Element | undefined;
            if (v == null) {
                model.value = [];
            } else if (matchesSelector(field, ':autofill') || matchesSelector(field, ':-webkit-autofill')) {
                const item = items.value.find((candidate) => candidate.title === v);
                if (item) select(item);
            } else if (textFieldRef.value) {
                textFieldRef.value.value = '';
            }
        }

        watch(menu, () => {
            if (props.hideSelected || !menu.value || !model.value.length || props.noAutoScroll) return;
            const index = displayItems.value.findIndex(isSelected);
            window.requestAnimationFrame(() => {
                if (index >= 0) virtualScrollRef.value?.scrollToIndex(index);
            });
        });
        watch(items, (newVal, oldVal) => {
            if (menu.value) return;
            if (isFocused.value && props.hideNoData && !oldVal.length && newVal.length) menu.value = true;
        });

        expose(forwardRefs({ isFocused, menu, search, filteredItems, select }, textFieldRef));
        provideSubDefaults();

        return () => {
            const isDirty = model.value.length > 0;
            const placeholder =
                isDirty || (!isFocused.value && props.label && !props.persistentPlaceholder) ? undefined : props.placeholder;
            return h(
                AppTextField,
                mergeProps({ ref: textFieldRef } as Record<string, unknown>, filterProps(props, TEXT_FIELD_KEYS), {
                    modelValue: model.value.map((v) => v.props.title).join(', '),
                    name: undefined,
                    'onUpdate:modelValue': onModelUpdate,
                    focused: isFocused.value,
                    'onUpdate:focused': (value: boolean) => {
                        isFocused.value = value;
                    },
                    validationValue: model.externalValue,
                    counterValue: counterValue.value,
                    dirty: isDirty,
                    class: [
                        'app-select-field',
                        {
                            'app-select-field--active-menu': menu.value,
                            'app-select-field--chips': !!props.chips,
                            [`app-select-field--${props.multiple ? 'multiple' : 'single'}`]: true,
                            'app-select-field--selected': model.value.length,
                            'app-select-field--selection-slot': !!slots.selection
                        },
                        props.class
                    ],
                    style: props.style,
                    inputmode: 'none',
                    placeholder,
                    'onClick:clear': onClear,
                    'onMousedown:control': onMousedownControl,
                    onBlur,
                    onKeydown,
                    'aria-expanded': ariaExpanded.value,
                    'aria-controls': ariaControls.value
                } as Record<string, unknown>),
                {
                    ...slots,
                    default: ({ id }: { id: Ref<string> }) =>
                        h(Fragment, null, [
                            h('select', { hidden: true, multiple: props.multiple, name: autocomplete.fieldName.value }, [
                                items.value.map((item) =>
                                    h('option', {
                                        key: item.value as PropertyKey,
                                        value: item.value,
                                        selected: selectedValues.value.includes(item.value)
                                    })
                                )
                            ]),
                            h(
                                AppMenu,
                                mergeProps(
                                    {
                                        id: menuId.value,
                                        ref: menuRef,
                                        modelValue: menu.value,
                                        'onUpdate:modelValue': (value: boolean) => {
                                            menu.value = value;
                                        },
                                        activator: 'parent',
                                        disabled: menuDisabled.value,
                                        eager: props.eager,
                                        maxHeight: 310,
                                        openOnClick: false,
                                        closeOnContentClick: false,
                                        transition: props.transition,
                                        onAfterEnter,
                                        onAfterLeave
                                    } as Record<string, unknown>,
                                    menuProps.value,
                                    { contentClass: ['app-select-field__content', props.menuProps?.contentClass] } as Record<
                                        string,
                                        unknown
                                    >
                                ),
                                {
                                    default: () => [
                                        renderMenuContent({
                                            name: 'app-select-field',
                                            slots,
                                            props,
                                            refs: {
                                                header: headerRef,
                                                list: listRef,
                                                footer: footerRef,
                                                virtualScroll: virtualScrollRef
                                            },
                                            items: displayItems.value,
                                            noDataText: t(props.noDataText),
                                            menuSlotProps: { search, filteredItems: filteredItems.value },
                                            sheetAttrs: { onFocusin, onFocusout, onKeydown: onMenuKeydown },
                                            listAttrs: mergeProps(
                                                {
                                                    selected: selectedValues.value,
                                                    selectStrategy: props.multiple ? 'independent' : 'single-independent',
                                                    'aria-live': 'polite',
                                                    'aria-labelledby': `${id.value}-label`,
                                                    'aria-multiselectable': props.multiple,
                                                    color: props.itemColor ?? props.color
                                                },
                                                listEvents,
                                                props.listProps ?? {}
                                            ),
                                            mediaProps: (item) => camelizeProps(item.props),
                                            itemTitle: (item) =>
                                                search.value
                                                    ? highlightResult('app-select-field', item.title, getMatches(item)?.title)
                                                    : item.title,
                                            onSelect: (item) => select(item, null)
                                        })
                                    ]
                                }
                            ),
                            renderSelections({
                                name: 'app-select-field',
                                slots,
                                items: model.value,
                                multiple: props.multiple,
                                hasChips: !!(props.chips || slots.chip),
                                closableChips: closableChips.value,
                                onRemove: (item) => select(item, false)
                            })
                        ]),
                    'append-inner': (...args: [{ iconColor: Ref<string | undefined> }]) =>
                        renderMenuIcon(
                            { name: 'app-select-field', slots, props, color: textFieldRef.value?.fieldIconColor, InputIcon },
                            args
                        )
                }
            );
        };
    }
});
</script>
