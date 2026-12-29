<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeftIcon, PencilIcon, PlusIcon, SearchIcon, SendIcon, WalletIcon, XIcon } from 'vue-tabler-icons';
import { useCreateFromQuery } from '@/components/shared/board/useCreateFromQuery';
import AppDropdownFilter from '@/components/shared/dropdown-filter/AppDropdownFilter.vue';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import AppTitleTile from '@/components/shared/page-shell/AppTitleTile.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { BUDGETS_PATHS, BudgetsDirectory, isBudgetPeriode, BUDGET_NAME_MAX, BUDGET_PERIODES, useBudgetsStore } from '@/features/budgets';
import { budgetDaysRemaining, endOfMonthYmd, formatBudgetMonth } from '@/features/budgets/format';
import { categorySelectItems } from '@/features/categories/payload';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import type { BudgetPeriode } from '@/features/budgets/types';
import BudgetDetail, { type BudgetDetailTab } from '@/features/budgets/components/BudgetDetail.vue';
import { budgetPublicIdFromPath } from '@/features/budgets/paths';
import ExchangeSendModal from '@/features/exchanges/components/ExchangeSendModal.vue';
import { useFamilyManagement } from '@/features/family/sharing';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';

const SEARCH_DEBOUNCE_MS = 300;

/** Modèle de budget (roadmap Échanges, phase 5) : budgets cochés d’avance à l’ouverture. */
const sendOpen = ref(false);
const sendBudgets = ref<string[]>([]);

function openSend(preselected: string[]) {
    sendBudgets.value = preselected;
    sendOpen.value = true;
}

const { t, locale } = useI18n();
const { canManage } = useFamilyManagement();
const route = useRoute();
const router = useRouter();
const store = useBudgetsStore();
const categoriesStore = useCategoriesStore();
const directoryRef = ref<{ openCreate: () => void } | null>(null);
const listTitle = computed(() => t('budgetsPage.title'));
/* ── fiche : `:publicId` dans le chemin, onglets `?tab=` ── */
const DETAIL_TABS: BudgetDetailTab[] = ['informations', 'transactions'];
const detailRef = ref<{ openEdit: () => void } | null>(null);
const notFound = ref(false);

const detailId = computed(() => budgetPublicIdFromPath(route.path));
const detailItem = computed(() => (detailId.value ? store.findByPublicId(detailId.value) : null));
const detailTitle = computed(() => (notFound.value || !detailItem.value ? listTitle.value : detailItem.value.name));
const activeDetailTab = computed<BudgetDetailTab>(() => (route.query.tab === 'transactions' ? 'transactions' : 'informations'));

function selectDetailTab(tab: BudgetDetailTab) {
    if (tab === activeDetailTab.value) return;
    const query = { ...route.query };
    if (tab === 'informations') delete query.tab;
    else query.tab = tab;
    void router.replace({ path: route.path, query });
}

/** Retour à la liste en gardant ses filtres. */
function backToList() {
    const next: Record<string, string> = {};
    for (const key of ['q', 'status', 'periode', 'category'] as const) {
        const value = route.query[key];
        if (typeof value === 'string' && value) next[key] = value;
    }
    void router.push({ path: BUDGETS_PATHS.list, query: next });
}

watch(detailId, () => {
    notFound.value = false;
});

function queryString(name: string): string {
    const raw = route.query[name];
    return typeof raw === 'string' ? raw : '';
}

const searchInput = ref(queryString('q').slice(0, BUDGET_NAME_MAX));
const searchOpen = ref(false);
const searchFieldRef = ref<HTMLInputElement | null>(null);
let searchTimer: ReturnType<typeof setTimeout> | null = null;

const filterStatus = computed({
    get: () => {
        const raw = queryString('status');
        return raw === 'active' || raw === 'paused' ? raw : '';
    },
    set: (value: string) => patchQuery({ status: value || undefined })
});

const filterPeriode = computed({
    get: (): BudgetPeriode | '' => {
        const raw = queryString('periode');
        return isBudgetPeriode(raw) ? raw : '';
    },
    set: (value: string) => patchQuery({ periode: value || undefined })
});

