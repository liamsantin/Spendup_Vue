<script setup lang="ts" generic="T extends string | number | null">
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import { computed, nextTick, ref, useAttrs, useId, watch, type StyleValue } from 'vue';
import { CheckIcon, ChevronDownIcon, PlusIcon } from 'vue-tabler-icons';
import { PERFECT_SCROLLBAR_OPTIONS } from '@/utils/helpers/scrollbar-helpers';
import { matchesSearchTokens } from '@/utils/helpers/text-search';
import {
    findExactSelectItem,
    findSelectCompletion,
    isSameSelectTitle,
    selectCreateMode
} from '@/components/shared/select/select-completion';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import { outerLabel } from '@/components/shared/kit/inputHelpers';

defineOptions({ name: 'AppSelect', inheritAttrs: false });

type SelectItem = T | Record<string, unknown>;

const props = withDefaults(
    defineProps<{
        modelValue: T;
        items: SelectItem[];
        itemTitle?: string;
        itemValue?: string;
        label?: string;
        disabled?: boolean;
        required?: boolean;
        error?: boolean;
        errorMessages?: string | string[] | null;
        hint?: string;
        persistentHint?: boolean;
        hideDetails?: boolean | 'auto';
        /** Libellé du bouton de création rapide (menu vide). */
        createLabel?: string;
        /** Libellé avec `{name}` quand une recherche n’a pas d’égal exact. */
        createNamedLabel?: string;
        searchable?: boolean;
        searchPlaceholder?: string;
        noResultsLabel?: string;
        searchMax?: number;
        /** Affiche le `label` sur la bordure, même sans valeur : pour une liste sans intitulé au-dessus d'elle. */
        floatLabel?: boolean;
    }>(),
    {
        itemTitle: 'title',
        itemValue: 'value',
        label: undefined,
        disabled: false,
        required: false,
        error: false,
        errorMessages: undefined,
        hint: undefined,
        persistentHint: false,
        hideDetails: false,
        createLabel: undefined,
        createNamedLabel: undefined,
        searchable: false,
        searchPlaceholder: undefined,
        noResultsLabel: undefined,
        searchMax: 100,
        floatLabel: false
    }
);

const emit = defineEmits<{
    'update:modelValue': [value: T];
    create: [query: string];
}>();

const attrs = useAttrs();

/** `class` et `style` vont sur le cadre, où s'appliquent les règles de l'écran appelant ; le reste va sur le champ. */
function inputAttrs(): Record<string, unknown> {
    return Object.fromEntries(Object.entries(attrs).filter(([name]) => name !== 'class' && name !== 'style'));
}

// Combobox APG (WCAG 4.1.2) : l'option active est annoncée via `aria-activedescendant`, le focus reste dans le champ.
const uid = useId();
const inputId = computed(() => (typeof attrs.id === 'string' && attrs.id ? attrs.id : `${uid}-input`));
const listboxId = `${uid}-listbox`;
const detailsId = `${uid}-details`;
const optionId = (index: number) => `${uid}-option-${index}`;
const open = ref(false);
const query = ref('');
const inputRef = ref<HTMLInputElement | null>(null);
/** Nom de la liste quand le libellé est écrit hors du champ. */
const listLabel = ref<string>();
const highlightedIndex = ref(0);

const trimmedQuery = computed(() => query.value.trim());

const normalizedItems = computed(() =>
    props.items.map((item) => {
        if (item !== null && typeof item === 'object') {
            return {
                title: String(item[props.itemTitle] ?? ''),
                value: (item[props.itemValue] ?? null) as T,
                indent: typeof item.indent === 'number' ? item.indent : 0
            };
        }
        return { title: String(item ?? ''), value: item, indent: 0 };
    })
);

function searchTitle(title: string) {
    return title.replace(/^↳\s*/, '');
}

function isEmptyValue(value: T) {
    return value === '' || value == null;
}

function isPlaceholderValue(value: T) {
    return isEmptyValue(value) || value === 'all';
}

const selectedTitle = computed(
    () => normalizedItems.value.find((item) => item.value === props.modelValue)?.title ?? String(props.modelValue ?? '')
);

const showsPlaceholder = computed(() => isPlaceholderValue(props.modelValue) && !isFiltering.value);

