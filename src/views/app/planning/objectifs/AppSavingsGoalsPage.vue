<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeftIcon, PencilIcon, PlusIcon, SearchIcon, TargetIcon, XIcon } from 'vue-tabler-icons';
import { useCreateFromQuery } from '@/components/shared/board/useCreateFromQuery';
import AppDropdownFilter from '@/components/shared/dropdown-filter/AppDropdownFilter.vue';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import AppTitleTile from '@/components/shared/page-shell/AppTitleTile.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import {
    SAVINGS_GOALS_PATHS,
    SavingsGoalsDirectory,
    SAVINGS_GOAL_NAME_MAX,
    isSavingsGoalStatus,
    canLinkSavingsGoalAccount,
    useSavingsGoalsStore
} from '@/features/savings-goals';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { useFamilyManagement } from '@/features/family/sharing';
import type { SavingsGoalStatus } from '@/features/savings-goals/types';
import SavingsGoalDetail, { type SavingsGoalDetailTab } from '@/features/savings-goals/components/SavingsGoalDetail.vue';
import { SAVINGS_GOALS_PATHS as GOALS_PATHS, savingsGoalPublicIdFromPath } from '@/features/savings-goals/paths';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';

const SEARCH_DEBOUNCE_MS = 300;

const { t } = useI18n();
const { canManage } = useFamilyManagement();
const route = useRoute();
const router = useRouter();
const store = useSavingsGoalsStore();
const accountsStore = useAccountsStore();
const directoryRef = ref<{ openCreate: () => void } | null>(null);
const listTitle = computed(() => t('savingsGoalsPage.title'));
/* ── fiche : `:publicId` dans le chemin, onglets `?tab=` ── */
const DETAIL_TABS: SavingsGoalDetailTab[] = ['informations', 'projection', 'transactions'];
const detailRef = ref<{ openEdit: () => void } | null>(null);
const notFound = ref(false);

const detailId = computed(() => savingsGoalPublicIdFromPath(route.path));
const detailItem = computed(() => (detailId.value ? store.findByPublicId(detailId.value) : null));
const detailTitle = computed(() => (notFound.value || !detailItem.value ? listTitle.value : detailItem.value.name));
const activeDetailTab = computed<SavingsGoalDetailTab>(() => DETAIL_TABS.find((tab) => tab === route.query.tab) ?? 'informations');

function selectDetailTab(tab: SavingsGoalDetailTab) {
    if (tab === activeDetailTab.value) return;
    const query = { ...route.query };
    if (tab === 'informations') delete query.tab;
    else query.tab = tab;
    void router.replace({ path: route.path, query });
}

/** Retour à la liste en gardant ses filtres. */
function backToList() {
    const next: Record<string, string> = {};
    for (const key of ['q', 'status', 'account'] as const) {
        const value = route.query[key];
        if (typeof value === 'string' && value) next[key] = value;
    }
    void router.push({ path: GOALS_PATHS.list, query: next });
}

watch(detailId, () => {
    notFound.value = false;
});

function queryString(name: string): string {
    const raw = route.query[name];
    return typeof raw === 'string' ? raw : '';
}

const searchInput = ref(queryString('q').slice(0, SAVINGS_GOAL_NAME_MAX));
const searchOpen = ref(false);
const searchFieldRef = ref<HTMLInputElement | null>(null);
let searchTimer: ReturnType<typeof setTimeout> | null = null;

const filterStatus = computed({
    get: (): SavingsGoalStatus | '' => {
        const raw = queryString('status');
        return isSavingsGoalStatus(raw) ? raw : '';
    },
    set: (value: string) => patchQuery({ status: value || undefined })
});

const filterAccount = computed({
    get: () => queryString('account'),
    set: (value: string) => patchQuery({ account: value || undefined })
});

const accountItems = computed(() => {
    const none = [{ title: t('savingsGoalsPage.filters.allAccounts'), value: '' }];
    const owned = accountsStore.accounts
        .filter((item) => canLinkSavingsGoalAccount(item) || item.publicId === filterAccount.value)
        .map((item) => ({ title: item.name, value: item.publicId }));
    return [...none, ...owned];
});

const visibleCount = computed(() => {
    const needle = queryString('q').trim();
    if (!needle) return store.totalCount;
    return store.items.filter((goal) => goal.name.toLowerCase().includes(needle.toLowerCase())).length;
});

const filterCount = computed(() => (filterAccount.value ? 1 : 0));

function patchQuery(patch: Record<string, string | undefined>) {
    const next: Record<string, string> = {};
    const q = 'q' in patch ? patch.q : queryString('q') || undefined;
    const status = 'status' in patch ? patch.status : queryString('status') || undefined;
    const account = 'account' in patch ? patch.account : queryString('account') || undefined;
    if (q) next.q = q.slice(0, SAVINGS_GOAL_NAME_MAX);
    if (status && isSavingsGoalStatus(status)) next.status = status;
    if (account) next.account = account;
    void router.replace({ path: route.path.startsWith(SAVINGS_GOALS_PATHS.list) ? route.path : SAVINGS_GOALS_PATHS.list, query: next });
}