const filterCategory = computed({
    get: () => queryString('category'),
    set: (value: string) => patchQuery({ category: value || undefined })
});

const periodeItems = computed(() => [
    { title: t('budgetsPage.filters.allPeriodes'), value: '' },
    ...BUDGET_PERIODES.map((value) => ({ title: t(`budgetsPage.periodes.${value}`), value }))
]);

const categoryItems = computed(() => {
    const allowed = new Set(['depense', 'mixte']);
    const roots = categoriesStore.items.filter((item) => allowed.has(item.type));
    const filtered = roots.map((root) => ({
        ...root,
        children: (root.children ?? []).filter((child) => allowed.has(child.type))
    }));
    return categorySelectItems(filtered, { noneTitle: t('budgetsPage.filters.allCategories') });
});

const visibleCount = computed(() => {
    const needle = queryString('q').trim();
    if (!needle) return store.totalCount;
    return store.items.filter((budget) => budget.name.toLowerCase().includes(needle.toLowerCase())).length;
});

const filterCount = computed(() => (filterPeriode.value ? 1 : 0) + (filterCategory.value ? 1 : 0));

/** « Budget d’octobre · 8 jours restants » : mois civil en cours. */
const pageSubtitle = computed(() => {
    const daysLeft = budgetDaysRemaining(endOfMonthYmd());
    return [
        t('budgetsPage.hero.monthBudget', { month: formatBudgetMonth(locale.value) }),
        t('budgetsPage.hero.daysLeft', { count: daysLeft }, daysLeft)
    ].join(' · ');
});

function patchQuery(patch: Record<string, string | undefined>) {
    const next: Record<string, string> = {};
    const q = 'q' in patch ? patch.q : queryString('q') || undefined;
    const status = 'status' in patch ? patch.status : queryString('status') || undefined;
    const periode = 'periode' in patch ? patch.periode : queryString('periode') || undefined;
    const category = 'category' in patch ? patch.category : queryString('category') || undefined;
    if (q) next.q = q.slice(0, BUDGET_NAME_MAX);
    if (status === 'active' || status === 'paused') next.status = status;
    if (periode && isBudgetPeriode(periode)) next.periode = periode;
    if (category) next.category = category;
    void router.replace({ path: route.path.startsWith(BUDGETS_PATHS.list) ? route.path : BUDGETS_PATHS.list, query: next });
}

function resetFilters() {
    filterPeriode.value = '';
    filterCategory.value = '';
}

function onSearchInput(value: string) {
    searchInput.value = value.slice(0, BUDGET_NAME_MAX);
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        searchTimer = null;
        patchQuery({ q: searchInput.value.trim() || undefined });
    }, SEARCH_DEBOUNCE_MS);
}

function clearSearch() {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = null;
    searchInput.value = '';
    patchQuery({ q: undefined });
}

function onCreate() {
    if (store.acting) return;
    directoryRef.value?.openCreate();
}

useCreateFromQuery(onCreate, () => !store.acting);

onUnmounted(() => {
    if (searchTimer) clearTimeout(searchTimer);
});

watch(
    () => queryString('q'),
    (value) => {
        if (searchTimer) return;
        const next = value.slice(0, BUDGET_NAME_MAX);
        if (next !== searchInput.value.trim() && next !== searchInput.value) {
            searchInput.value = next;
        }
    }
);

watch(searchOpen, (open) => {
    if (!open) return;
    void nextTick(() => searchFieldRef.value?.focus());
});

if (!categoriesStore.initialized) {
    void categoriesStore.loadList().catch(() => undefined);
}
</script>

