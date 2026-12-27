<script setup lang="ts">
/**
 * Sélecteur de contrepartie : recherche serveur (`GET /api/tiers?search=`) + création rapide (POST).
 * `modelValue` = `publicId` du tier, `''` = aucune.
 */
defineOptions({ name: 'TierPicker', inheritAttrs: false });

import { computed, onUnmounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { CheckIcon, ChevronDownIcon, PlusIcon, SearchIcon } from 'vue-tabler-icons';
import { PERFECT_SCROLLBAR_OPTIONS } from '@/utils/helpers/scrollbar-helpers';
import { inScope } from '@/features/family/scope';
import { useFamilyStore } from '@/features/family/stores/family-store';
import { sortTiers } from '@/features/tiers/format';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import { TIER_NAME_MAX, TIER_SEARCH_MAX, type Tier } from '@/features/tiers/types';
import TierFormModal from '@/features/tiers/components/modals/TierFormModal.vue';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import { onPickerKeydown, usePickerScrollbar } from '@/components/shared/select/pickerMenu';

const SEARCH_DEBOUNCE_MS = 250;

const props = withDefaults(
    defineProps<{
        modelValue: string;
        label?: string;
        disabled?: boolean;
        error?: boolean;
        errorMessages?: string | string[] | null;
        hint?: string;
        persistentHint?: boolean;
        hideDetails?: boolean | 'auto';
        noneLabel?: string;
        fallbackLabel?: string;
        searchPlaceholder?: string;
        /** Affiche le `label` sur la bordure, comme `AppSelect` : pour un champ sans intitulé au-dessus de lui. */
        floatLabel?: boolean;
        /**
         * Annuaire proposé : `true` = tiers du foyer (compte, contrat… communs), `false` = tiers personnels, absent = les
         * deux. L'API refuse de mélanger les deux dans une même écriture.
         */
        family?: boolean;
    }>(),
    {
        label: undefined,
        disabled: false,
        error: false,
        errorMessages: undefined,
        hint: undefined,
        persistentHint: false,
        hideDetails: false,
        noneLabel: undefined,
        fallbackLabel: undefined,
        searchPlaceholder: undefined,
        floatLabel: false,
        family: undefined
    }
);

const emit = defineEmits<{
    'update:modelValue': [value: string];
}>();

const { t } = useI18n();
const store = useTiersStore();
const familyStore = useFamilyStore();

const detailsId = useId();
const open = ref(false);
const query = ref('');
const searching = ref(false);
const { scrollbar, onOpened } = usePickerScrollbar(open, searching);
const found = ref<Tier[]>([]);
const inDirectory = (tier: Tier) => props.family === undefined || inScope(tier, props.family);
const results = computed(() => sortTiers(found.value.filter(inDirectory)));
const createOpen = ref(false);
const createName = ref('');
let searchTimer: ReturnType<typeof setTimeout> | null = null;
let searchSeq = 0;

const selectedTier = computed(() => (props.modelValue ? store.findByPublicId(props.modelValue) : null));
const selectedTitle = computed(() => {
    if (!props.modelValue) return props.noneLabel ?? t('transactionsPage.form.noTier');
    return selectedTier.value?.name ?? props.fallbackLabel ?? props.modelValue;
});
/** Libellé puis valeur : le nom accessible doit contenir le texte affiché (WCAG 2.5.3). */
const accessibleName = computed(() => (props.label ? `${props.label}, ${selectedTitle.value}` : undefined));

const trimmedQuery = computed(() => query.value.trim());
const canCreateNamed = computed(() => {
    const needle = trimmedQuery.value.toLowerCase();
    if (!needle || needle.length > TIER_NAME_MAX) return false;
    return !results.value.some((tier) => tier.name.trim().toLowerCase() === needle);
});
/** Un simple membre choisit parmi les tiers du foyer ; seuls ses responsables en ajoutent. */
const showCreate = computed(() => !props.disabled && (!props.family || familyStore.permissions?.canManageResources === true));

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

async function runSearch(term: string) {
    const requestId = ++searchSeq;
    searching.value = true;
    try {
        const tiers = await store.searchForPicker(term);
        if (requestId !== searchSeq) return;
        found.value = tiers;
    } catch {
        if (requestId === searchSeq) found.value = [];
    } finally {
        if (requestId === searchSeq) searching.value = false;
    }
}

function scheduleSearch(term: string) {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        searchTimer = null;
        void runSearch(term);
    }, SEARCH_DEBOUNCE_MS);
}