function resetFilters() {
    filterAccount.value = '';
}

function onSearchInput(value: string) {
    searchInput.value = value.slice(0, SAVINGS_GOAL_NAME_MAX);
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
        const next = value.slice(0, SAVINGS_GOAL_NAME_MAX);
        if (next !== searchInput.value.trim() && next !== searchInput.value) {
            searchInput.value = next;
        }
    }
);

watch(searchOpen, (open) => {
    if (!open) return;
    void nextTick(() => searchFieldRef.value?.focus());
});

if (!accountsStore.initialized) {
    void accountsStore.loadAccounts().catch(() => undefined);
}
</script>

<template>
    <!-- ── fiche ── -->
    <AppPageShell v-if="detailId" :key="`detail-${detailId}`" :title="detailTitle" :body-scroll="activeDetailTab !== 'transactions'">
        <template v-if="!notFound && detailItem" #title-icon>
            <AppTitleTile :icon="TargetIcon" tone="blue" />
        </template>

        <template #actions>
            <button type="button" class="su-btn" @click="backToList">
                <ArrowLeftIcon :size="16" stroke-width="1.6" />
                {{ t('common.back') }}
            </button>
            <button
                v-if="!notFound && detailItem && canManage(detailItem)"
                type="button"
                class="su-btn su-btn--ink"
                :disabled="store.acting"
                @click="detailRef?.openEdit()"
            >
                <PencilIcon :size="16" stroke-width="1.6" />
                {{ t('savingsGoalsPage.actions.edit') }}
            </button>
        </template>

        <template #hero-extra>
            <nav
                v-if="!notFound"
                class="su-tabs su-tabs--links goals-page__detail-tabs"
                :aria-label="t('savingsGoalsPage.detail.tabs.label')"
            >
                <button
                    v-for="tab in DETAIL_TABS"
                    :key="tab"
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': activeDetailTab === tab }"
                    :aria-current="activeDetailTab === tab ? 'page' : undefined"
                    @click="selectDetailTab(tab)"
                >
                    <span class="su-tab__label" :data-label="t(`savingsGoalsPage.detail.tabs.${tab}`)">{{
                        t(`savingsGoalsPage.detail.tabs.${tab}`)
                    }}</span>
                </button>
            </nav>
        </template>

        <div v-if="notFound" class="su-empty goals-page__not-found">
            <p>{{ t('savingsGoalsPage.errors.notFound') }}</p>
            <button type="button" class="su-link goals-page__back" @click="backToList">
                {{ t('savingsGoalsPage.detail.backToList') }}
            </button>
        </div>
        <SavingsGoalDetail v-else ref="detailRef" :savings-goal-public-id="detailId" :tab="activeDetailTab" @not-found="notFound = true" />
    </AppPageShell>

    <!-- ── liste ── -->
    <AppPageShell v-else :title="t('savingsGoalsPage.title')">
        <template #tabs>
            <nav class="su-tabs su-tabs--links" :aria-label="t('savingsGoalsPage.tabs.label')">
                <button type="button" class="su-tab" :class="{ 'is-active': !filterStatus }" @click="filterStatus = ''">
                    <span class="su-tab__label" :data-label="t('savingsGoalsPage.tabs.all')">{{ t('savingsGoalsPage.tabs.all') }}</span>
                </button>
                <button type="button" class="su-tab" :class="{ 'is-active': filterStatus === 'active' }" @click="filterStatus = 'active'">
                    <span class="su-tab__label" :data-label="t('savingsGoalsPage.tabs.active')">{{
                        t('savingsGoalsPage.tabs.active')
                    }}</span>
                </button>
                <button type="button" class="su-tab" :class="{ 'is-active': filterStatus === 'atteint' }" @click="filterStatus = 'atteint'">
                    <span class="su-tab__label" :data-label="t('savingsGoalsPage.tabs.atteint')">{{
                        t('savingsGoalsPage.tabs.atteint')
                    }}</span>
                </button>
                <button
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': filterStatus === 'abandonne' }"
                    @click="filterStatus = 'abandonne'"
                >
                    <span class="su-tab__label" :data-label="t('savingsGoalsPage.tabs.abandonne')">{{
                        t('savingsGoalsPage.tabs.abandonne')
                    }}</span>
                </button>
            </nav>
        </template>

        <template #toolbar>
            <label class="su-search su-search--discover savings-goals-search--desktop">
                <SearchIcon class="su-search__icon" :size="18" stroke-width="1.8" />
                <input
                    class="su-search__input"
                    type="search"
                    :value="searchInput"
                    :maxlength="SAVINGS_GOAL_NAME_MAX"
                    :placeholder="t('savingsGoalsPage.searchPlaceholder')"
                    :aria-label="t('savingsGoalsPage.searchPlaceholder')"
                    autocomplete="off"
                    @input="onSearchInput(($event.target as HTMLInputElement).value)"
                />
                <button
                    v-if="searchInput"
                    type="button"
                    class="su-search__orb"
                    :aria-label="t('savingsGoalsPage.actions.clearSearch')"
                    @click="clearSearch"
                >
                    <XIcon :size="16" stroke-width="1.8" />
                </button>
            </label>
            <span v-if="store.initialized && visibleCount" class="su-toolbar__count savings-goals-toolbar__count">
                {{ t('savingsGoalsPage.count', { count: visibleCount }, visibleCount) }}
            </span>
            <AppMenu
                v-model="searchOpen"
                location="bottom start"
                :close-on-content-click="false"
                :offset="8"
                class="savings-goals-search--mobile"
            >
                <template #activator="{ props: menuProps }">
                    <button
                        type="button"
                        class="su-btn savings-goals-search-btn savings-goals-search--mobile"
                        :class="{ 'is-active': searchOpen || !!searchInput }"
                        v-bind="menuProps"
                        :aria-expanded="searchOpen"
                    >
                        <SearchIcon :size="16" stroke-width="1.6" />
                        {{ t('savingsGoalsPage.actions.search') }}
                    </button>
                </template>
                <AppSheet elevation="0" class="su-search su-search-pop">
                    <SearchIcon class="su-search__icon" :size="18" stroke-width="1.8" />
                    <input
                        ref="searchFieldRef"
                        class="su-search__input"
                        type="search"
                        :value="searchInput"
                        :maxlength="SAVINGS_GOAL_NAME_MAX"
                        :placeholder="t('savingsGoalsPage.searchPlaceholder')"
                        :aria-label="t('savingsGoalsPage.searchPlaceholder')"
                        autocomplete="off"
                        @input="onSearchInput(($event.target as HTMLInputElement).value)"
                    />
                    <button
                        v-if="searchInput"
                        type="button"
                        class="su-search__orb"
                        :aria-label="t('savingsGoalsPage.actions.clearSearch')"
                        @click="clearSearch"
                    >
                        <XIcon :size="16" stroke-width="1.8" />
                    </button>
                </AppSheet>
            </AppMenu>
            <div class="su-toolbar__actions">
                <AppDropdownFilter
                    :label="t('savingsGoalsPage.actions.filter')"
                    :min-width="280"
                    :count="filterCount"
                    :reset-disabled="!filterAccount"
                    @reset="resetFilters"
                >
                    <div class="pa-3 d-flex flex-column ga-3 savings-goals-filter-fields">
                        <AppSelect
                            v-model="filterAccount"
                            :items="accountItems"
                            :label="t('savingsGoalsPage.filters.account')"
                            searchable
                            hide-details
                        />
                    </div>
                </AppDropdownFilter>
                <button type="button" class="su-btn su-btn--ink" :disabled="store.acting" @click="onCreate">
                    <PlusIcon :size="16" stroke-width="1.6" />
                    {{ t('savingsGoalsPage.actions.create') }}
                </button>
            </div>
        </template>

        <SavingsGoalsDirectory ref="directoryRef" />
    </AppPageShell>