<template>
    <!-- ── fiche ── -->
    <AppPageShell v-if="detailId" :key="`detail-${detailId}`" :title="detailTitle" :body-scroll="activeDetailTab !== 'transactions'">
        <template v-if="!notFound && detailItem" #title-icon>
            <AppTitleTile :icon="WalletIcon" tone="amber" />
        </template>

        <template #actions>
            <button type="button" class="su-btn" @click="backToList">
                <ArrowLeftIcon :size="16" stroke-width="1.6" />
                {{ t('common.back') }}
            </button>
            <button
                v-if="!notFound && detailItem"
                type="button"
                class="su-btn"
                data-test="budget-send"
                @click="openSend([detailItem.publicId])"
            >
                <SendIcon :size="16" stroke-width="1.6" />
                {{ t('budgetsPage.actions.send') }}
            </button>
            <button
                v-if="!notFound && detailItem && canManage(detailItem)"
                type="button"
                class="su-btn su-btn--ink"
                :disabled="store.acting"
                @click="detailRef?.openEdit()"
            >
                <PencilIcon :size="16" stroke-width="1.6" />
                {{ t('budgetsPage.actions.edit') }}
            </button>
        </template>

        <template #hero-extra>
            <nav v-if="!notFound" class="su-tabs su-tabs--links budgets-page__detail-tabs" :aria-label="t('budgetsPage.detail.tabs.label')">
                <button
                    v-for="tab in DETAIL_TABS"
                    :key="tab"
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': activeDetailTab === tab }"
                    :aria-current="activeDetailTab === tab ? 'page' : undefined"
                    @click="selectDetailTab(tab)"
                >
                    <span class="su-tab__label" :data-label="t(`budgetsPage.detail.tabs.${tab}`)">{{
                        t(`budgetsPage.detail.tabs.${tab}`)
                    }}</span>
                </button>
            </nav>
        </template>

        <div v-if="notFound" class="su-empty budgets-page__not-found">
            <p>{{ t('budgetsPage.errors.notFound') }}</p>
            <button type="button" class="su-link budgets-page__back" @click="backToList">{{ t('budgetsPage.detail.backToList') }}</button>
        </div>
        <BudgetDetail v-else ref="detailRef" :budget-public-id="detailId" :tab="activeDetailTab" @not-found="notFound = true" />
    </AppPageShell>

    <!-- ── liste ── -->
    <AppPageShell v-else :title="t('budgetsPage.title')" :subtitle="pageSubtitle">
        <template #tabs>
            <nav class="su-tabs su-tabs--links" :aria-label="t('budgetsPage.tabs.label')">
                <button type="button" class="su-tab" :class="{ 'is-active': !filterStatus }" @click="filterStatus = ''">
                    <span class="su-tab__label" :data-label="t('budgetsPage.tabs.all')">{{ t('budgetsPage.tabs.all') }}</span>
                </button>
                <button type="button" class="su-tab" :class="{ 'is-active': filterStatus === 'active' }" @click="filterStatus = 'active'">
                    <span class="su-tab__label" :data-label="t('budgetsPage.tabs.active')">{{ t('budgetsPage.tabs.active') }}</span>
                </button>
                <button type="button" class="su-tab" :class="{ 'is-active': filterStatus === 'paused' }" @click="filterStatus = 'paused'">
                    <span class="su-tab__label" :data-label="t('budgetsPage.tabs.paused')">{{ t('budgetsPage.tabs.paused') }}</span>
                </button>
            </nav>
        </template>

        <template #toolbar>
            <label class="su-search su-search--discover budgets-search--desktop">
                <SearchIcon class="su-search__icon" :size="18" stroke-width="1.8" />
                <input
                    class="su-search__input"
                    type="search"
                    :value="searchInput"
                    :maxlength="BUDGET_NAME_MAX"
                    :placeholder="t('budgetsPage.searchPlaceholder')"
                    :aria-label="t('budgetsPage.searchPlaceholder')"
                    autocomplete="off"
                    @input="onSearchInput(($event.target as HTMLInputElement).value)"
                />
                <button
                    v-if="searchInput"
                    type="button"
                    class="su-search__orb"
                    :aria-label="t('budgetsPage.actions.clearSearch')"
                    @click="clearSearch"
                >
                    <XIcon :size="16" stroke-width="1.8" />
                </button>
            </label>
            <span v-if="store.initialized && visibleCount" class="su-toolbar__count budgets-toolbar__count">
                {{ t('budgetsPage.count', { count: visibleCount }, visibleCount) }}
            </span>
            <AppMenu
                v-model="searchOpen"
                location="bottom start"
                :close-on-content-click="false"
                :offset="8"
                class="budgets-search--mobile"
            >
                <template #activator="{ props: menuProps }">
                    <button
                        type="button"
                        class="su-btn budgets-search-btn budgets-search--mobile"
                        :class="{ 'is-active': searchOpen || !!searchInput }"
                        v-bind="menuProps"
                        :aria-expanded="searchOpen"
                    >
                        <SearchIcon :size="16" stroke-width="1.6" />
                        {{ t('budgetsPage.actions.search') }}
                    </button>
                </template>
                <AppSheet elevation="0" class="su-search su-search-pop">
                    <SearchIcon class="su-search__icon" :size="18" stroke-width="1.8" />
                    <input
                        ref="searchFieldRef"
                        class="su-search__input"
                        type="search"
                        :value="searchInput"
                        :maxlength="BUDGET_NAME_MAX"
                        :placeholder="t('budgetsPage.searchPlaceholder')"
                        :aria-label="t('budgetsPage.searchPlaceholder')"
                        autocomplete="off"
                        @input="onSearchInput(($event.target as HTMLInputElement).value)"
                    />
                    <button
                        v-if="searchInput"
                        type="button"
                        class="su-search__orb"
                        :aria-label="t('budgetsPage.actions.clearSearch')"
                        @click="clearSearch"
                    >
                        <XIcon :size="16" stroke-width="1.8" />
                    </button>
                </AppSheet>
            </AppMenu>
            <div class="su-toolbar__actions">
                <AppDropdownFilter
                    :label="t('budgetsPage.actions.filter')"
                    :min-width="280"
                    :count="filterCount"
                    :reset-disabled="!filterPeriode && !filterCategory"
                    @reset="resetFilters"
                >
                    <div class="pa-3 d-flex flex-column ga-3 budgets-filter-fields">
                        <AppSelect v-model="filterPeriode" :items="periodeItems" :label="t('budgetsPage.filters.periode')" hide-details />
                        <AppSelect
                            v-model="filterCategory"
                            :items="categoryItems"
                            :label="t('budgetsPage.filters.category')"
                            searchable
                            hide-details
                        />
                    </div>
                </AppDropdownFilter>
                <button v-if="store.items.length" type="button" class="su-btn" data-test="budgets-send" @click="openSend([])">
                    <SendIcon :size="16" stroke-width="1.6" />
                    <span class="su-btn__wide-label">{{ t('budgetsPage.actions.send') }}</span>
                </button>
                <button type="button" class="su-btn su-btn--ink" :disabled="store.acting" @click="onCreate">
                    <PlusIcon :size="16" stroke-width="1.6" />
                    <span class="su-btn__wide-label">{{ t('budgetsPage.actions.create') }}</span>
                </button>
            </div>
        </template>

        <BudgetsDirectory ref="directoryRef" />
    </AppPageShell>
    <ExchangeSendModal v-model="sendOpen" :budgets="sendBudgets" />
