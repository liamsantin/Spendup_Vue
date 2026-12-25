<script lang="ts">
/**
 * Autocomplétion (`app-autocomplete`), maison : reprise de `VAutocomplete` de Vuetify 3.12.8
 * (licence MIT), même DOM, filtre avec passages mis en évidence, choix simple ou multiple, puces et clavier. Le menu
 * est `AppMenu`. Usages : docs/components/composants-maison.md.
 */
import '@/scss/components/autocomplete.css';
import { computed, defineComponent, Fragment, h, mergeProps, nextTick, ref, shallowRef, toRef, watch, type PropType, type Ref } from 'vue';
import { useInputIcon } from '@/components/shared/input/inputIcon';
import { TEXT_FIELD_KEYS, textFieldProps } from '@/components/shared/input/textFieldProps';
import { deepEqual } from '@/components/shared/kit/deepEqual';
import { asProp, useComponentDefaults } from '@/components/shared/kit/defaults';
import { filterProps, forwardRefs, matchesSelector, omit, wrapInArray } from '@/components/shared/kit/inputHelpers';
import { useProxiedModel } from '@/components/shared/kit/observers';
import { useTextColor } from '@/components/shared/kit/styling';
import { useLocale } from '@/components/shared/kit/theme';
import { useForm } from '@/components/shared/kit/validation';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import { highlightResult, listFilterProps, useFilter } from '@/components/shared/select-field/listFilter';
import { useItems, type ListItem } from '@/components/shared/select-field/listItems';
import {
    FRAME_ACTIVATOR_PROPS,
    isPrintable,
    selectProps,
    useFocusGroups,
    useFocusRepair,
    useListLabel,
    useMenuActivator,
    useScrolling,
    type ListRef,
    type MenuRef,
    type TextFieldRef,
    type VirtualScrollRef
} from '@/components/shared/select-field/selectBehavior';
import { renderMenuContent, renderMenuIcon, renderSelections } from '@/components/shared/select-field/selectRender';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