function onQueryInput(value: string) {
    query.value = value.slice(0, TIER_SEARCH_MAX);
    scheduleSearch(query.value);
}

function select(publicId: string) {
    emit('update:modelValue', publicId);
    open.value = false;
}

function openCreate() {
    createName.value = canCreateNamed.value ? trimmedQuery.value : '';
    open.value = false;
    createOpen.value = true;
}

function onCreated(tier: Tier) {
    if (inDirectory(tier)) emit('update:modelValue', tier.publicId);
}

watch(
    () => props.family,
    (family) => {
        if (family) void familyStore.ensureFamily();
    },
    { immediate: true }
);

watch(open, (value) => {
    if (!value) return;
    query.value = '';
    void runSearch('');
});

watch(
    () => props.modelValue,
    (value) => {
        if (!value || store.findByPublicId(value)) return;
        // Editor/viewer : ne pas GET `/api/tiers/{id}` (404). Le nom vient de `fallbackLabel`.
        if (props.fallbackLabel) return;
        void store.fetchTier(value).catch(() => undefined);
    },
    { immediate: true }
);

onUnmounted(() => {
    if (searchTimer) clearTimeout(searchTimer);
});
</script>

<template>
    <div class="tier-picker" :class="{ 'tier-picker--disabled': disabled, 'tier-picker--error': hasError }">
        <!-- Le nom accessible du bouton porte déjà cet intitulé. -->
        <span v-if="floatLabel && label" class="tier-picker__legend" aria-hidden="true">{{ label }}</span>
        <AppMenu
            v-model="open"
            :close-on-content-click="false"
            location="bottom"
            content-class="app-select-menu"
            :offset="6"
            :disabled="disabled"
            @after-enter="onOpened"
        >
            <template #activator="{ props: activatorProps }">
                <button
                    v-bind="{ ...$attrs, ...activatorProps }"
                    type="button"
                    class="tier-picker__control"
                    :class="{ 'tier-picker__control--open': open }"
                    :disabled="disabled"
                    :aria-label="accessibleName"
                    :aria-invalid="hasError || undefined"
                    :aria-describedby="showDetails ? detailsId : undefined"
                >
                    <span class="tier-picker__value" :class="{ 'tier-picker__value--empty': !modelValue }">{{ selectedTitle }}</span>
                    <ChevronDownIcon class="tier-picker__chevron" :size="19" stroke-width="1.6" />
                </button>
            </template>

            <AppSheet class="app-select-menu__surface tier-picker__menu" @keydown="onPickerKeydown">
                <label class="tier-picker__search">
                    <SearchIcon :size="16" stroke-width="1.8" class="tier-picker__search-icon" />
                    <input
                        class="tier-picker__search-input"
                        type="search"
                        :value="query"
                        :maxlength="TIER_SEARCH_MAX"
                        :placeholder="searchPlaceholder || t('transactionsPage.form.tierSearchPlaceholder')"
                        :aria-label="searchPlaceholder || t('transactionsPage.form.tierSearchPlaceholder')"
                        autocomplete="off"
                        @input="onQueryInput(($event.target as HTMLInputElement).value)"
                    />
                </label>
                <PerfectScrollbar ref="scrollbar" class="app-select-menu__scroll" :options="PERFECT_SCROLLBAR_OPTIONS">
                    <div class="app-select-menu__options" role="listbox" :aria-label="label">
                        <button
                            type="button"
                            class="app-select-menu__option"
                            :class="{ 'is-selected': !modelValue }"
                            role="option"
                            :aria-selected="!modelValue"
                            @click="select('')"
                        >
                            <span>{{ noneLabel || t('transactionsPage.form.noTier') }}</span>
                            <span v-if="!modelValue" class="app-select-menu__check">
                                <CheckIcon :size="13" stroke-width="2.2" />
                            </span>
                        </button>
                        <button
                            v-for="tier in results"
                            :key="tier.publicId"
                            type="button"
                            class="app-select-menu__option"
                            :class="{ 'is-selected': tier.publicId === modelValue }"
                            role="option"
                            :aria-selected="tier.publicId === modelValue"
                            @click="select(tier.publicId)"
                        >
                            <span class="tier-picker__option">
                                <span class="text-truncate">{{ tier.name }}</span>
                                <span class="tier-picker__option-nature">{{ t(`tiersPage.natures.${tier.nature}`) }}</span>
                            </span>
                            <span v-if="tier.publicId === modelValue" class="app-select-menu__check">
                                <CheckIcon :size="13" stroke-width="2.2" />
                            </span>
                        </button>
                        <div v-if="!searching && trimmedQuery && !results.length" class="tier-picker__empty">
                            {{ t('transactionsPage.form.tierNoResults') }}
                        </div>
                    </div>
                </PerfectScrollbar>
                <div v-if="showCreate" class="app-select-menu__footer">
                    <button v-if="canCreateNamed" type="button" class="app-select-menu__option app-select-menu__create" @click="openCreate">
                        <PlusIcon :size="14" stroke-width="2" />
                        <span class="text-truncate">{{ t('transactionsPage.form.tierCreate', { name: trimmedQuery }) }}</span>
                    </button>
                    <button v-else type="button" class="app-select-menu__option app-select-menu__create" @click="openCreate">
                        <PlusIcon :size="14" stroke-width="2" />
                        <span class="text-truncate">{{ t('transactionsPage.form.tierCreateNew') }}</span>
                    </button>
                </div>
            </AppSheet>
        </AppMenu>

        <div v-if="showDetails" :id="detailsId" class="tier-picker__details" :class="{ 'tier-picker__details--error': hasError }">
            {{ messages[0] || hint }}
        </div>

        <TierFormModal v-model="createOpen" :default-name="createName" :default-family="family === true" @saved="onCreated" />
    </div>