const isFiltering = computed(() => {
    const needle = trimmedQuery.value;
    if (!needle) return false;
    return needle.toLowerCase() !== selectedTitle.value.trim().toLowerCase();
});

const visibleItems = computed(() => {
    const items = normalizedItems.value;
    if (!isFiltering.value) return items;
    return items.filter((item) => matchesSearchTokens(searchTitle(item.title), trimmedQuery.value));
});

const hasFilteredChoices = computed(() => visibleItems.value.some((item) => !isEmptyValue(item.value)));

const completion = computed(() => findSelectCompletion(normalizedItems.value, query.value));

const hasExactMatch = computed(() => !!findExactSelectItem(normalizedItems.value, trimmedQuery.value));

const createMode = computed(() =>
    selectCreateMode({
        enabled: !!props.createLabel && !props.disabled,
        query: trimmedQuery.value,
        selectedTitle: selectedTitle.value,
        hasExactMatch: hasExactMatch.value
    })
);
const showCreateNamed = computed(() => createMode.value === 'named');
const createButtonLabel = computed(() => {
    if (showCreateNamed.value && props.createNamedLabel) {
        return props.createNamedLabel.replaceAll('{name}', trimmedQuery.value);
    }
    return props.createLabel;
});

const messages = computed(() => {
    if (Array.isArray(props.errorMessages)) return props.errorMessages.filter(Boolean);
    return props.errorMessages ? [props.errorMessages] : [];
});

const hasError = computed(() => props.error || messages.value.length > 0);
const showDetails = computed(() => {
    if (messages.value.length > 0) return true;
    if (props.hideDetails === true) return false;
    return props.persistentHint && !!props.hint;
});

const showsFloatLabel = computed(() => !!props.label && (props.floatLabel || !isPlaceholderValue(props.modelValue)));

const placeholder = computed(() => {
    if (typeof attrs.placeholder === 'string' && attrs.placeholder) return attrs.placeholder;
    if (showsFloatLabel.value) return props.searchPlaceholder || undefined;
    return props.searchPlaceholder || props.label || undefined;
});

function syncQueryFromValue() {
    query.value = selectedTitle.value;
}

/** Valeur choisie pendant que le menu est ouvert : la prop peut ne pas encore la refléter à la fermeture. */
let applied: { value: T } | null = null;

function applyValue(value: T) {
    applied = { value };
    emit('update:modelValue', value);
    query.value = normalizedItems.value.find((item) => item.value === value)?.title ?? '';
}

function select(value: T) {
    applyValue(value);
    open.value = false;
}

function acceptCompletion() {
    const next = completion.value;
    if (!next) return false;
    applyValue(next.value as T);
    open.value = false;
    return true;
}

function commitQuery() {
    const needle = trimmedQuery.value;
    const current = applied ? applied.value : props.modelValue;
    applied = null;
    // Le champ affiche déjà le libellé de la valeur courante : rien à retrouver par le texte. Sinon,
    // deux éléments de même libellé (deux comptes « Compte courant ») ramèneraient toujours au premier.
    const currentTitle = normalizedItems.value.find((item) => item.value === current)?.title;
    if (needle && currentTitle !== undefined && isSameSelectTitle(needle, currentTitle)) return;
    if (!needle) {
        const empty = normalizedItems.value.find((item) => isEmptyValue(item.value));
        if (empty) {
            applyValue(empty.value);
            return;
        }
        syncQueryFromValue();
        return;
    }
    const exact = findExactSelectItem(normalizedItems.value, needle);
    if (exact) {
        applyValue(exact.value as T);
        return;
    }
    if (completion.value) {
        applyValue(completion.value.value as T);
        return;
    }
    const only = visibleItems.value.filter((item) => !isEmptyValue(item.value));
    if (isFiltering.value && only.length === 1) {
        applyValue(only[0].value);
        return;
    }
    syncQueryFromValue();
}

function onCreate() {
    const name = createMode.value === 'named' ? trimmedQuery.value : '';
    open.value = false;
    emit('create', name);
}

function onQueryInput(value: string) {
    query.value = value.slice(0, props.searchMax);
    openMenu();
}