</template>

<style scoped>
/* ── fiche : onglets sous le titre, comme la fiche d’un actif ── */
.goals-page__detail-tabs {
    width: 100%;
    max-width: 100%;
    margin-top: 16px;
    margin-left: 0;
    justify-content: flex-start;
    flex-wrap: wrap;
}

.goals-page__not-found {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
}

.goals-page__back {
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;
}

/* bouton « Rechercher » (mobile) : actif = fond gris doux */
.savings-goals-search-btn.is-active {
    background: var(--soft);
}

@media (max-width: 767px) {
    .savings-goals-toolbar__count {
        display: none !important;
    }

    /* recherche toujours visible en pleine largeur, actions alignées à droite dessous */
    .savings-goals-search--desktop {
        flex: 1 1 100% !important;
        max-width: 100% !important;
    }

    .savings-goals-search--mobile {
        display: none !important;
    }
}

.savings-goals-search--mobile {
    display: none;
}
</style>

<style>
@media (max-width: 767px) {
    .savings-goals-filter-fields .app-select__legend {
        font-size: 11px;
    }

    .savings-goals-filter-fields .app-select__control,
    .savings-goals-filter-fields .app-select__ghost,
    .savings-goals-filter-fields .app-select__input {
        font-size: 0.75rem;
    }
}
</style>