</template>

<style scoped>
.tier-picker {
    position: relative;
    width: 100%;
    min-width: 0;
}

.tier-picker__legend {
    position: absolute;
    z-index: 2;
    top: 0;
    left: 12px;
    max-width: calc(100% - 28px);
    padding: 0 4px;
    overflow: hidden;
    background: var(--raise);
    color: var(--ink);
    font-size: 13px;
    line-height: 1.35;
    text-overflow: ellipsis;
    white-space: nowrap;
    pointer-events: none;
    transform: translateY(-50%);
}

/* champ carré 42 px : bordure fine, focus noir sans halo */
.tier-picker__control {
    appearance: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 42px;
    padding: 0 12px 0 14px;
    border: 1px solid var(--line);
    border-radius: 0;
    background: var(--raise);
    color: var(--ink);
    font: inherit;
    font-size: 14px;
    font-weight: 400;
    line-height: 1.4;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.15s var(--ease);
}

.tier-picker__control:hover:not(:disabled) {
    border-color: var(--gray);
}

.tier-picker__control:focus-visible,
.tier-picker__control--open {
    outline: none;
    border-color: var(--ink);
    box-shadow: none;
}

.tier-picker--error .tier-picker__control {
    border-color: var(--danger);
}

.tier-picker--disabled .tier-picker__control {
    background: var(--soft);
    color: var(--gray);
    cursor: default;
}

.tier-picker__value {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.tier-picker__value--empty {
    color: var(--gray);
}

.tier-picker__chevron {
    flex: none;
    color: var(--gray);
    transition: transform 0.2s var(--ease);
}

.tier-picker__control--open .tier-picker__chevron {
    transform: rotate(180deg);
}

.tier-picker__menu {
    min-width: 0;
    max-width: 100%;
}

/* recherche de liste : simple ligne 1 px noire en bas */
.tier-picker__search {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 6px 10px 4px;
    padding: 0 2px;
    height: 40px;
    border: 0;
    border-bottom: 1px solid var(--ink);
    border-radius: 0;
    background: transparent;
}

.tier-picker__search:focus-within {
    border-bottom-color: var(--blue-btn);
}

.tier-picker__search-icon {
    flex: none;
    color: var(--gray);
}

.tier-picker__search-input {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: 0;
    outline: none;
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: 14px;
}

.tier-picker__search-input::-webkit-search-cancel-button {
    display: none;
}

.tier-picker__search-input::placeholder {
    color: var(--gray);
}

.tier-picker__option {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}

.tier-picker__option-nature {
    flex: none;
    font-size: 13px;
    font-weight: 400;
    color: var(--gray);
}

.tier-picker__empty {
    padding: 10px 14px;
    font-size: 13px;
    color: var(--gray);
}

.tier-picker__details {
    margin: 6px 0 0;
    font-size: 13px;
    line-height: 1.4;
    color: var(--gray);
}

.tier-picker__details--error {
    color: var(--danger);
}
</style>