/** Amène l'option active dans la vue : seule la liste défile, pas la modale ni la page autour. */
function scrollToHighlight() {
    void nextTick(() => {
        const option = document.getElementById(optionId(highlightedIndex.value));
        const scroller = option?.closest<HTMLElement>('.app-select-menu__scroll');
        if (!option || !scroller) return;
        const view = scroller.getBoundingClientRect();
        const box = option.getBoundingClientRect();
        // Le menu s'agrandit en s'ouvrant : écart mesuré ramené à la taille réelle.
        const scale = view.height / scroller.offsetHeight || 1;
        if (box.top < view.top) scroller.scrollTop -= (view.top - box.top) / scale;
        else if (box.bottom > view.bottom) scroller.scrollTop += (box.bottom - view.bottom) / scale;
    });
}

/** À l'ouverture, l'option active part de la valeur choisie (elle a pu changer depuis le dernier filtrage). */
function openMenu() {
    if (open.value) return;
    if (!props.label) listLabel.value = outerLabel(inputRef.value);
    syncHighlight();
    open.value = true;
    scrollToHighlight();
}

function moveHighlight(delta: number) {
    const count = visibleItems.value.length;
    if (!count) return;
    openMenu();
    highlightedIndex.value = (highlightedIndex.value + delta + count) % count;
    scrollToHighlight();
}

const activeDescendant = computed(() =>
    open.value && visibleItems.value[highlightedIndex.value] ? optionId(highlightedIndex.value) : undefined
);

/** L'activateur du menu est un simple conteneur : les attributs ARIA du menu vont sur le champ (combobox). */
function controlProps(activatorProps: Record<string, unknown>) {
    return Object.fromEntries(Object.entries(activatorProps).filter(([key]) => !key.startsWith('aria-')));
}

function onKeydown(event: KeyboardEvent) {
    if (props.disabled) return;
    if (event.key === 'ArrowDown') {
        event.preventDefault();
        moveHighlight(1);
        return;
    }
    if (event.key === 'ArrowUp') {
        event.preventDefault();
        moveHighlight(-1);
        return;
    }
    if (event.key === 'ArrowRight' && completion.value) {
        const input = inputRef.value;
        if (input && input.selectionStart === input.value.length) {
            event.preventDefault();
            query.value = searchTitle(completion.value.title);
        }
        return;
    }
    // Le champ garde le focus : Tab le quitte, la liste ne reste pas ouverte derrière.
    if (event.key === 'Tab') {
        if (!acceptCompletion()) open.value = false;
        return;
    }
    if (event.key === 'Enter') {
        event.preventDefault();
        if (completion.value) {
            acceptCompletion();
            return;
        }
        const item = visibleItems.value[highlightedIndex.value];
        if (item) select(item.value);
        return;
    }
    if (event.key === 'Escape') {
        event.preventDefault();
        syncQueryFromValue();
        open.value = false;
    }
}

let pointerDownOnControl = false;
let openOnPointerDown = false;

function focusInput() {
    void nextTick(() => {
        inputRef.value?.focus();
        inputRef.value?.select();
    });
}

function onFocus() {
    if (props.disabled || pointerDownOnControl) return;
    openMenu();
    void nextTick(() => inputRef.value?.select());
}

function onControlPointerDown() {
    if (props.disabled) return;
    pointerDownOnControl = true;
    openOnPointerDown = open.value;
}

function onControlClick() {
    if (props.disabled) return;
    pointerDownOnControl = false;
    if (openOnPointerDown) {
        open.value = false;
        return;
    }
    openMenu();
    focusInput();
}

function onControlPointerUp() {
    pointerDownOnControl = false;
}

watch(
    () => props.modelValue,
    () => {
        if (open.value) return;
        syncQueryFromValue();
    }
);

watch(
    selectedTitle,
    (title) => {
        if (open.value) return;
        query.value = title;
    },
    { immediate: true }
);

/** Option active = suggestion en cours, sinon valeur choisie, sinon la première. */
function syncHighlight(items = visibleItems.value) {
    if (!items.length) {
        highlightedIndex.value = 0;
        return;
    }
    const selected = items.findIndex((item) => item.value === props.modelValue);
    const completed = completion.value ? items.findIndex((item) => item.value === completion.value?.value) : -1;
    highlightedIndex.value = completed >= 0 ? completed : selected >= 0 ? selected : 0;
}