export default defineComponent({
    name: 'AppAutocomplete',
    props: {
        autoSelectFirst: [Boolean, String] as PropType<boolean | 'exact'>,
        clearOnSelect: Boolean,
        search: String,
        ...listFilterProps,
        ...selectProps,
        ...omit(textFieldProps, ['validationValue', 'dirty']),
        modelValue: { type: null, default: null },
        role: { type: String, default: 'combobox' },
        ...asProp
    },
    emits: ['update:focused', 'update:search', 'update:modelValue', 'update:menu'],
    setup(rawProps, { slots, expose }) {
        const { props, provideSubDefaults } = useComponentDefaults(rawProps, 'AppAutocomplete');
        const { t } = useLocale();
        const textFieldRef = ref<TextFieldRef>();
        const isFocused = shallowRef(false);
        /** Rien n'a encore été tapé : la liste entière est proposée. */
        const isPristine = shallowRef(true);
        const listHasFocus = shallowRef(false);
        const menuRef = ref<MenuRef>();
        const virtualScrollRef = ref<VirtualScrollRef>();
        /** Valeur désignée au clavier (choix multiple) ; -1 : aucune. */
        const selectionIndex = shallowRef(-1);
        /** Recherche figée pendant la fermeture du menu, pour que la liste ne change pas sous les yeux. */
        const searchLock = shallowRef<string | null>(null);
        const { items, transformIn, transformOut } = useItems(props);
        const { textColorClasses, textColorStyles } = useTextColor(() => props.color);
        const { InputIcon } = useInputIcon(props);
        const search = useProxiedModel<string | null | undefined>(props, 'search', '');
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
        const counterValue = computed(() =>
            typeof props.counterValue === 'function'
                ? props.counterValue(model.value as never)
                : typeof props.counterValue === 'number'
                  ? props.counterValue
                  : model.value.length
        );
        const form = useForm(props);
        const { filteredItems, getMatches } = useFilter(props, items, () => searchLock.value ?? (isPristine.value ? '' : search.value));
        const displayItems = computed(() =>
            props.hideSelected && searchLock.value === null
                ? filteredItems.value.filter((item) => !model.value.some((s) => s.value === item.value))
                : filteredItems.value
        );
        const closableChips = toRef(() => props.closableChips && !form.isReadonly.value && !form.isDisabled.value);
        const hasChips = computed(() => !!(props.chips || slots.chip));
        const hasSelectionSlot = computed(() => hasChips.value || !!slots.selection);
        const selectedValues = computed(() => model.value.map((selection) => selection.props.value));
        const firstSelectableItem = computed(() => displayItems.value.find((x) => x.type === 'item' && !x.props.disabled));
        const highlightFirst = computed(() => {
            const selectFirst =
                props.autoSelectFirst === true || (props.autoSelectFirst === 'exact' && search.value === firstSelectableItem.value?.title);
            return selectFirst && displayItems.value.length > 0 && !isPristine.value && !listHasFocus.value;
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
        const listRef = ref<ListRef>();
        const headerRef = ref<HTMLElement>();
        const footerRef = ref<HTMLElement>();
        const listEvents = useScrolling(listRef, textFieldRef);
        const listLabel = useListLabel(props, menu, textFieldRef);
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
            search.value = '';
        }
        function onMousedownControl() {
            if (menuDisabled.value) return;
            menu.value = true;
        }
        function onMousedownMenuIcon(e: MouseEvent) {
            if (menuDisabled.value) return;
            if (isFocused.value) {
                e.preventDefault();
                e.stopPropagation();
            }
            menu.value = !menu.value;
        }
        function onMenuKeydown(e: KeyboardEvent) {
            if (e.key === 'Tab') onTabKeydown(e);
            if (listRef.value?.$el.contains(e.target as Node) && (isPrintable(e) || e.key === 'Backspace')) textFieldRef.value?.focus();
        }

        /** Retour arrière ou suppression : retire la valeur désignée, ou désigne la dernière. */
        function onDeleteKey(e: KeyboardEvent) {
            const length = model.value.length;
            if (!props.multiple && hasSelectionSlot.value && length > 0 && !search.value) {
                select(model.value[0], false);
                return;
            }
            if (~selectionIndex.value) {
                e.preventDefault();
                const original = selectionIndex.value;
                select(model.value[original], false);
                selectionIndex.value = original >= length - 1 ? length - 2 : original;
            } else if (e.key === 'Backspace' && !search.value) {
                selectionIndex.value = length - 1;
            }
        }
        /** Choix multiple : flèches gauche et droite d'une valeur à l'autre. */
        function onSelectionKeydown(e: KeyboardEvent, selectionStart: number | null | undefined) {
            if (e.key === 'ArrowLeft') {
                if (selectionIndex.value < 0 && selectionStart && selectionStart > 0) return;
                const prev = selectionIndex.value > -1 ? selectionIndex.value - 1 : model.value.length - 1;
                if (model.value[prev]) {
                    selectionIndex.value = prev;
                } else {
                    const searchLength = search.value?.length ?? null;
                    selectionIndex.value = -1;
                    textFieldRef.value?.setSelectionRange(searchLength, searchLength);
                }
            } else if (e.key === 'ArrowRight') {
                if (selectionIndex.value < 0) return;
                const next = selectionIndex.value + 1;
                if (model.value[next]) {
                    selectionIndex.value = next;
                } else {
                    selectionIndex.value = -1;
                    textFieldRef.value?.setSelectionRange(0, 0);
                }
            } else if (~selectionIndex.value && isPrintable(e)) {
                selectionIndex.value = -1;
            }
        }
        function onKeydown(e: KeyboardEvent) {
            if (form.isReadonly.value) return;
            const selectionStart = textFieldRef.value?.selectionStart;
            if (['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) e.preventDefault();
            if (['Enter', 'ArrowDown'].includes(e.key)) menu.value = true;
            if (e.key === 'Escape') menu.value = false;
            const first = firstSelectableItem.value;
            if (highlightFirst.value && ['Enter', 'Tab'].includes(e.key) && first && !model.value.some((s) => s.value === first.value)) {
                select(first);
            }
            if (e.key === 'ArrowDown' && highlightFirst.value) listRef.value?.focus('next');
            if (['Backspace', 'Delete'].includes(e.key)) onDeleteKey(e);
            else if (props.multiple) onSelectionKeydown(e, selectionStart);
        }
        /** Remplissage automatique du navigateur : choisit l'élément du même titre. */
        function onChange(e: Event) {
            const field = textFieldRef.value as unknown as Element | undefined;
            if (!matchesSelector(field, ':autofill') && !matchesSelector(field, ':-webkit-autofill')) return;
            const item = items.value.find((candidate) => candidate.title === (e.target as HTMLInputElement).value);
            if (item) select(item);
        }
        function onAfterEnter() {
            if (props.eager) virtualScrollRef.value?.calculateVisibleItems();
        }
        function onAfterLeave() {
            if (isFocused.value) {
                isPristine.value = true;
                textFieldRef.value?.focus();
            }
            searchLock.value = null;
        }
        function onFocusin() {
            isFocused.value = true;
            setTimeout(() => {
                listHasFocus.value = true;
            });
        }
        function onFocusout(e: FocusEvent) {
            listHasFocus.value = false;
            if (textFieldRef.value?.$el.contains(e.relatedTarget as Node | null)) return;
            if (repairOrphanedFocus(e)) return;
            isFocused.value = false;
        }
        function onUpdateModelValue(v: unknown) {
            if (v == null || (v === '' && !props.multiple && !hasSelectionSlot.value)) model.value = [];
        }
        function onBlur(e: FocusEvent) {
            if (menuRef.value?.contentEl?.contains(e.relatedTarget as Node | null)) isFocused.value = true;
        }
        const isSelecting = shallowRef(false);

        /** `set` à `null` : ajoute ou retire selon l'état. */
        function select(item: ListItem | undefined, set: boolean | null = true) {
            if (!item || item.props.disabled) return;
            if (props.multiple) {
                const index = model.value.findIndex((selection) => (props.valueComparator || deepEqual)(selection.value, item.value));
                const add = set == null ? !~index : set;
                if (~index) {
                    const value = add ? [...model.value, item] : [...model.value];
                    value.splice(index, 1);
                    model.value = value;
                } else if (add) {
                    model.value = [...model.value, item];
                }
                if (props.clearOnSelect) search.value = '';
            } else {
                const add = set !== false;
                model.value = add ? [item] : [];
                searchLock.value = isPristine.value ? '' : (search.value ?? '');
                search.value = add && !hasSelectionSlot.value ? item.title : '';
                // Après la réaction au changement de recherche.
                nextTick(() => {
                    menu.value = false;
                    isPristine.value = true;
                });
            }
        }

        watch(isFocused, (val, oldVal) => {
            if (val === oldVal) return;
            if (val) {
                isSelecting.value = true;
                search.value = props.multiple || hasSelectionSlot.value ? '' : String(model.value.at(-1)?.props.title ?? '');
                isPristine.value = true;
                nextTick(() => {
                    isSelecting.value = false;
                });
            } else {
                if (!props.multiple && search.value == null) model.value = [];
                menu.value = false;
                if (!isPristine.value && search.value) searchLock.value = search.value;
                search.value = '';
                selectionIndex.value = -1;
            }
        });
        watch(search, (val) => {
            if (!isFocused.value || isSelecting.value) return;
            if (val) menu.value = true;
            isPristine.value = !val;
        });
        watch(menu, (val) => {
            if (!props.hideSelected && val && model.value.length && isPristine.value) {
                const index = displayItems.value.findIndex((item) => model.value.some((s) => item.value === s.value));
                window.requestAnimationFrame(() => {
                    if (index >= 0) virtualScrollRef.value?.scrollToIndex(index);
                });
            }
            if (val) searchLock.value = null;
        });
        watch(items, (newVal, oldVal) => {
            if (menu.value) return;
            if (isFocused.value && !oldVal.length && newVal.length) menu.value = true;
        });

        expose(forwardRefs({ isFocused, isPristine, menu, search, filteredItems, select }, textFieldRef));
        provideSubDefaults();

        return () => {
            const isDirty = model.value.length > 0;
            return h(
                AppTextField,
                mergeProps({ ref: textFieldRef } as Record<string, unknown>, filterProps(props, TEXT_FIELD_KEYS), {
                    modelValue: search.value,
                    'onUpdate:modelValue': [
                        (value: string) => {
                            search.value = value;
                        },
                        onUpdateModelValue
                    ],
                    focused: isFocused.value,
                    'onUpdate:focused': (value: boolean) => {
                        isFocused.value = value;
                    },
                    validationValue: model.externalValue,
                    counterValue: counterValue.value,
                    dirty: isDirty,
                    onChange,
                    class: [
                        'app-autocomplete',
                        `app-autocomplete--${props.multiple ? 'multiple' : 'single'}`,
                        {
                            'app-autocomplete--active-menu': menu.value,
                            'app-autocomplete--chips': !!props.chips,
                            'app-autocomplete--selection-slot': !!hasSelectionSlot.value,
                            'app-autocomplete--selecting-index': selectionIndex.value > -1
                        },
                        props.class
                    ],
                    style: props.style,
                    readonly: form.isReadonly.value,
                    placeholder: isDirty ? undefined : props.placeholder,
                    'onClick:clear': onClear,
                    'onMousedown:control': onMousedownControl,
                    onKeydown,
                    onBlur,
                    'aria-expanded': ariaExpanded.value,
                    'aria-controls': ariaControls.value
                } as Record<string, unknown>),
                {
                    ...slots,
                    default: ({ id }: { id: Ref<string> }) =>
                        h(Fragment, null, [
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
                                        onAfterEnter,
                                        onAfterLeave
                                    } as Record<string, unknown>,
                                    props.menuProps ?? {},
                                    {
                                        activatorProps: { ...props.menuProps?.activatorProps, ...FRAME_ACTIVATOR_PROPS },
                                        contentClass: ['app-autocomplete__content', props.menuProps?.contentClass]
                                    } as Record<string, unknown>
                                ),
                                {
                                    default: () => [
                                        renderMenuContent({
                                            name: 'app-autocomplete',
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
                                            sheetAttrs: { onFocusin, onKeydown: onMenuKeydown },
                                            listAttrs: mergeProps(
                                                {
                                                    filterable: true,
                                                    selected: selectedValues.value,
                                                    selectStrategy: props.multiple ? 'independent' : 'single-independent',
                                                    onMousedown: (e: MouseEvent) => e.preventDefault(),
                                                    onFocusout,
                                                    'aria-live': 'polite',
                                                    ...listLabel(id.value),
                                                    color: props.itemColor ?? props.color
                                                },
                                                listEvents,
                                                props.listProps ?? {}
                                            ),
                                            itemAttrs: (item) => ({
                                                active: highlightFirst.value && item === firstSelectableItem.value ? true : undefined
                                            }),
                                            itemTitle: (item) =>
                                                isPristine.value
                                                    ? item.title
                                                    : highlightResult('app-autocomplete', item.title, getMatches(item)?.title),
                                            onSelect: (item) => select(item, null)
                                        })
                                    ]
                                }
                            ),
                            renderSelections({
                                name: 'app-autocomplete',
                                slots,
                                items: model.value,
                                multiple: props.multiple,
                                hasChips: hasChips.value,
                                closableChips: closableChips.value,
                                onRemove: (item) => select(item, false),
                                itemAttrs: (index) =>
                                    index === selectionIndex.value
                                        ? {
                                              class: ['app-autocomplete__selection--selected', textColorClasses.value],
                                              style: textColorStyles.value
                                          }
                                        : {}
                            })
                        ]),
                    'append-inner': (...args: [{ iconColor: Ref<string | undefined> }]) =>
                        renderMenuIcon(
                            {
                                name: 'app-autocomplete',
                                slots,
                                props,
                                color: textFieldRef.value?.fieldIconColor,
                                iconAttrs: { onMousedown: onMousedownMenuIcon, onClick: () => {}, tabindex: '-1' },
                                InputIcon
                            },
                            args
                        )
                }
            );
        };
    }
});
</script>