</template>

<style scoped>
/* ── fiche : onglets sous le titre, comme la fiche d’un actif ── */
.budgets-page__detail-tabs {
    width: 100%;
    max-width: 100%;
    margin-top: 16px;
    margin-left: 0;
    justify-content: flex-start;
    flex-wrap: wrap;
}

.budgets-page__not-found {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
}

.budgets-page__back {
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;
}

/* bouton « Rechercher » (mobile) : actif = fond gris doux */
.budgets-search-btn.is-active {
    background: var(--soft);
}

@media (max-width: 767px) {
    .budgets-toolbar__count {
        display: none !important;
    }

    /* recherche toujours visible en pleine largeur, actions alignées à droite dessous */
    .budgets-search--desktop {
        flex: 1 1 100% !important;
        max-width: 100% !important;
    }

    .budgets-search--mobile {
        display: none !important;
    }
}

.budgets-search--mobile {
    display: none;
}
</style>

<!-- Menu filtre téléporté hors du scoped : styles mobiles dédiés. -->
<style>
@media (max-width: 767px) {
    .budgets-filter-fields .app-select__legend {
        font-size: 11px;
    }

    .budgets-filter-fields .app-select__control,
    .budgets-filter-fields .app-select__ghost,
    .budgets-filter-fields .app-select__input {
        font-size: 0.75rem;
    }
}
</style>