watch(visibleItems, (items) => syncHighlight(items));

watch(open, (value) => {
    if (value) return;
    commitQuery();
});
</script>

<template>
    <div
        class="app-select"
        :class="[
            attrs.class,
            {
                'app-select--disabled': disabled,
                'app-select--error': hasError,
                'app-select--float': showsFloatLabel,
                'app-select--labelled': floatLabel,
                'app-select--open': open,
                'app-select--active': !isPlaceholderValue(modelValue)
            }
        ]"
        :style="attrs.style as StyleValue"
    >
        <label v-if="showsFloatLabel" class="app-select__legend" :for="inputId">{{ label }}</label>
        <AppMenu
            v-model="open"
            :close-on-content-click="false"
            :open-on-click="false"
            :open-on-focus="false"
            :return-focus="false"
            location="bottom"
            content-class="app-select-menu"
            :offset="6"
            :disabled="disabled"
        >
            <template #activator="{ props: activatorProps }">
                <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -- le clavier passe par le champ combobox -->
                <div
                    class="app-select__control"
                    :class="{ 'app-select__control--open': open, 'app-select__control--placeholder': showsPlaceholder }"
                    v-bind="controlProps(activatorProps)"
                    tabindex="-1"
                    @pointerdown="onControlPointerDown"
                    @click="onControlClick"
                    @pointerup="onControlPointerUp"
                    @pointercancel="onControlPointerUp"
                >
                    <div class="app-select__field">
                        <span v-if="completion && query" class="app-select__ghost" aria-hidden="true">
                            <span class="app-select__ghost-typed">{{ query }}</span>
                            <span class="app-select__ghost-rest">{{ completion.ghost }}</span>
                        </span>
                        <input
                            v-bind="inputAttrs()"
                            :id="inputId"
                            ref="inputRef"
                            class="app-select__input"
                            :class="{ 'app-select__input--placeholder': showsPlaceholder }"
                            type="text"
                            :value="query"
                            :disabled="disabled"
                            :placeholder="placeholder"
                            :aria-label="label"
                            :aria-required="required || undefined"
                            :aria-invalid="hasError || undefined"
                            :aria-describedby="showDetails ? detailsId : undefined"
                            role="combobox"
                            aria-haspopup="listbox"
                            :aria-expanded="open"
                            :aria-controls="open ? listboxId : undefined"
                            :aria-activedescendant="activeDescendant"
                            aria-autocomplete="both"
                            autocomplete="off"
                            :maxlength="searchMax"
                            @input="onQueryInput(($event.target as HTMLInputElement).value)"
                            @focus="onFocus"
                            @keydown="onKeydown"
                        />
                    </div>
                    <ChevronDownIcon class="app-select__chevron" :size="19" stroke-width="1.6" aria-hidden="true" />
                </div>
            </template>

            <AppSheet class="app-select-menu__surface" :class="{ 'app-select__menu': searchable }">
                <PerfectScrollbar class="app-select-menu__scroll" :options="PERFECT_SCROLLBAR_OPTIONS">
                    <div :id="listboxId" class="app-select-menu__options" role="listbox" :aria-label="label || listLabel">
                        <button
                            v-for="(item, index) in visibleItems"
                            :id="optionId(index)"
                            :key="`${typeof item.value}:${String(item.value)}`"
                            type="button"
                            tabindex="-1"
                            class="app-select-menu__option"
                            :class="{
                                'is-selected': item.value === modelValue && !isPlaceholderValue(item.value),
                                'is-placeholder': isPlaceholderValue(item.value),
                                'is-active': index === highlightedIndex,
                                'is-indent': item.indent > 0
                            }"
                            role="option"
                            :aria-selected="item.value === modelValue"
                            @mousedown.prevent
                            @click="select(item.value)"
                        >
                            <span>{{ item.title }}</span>
                            <span v-if="item.value === modelValue" class="app-select-menu__check" aria-hidden="true">
                                <CheckIcon :size="13" stroke-width="2.2" />
                            </span>
                        </button>
                        <div v-if="isFiltering && trimmedQuery && !hasFilteredChoices && !showCreateNamed" class="app-select__empty">
                            {{ noResultsLabel }}
                        </div>
                    </div>
                </PerfectScrollbar>
                <div v-if="createMode" class="app-select-menu__footer">
                    <button
                        type="button"
                        class="app-select-menu__option app-select-menu__create app-select__create"
                        @mousedown.prevent
                        @click="onCreate"
                    >
                        <PlusIcon :size="14" stroke-width="2" />
                        <span class="text-truncate">{{ createButtonLabel }}</span>
                    </button>
                </div>
            </AppSheet>
        </AppMenu>

        <!-- Zone vivante permanente : l'erreur qui apparaît est annoncée et reliée au champ (WCAG 3.3.1, 4.1.3). -->
        <div :id="detailsId" aria-live="polite">
            <div v-if="showDetails" class="app-select__details" :class="{ 'app-select__details--error': hasError }">
                {{ messages[0] || hint }}
            </div>
        </div>
    </div>
</template>

<style scoped>
.app-select {
    position: relative;
    width: 100%;
    min-width: 0;
}

.app-select__legend {
    position: absolute;
    z-index: 2;
    top: 0;
    left: 12px;
    transform: translateY(-50%);
    max-width: calc(100% - 28px);
    padding: 0 4px;
    overflow: hidden;
    background: var(--raise);
    color: var(--ink);
    font-family: var(--font-ui);
    font-size: 13px;
    font-weight: 400;
    line-height: 1.35;
    letter-spacing: 0;
    white-space: nowrap;
    text-overflow: ellipsis;
    pointer-events: none;
}

.app-select--error .app-select__legend {
    color: rgb(var(--app-theme-error));
}

.app-select__control {
    appearance: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 42px;
    padding: 0 12px 0 14px;
    border: 1px solid var(--field-line);
    border-radius: 0;
    background: var(--raise);
    color: var(--ink);
    font: inherit;
    font-size: 14px;
    font-weight: 400;
    line-height: 1.5;
    text-align: left;
    cursor: text;
    transition:
        border-color 0.2s ease,
        box-shadow 0.2s ease,
        background 0.2s ease;
}

.app-select__control:hover:not(:has(.app-select__input:disabled)) {
    background: var(--raise);
    border-color: var(--gray);
}

.app-select__control:focus-within,
.app-select__control--open {
    outline: none;
    border-color: var(--ink);
    box-shadow: inset 0 0 0 1px var(--ink);
}

.app-select--error .app-select__control {
    border-color: rgb(var(--app-theme-error));
}

.app-select--disabled .app-select__control {
    background: var(--soft);
    color: var(--gray);
    cursor: default;
    opacity: 1;
}

.app-select__field {
    position: relative;
    flex: 1;
    min-width: 0;
    height: 24px;
}

.app-select__control--placeholder {
    color: var(--ink-muted);
    font-weight: 400;
}

.app-select__ghost,
.app-select__input {
    font: inherit;
    font-size: 14px;
    font-weight: 400;
    line-height: 24px;
}

.app-select__control--placeholder .app-select__ghost,
.app-select__control--placeholder .app-select__input {
    font-weight: 400;
}

.app-select__ghost {
    position: absolute;
    inset: 0;
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    pointer-events: none;
}

.app-select__ghost-typed {
    color: transparent;
}

.app-select__ghost-rest {
    color: var(--ink-muted);
    opacity: 0.62;
}

.app-select__input {
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--ink);
    text-overflow: ellipsis;
}

.app-select__input--placeholder {
    color: var(--ink-muted);
    font-weight: 400;
}

.app-select__input:disabled {
    color: var(--ink-muted);
    cursor: default;
}

.app-select__chevron {
    flex: none;
    color: var(--ink-mute);
    transition: transform 0.25s var(--ease);
    pointer-events: none;
}

.app-select__control--open .app-select__chevron {
    transform: rotate(180deg);
}

.app-select__details {
    min-height: 20px;
    padding: 4px 16px 0;
    color: var(--ink-muted);
    font-size: 12px;
    line-height: 16px;
}

.app-select__details--error {
    color: rgb(var(--app-theme-error));
}

.app-select__create {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--blue-ink);
    font-weight: 700;
}

.app-select__menu {
    min-width: 0;
    max-width: 100%;
}

.app-select__empty {
    padding: 10px 14px;
    font-size: 0.8rem;
    color: var(--ink-muted);
}
</style>
