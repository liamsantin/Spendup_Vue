<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { useBreakpoints } from '@/app/composables/useBreakpoints';
import { ArrowLeftIcon, FileExportIcon, PencilIcon, PlusIcon, SendIcon } from 'vue-tabler-icons';
import AppBoard from '@/components/shared/board/AppBoard.vue';
import AppBoardSearch from '@/components/shared/board/AppBoardSearch.vue';
import { useBoardSearch } from '@/components/shared/board/useBoardSearch';
import { useCreateFromQuery } from '@/components/shared/board/useCreateFromQuery';
import AppChoiceList from '@/components/shared/dropdown-filter/AppChoiceList.vue';
import AppDropdownFilter from '@/components/shared/dropdown-filter/AppDropdownFilter.vue';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import AppTitleTile from '@/components/shared/page-shell/AppTitleTile.vue';
import {
    TIER_NATURES,
    TIER_ROLES,
    TIER_SEARCH_MAX,
    TIER_SORT_DEFAULT,
    TiersDirectory,
    isTierNature,
    isTierRole,
    isTierSort,
    matchesTierSearch,
    parseTierSort,
    useTiersStore
} from '@/features/tiers';
import type { TierNature } from '@/features/tiers/types';
import TierCreateMenu from '@/features/tiers/components/TierCreateMenu.vue';
import ExchangeSendModal from '@/features/exchanges/components/ExchangeSendModal.vue';
import TierDetail, { type TierDetailTab } from '@/features/tiers/components/TierDetail.vue';
import { useFamilyManagement } from '@/features/family/sharing';
import { TIER_NATURE_ICONS, TIER_NATURE_TONES } from '@/features/tiers/natureUi';
import { TIERS_PATH, tierPublicIdFromPath } from '@/features/tiers/paths';
const { t } = useI18n();
const { canManage } = useFamilyManagement();
const route = useRoute();
const router = useRouter();
const store = useTiersStore();
const { width: viewportWidth } = useBreakpoints();
const compactNotch = computed(() => viewportWidth.value < 768);
const directoryRef = ref<{ openCreate: (nature?: TierNature | null) => void; exportCsv: () => void } | null>(null);

/* ── fiche d’un tiers : `/app/gestion/tiers/:publicId`, onglets `?tab=` ── */
const DETAIL_TABS: TierDetailTab[] = ['informations', 'transactions', 'attachments'];
const detailRef = ref<{ openEdit: () => void } | null>(null);
/** « Envoyer à… » : une copie de la fiche, remise si l’autre accepte (roadmap Échanges, phase 4). */
const sendOpen = ref(false);
const notFound = ref(false);

const detailId = computed(() => tierPublicIdFromPath(route.path));
const detailTier = computed(() => (detailId.value ? store.findByPublicId(detailId.value) : null));
const detailTitle = computed(() => (notFound.value || !detailTier.value ? t('tiersPage.detail.title') : detailTier.value.name));
const activeDetailTab = computed<TierDetailTab>(() => {
    const raw = route.query.tab;
    return raw === 'attachments' || raw === 'transactions' ? raw : 'informations';
});

function selectDetailTab(tab: TierDetailTab) {
    if (tab === activeDetailTab.value) return;
    const query = { ...route.query };
    if (tab === 'informations') delete query.tab;
    else query.tab = tab;
    void router.replace({ path: route.path, query });
}

/** Retour à la liste en gardant ses filtres (recherche, nature, rôle, tri). */
function backToList() {
    const next: Record<string, string> = {};
    for (const key of ['q', 'nature', 'role', 'sort'] as const) {
        const value = queryString(key);
        if (value) next[key] = value;
    }
    void router.push({ path: TIERS_PATH, query: next });
}

watch(detailId, () => {
    notFound.value = false;
});

const roleItems = computed(() => [
    { title: t('tiersPage.filters.allRoles'), value: '' },
    ...TIER_ROLES.map((value) => ({ title: t(`tiersPage.roles.${value}`), value }))
]);

function queryString(name: string): string {
    const raw = route.query[name];
    return typeof raw === 'string' ? raw : '';
}

const filterNature = computed({
    get: (): TierNature | '' => {
        const nature = queryString('nature');
        return isTierNature(nature) ? nature : '';
    },
    set: (value: string) => patchQuery({ nature: value || undefined })
});

const filterRole = computed({
    get: () => (isTierRole(queryString('role')) ? queryString('role') : ''),
    set: (value: string) => patchQuery({ role: value || undefined })
});

const listSort = computed({
    get: () => parseTierSort(queryString('sort')),
    set: (value: string) => patchQuery({ sort: value === TIER_SORT_DEFAULT ? undefined : value })
});

const visibleCount = computed(() => {
    const needle = queryString('q').trim();
    if (!needle) return store.totalCount;
    return store.items.filter((tier) => matchesTierSearch(tier, needle)).length;
});

const filterCount = computed(() => (filterRole.value ? 1 : 0));

/** « Rôle · Tous » / « Rôle · Banque » : le filtre discret porte sa valeur. */
const roleFilterLabel = computed(() => {
    const value = filterRole.value ? t(`tiersPage.roles.${filterRole.value}`) : t('tiersPage.tabs.all');
    return `${t('tiersPage.filters.role')} · ${value}`;
});

/* ── effectifs des onglets : tiers connus (toutes listes chargées), comptés par nature ── */
const knownTiers = computed(() => store.allKnownItems());

const natureCounts = computed(() => {
    const counts: Record<TierNature, number> = { person: 0, company: 0, organization: 0, administration: 0, unknown: 0 };
    for (const tier of knownTiers.value) counts[tier.nature] += 1;
    return counts;
});

/** Total : compteur serveur de la liste « Tous » quand elle n’est pas entièrement chargée, sinon les tiers connus. */
const tiersTotal = computed(() => {
    const known = knownTiers.value.length;
    if (!filterNature.value && !filterRole.value && !queryString('q') && store.totalCount > known) return store.totalCount;
    return known;
});

function selectNature(value: TierNature | '') {
    filterNature.value = value;
}

function patchQuery(patch: Record<string, string | undefined>) {
    const next: Record<string, string> = {};
    const q = 'q' in patch ? patch.q : queryString('q') || undefined;
    const nature = 'nature' in patch ? patch.nature : queryString('nature') || undefined;
    const role = 'role' in patch ? patch.role : queryString('role') || undefined;
    const sort = 'sort' in patch ? patch.sort : queryString('sort') || undefined;
    if (q) next.q = q.slice(0, TIER_SEARCH_MAX);
    if (nature && isTierNature(nature)) next.nature = nature;
    if (role && isTierRole(role)) next.role = role;
    if (sort && isTierSort(sort) && sort !== TIER_SORT_DEFAULT) next.sort = sort;
    void router.replace({ path: TIERS_PATH, query: next });
}

const search = useBoardSearch({
    read: () => queryString('q'),
    commit: (value) => patchQuery({ q: value }),
    max: TIER_SEARCH_MAX
});

function onCreate(nature?: TierNature) {
    if (store.acting) return;
    const resolved = nature ?? (isTierNature(filterNature.value) ? filterNature.value : null);
    directoryRef.value?.openCreate(resolved);
}

useCreateFromQuery(onCreate, () => !store.acting && !!directoryRef.value);
</script>

<template>
    <!-- ── fiche d’un tiers ── -->
    <AppPageShell v-if="detailId" :key="`detail-${detailId}`" :title="detailTitle" :body-scroll="activeDetailTab !== 'transactions'">
        <template v-if="!notFound && detailTier" #title-icon>
            <AppTitleTile :icon="TIER_NATURE_ICONS[detailTier.nature]" :tone="TIER_NATURE_TONES[detailTier.nature]" />
        </template>

        <template #actions>
            <button type="button" class="su-btn" @click="backToList">
                <ArrowLeftIcon :size="16" stroke-width="1.6" />
                {{ t('common.back') }}
            </button>
            <button
                v-if="!notFound && detailTier && canManage(detailTier)"
                type="button"
                class="su-btn su-btn--ink"
                :disabled="store.acting"
                @click="detailRef?.openEdit()"
            >
                <PencilIcon :size="16" stroke-width="1.6" />
                {{ t('tiersPage.actions.edit') }}
            </button>
            <button v-if="!notFound && detailTier" type="button" class="su-btn" data-test="tier-send" @click="sendOpen = true">
                <SendIcon :size="16" stroke-width="1.6" />
                {{ t('tiersPage.actions.send') }}
            </button>
        </template>

        <template #hero-extra>
            <nav v-if="!notFound" class="su-tabs su-tabs--links tiers-page__detail-tabs" :aria-label="t('tiersPage.detail.tabs.label')">
                <button
                    v-for="tab in DETAIL_TABS"
                    :key="tab"
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': activeDetailTab === tab }"
                    :aria-current="activeDetailTab === tab ? 'page' : undefined"
                    @click="selectDetailTab(tab)"
                >
                    <span class="su-tab__label" :data-label="t(`tiersPage.detail.tabs.${tab}`)">{{
                        t(`tiersPage.detail.tabs.${tab}`)
                    }}</span>
                </button>
            </nav>
        </template>

        <div v-if="notFound" class="su-empty tiers-page__not-found">
            <p>{{ t('tiersPage.detail.notFound') }}</p>
            <button type="button" class="su-link tiers-page__back" @click="backToList">{{ t('tiersPage.detail.backToList') }}</button>
        </div>
        <TierDetail v-else ref="detailRef" :tier-public-id="detailId" :tab="activeDetailTab" @not-found="notFound = true" />
        <ExchangeSendModal v-if="detailTier" v-model="sendOpen" :tier="detailTier" />
    </AppPageShell>

    <!-- ── liste ── -->
    <AppPageShell v-else class="tiers-page" :title="t('tiersPage.title')" :body-scroll="false">
        <!-- onglets par nature en haut à droite du titre, avec l’effectif -->
        <template #tabs>
            <nav class="su-tabs" :aria-label="t('tiersPage.tabs.label')">
                <button
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': !filterNature }"
                    :aria-pressed="!filterNature"
                    @click="selectNature('')"
                >
                    <span class="su-tab__label" :data-label="t('tiersPage.tabs.all')">{{ t('tiersPage.tabs.all') }}</span>
                    <span v-if="store.initialized" class="tiers-page__tab-count">{{ tiersTotal }}</span>
                </button>
                <button
                    v-for="nature in TIER_NATURES"
                    :key="nature"
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': filterNature === nature }"
                    :aria-pressed="filterNature === nature"
                    @click="selectNature(nature)"
                >
                    <span class="su-tab__label" :data-label="t(`tiersPage.naturesPlural.${nature}`)">{{
                        t(`tiersPage.naturesPlural.${nature}`)
                    }}</span>
                    <span v-if="store.initialized" class="tiers-page__tab-count">{{ natureCounts[nature] }}</span>
                </button>
            </nav>
        </template>

        <AppBoard>
            <template #bar>
                <AppBoardSearch
                    :model-value="search.input.value"
                    :maxlength="TIER_SEARCH_MAX"
                    :placeholder="t('tiersPage.searchPlaceholder')"
                    :search-label="t('tiersPage.actions.search')"
                    :clear-label="t('tiersPage.actions.clearSearch')"
                    @update:model-value="search.onInput"
                    @clear="search.clear"
                />
                <span v-if="store.initialized && visibleCount" class="su-toolbar__count app-board__count">
                    {{ t('tiersPage.count', { count: visibleCount }, visibleCount) }}
                </span>
                <div class="tiers-role-filter">
                    <AppDropdownFilter
                        :label="roleFilterLabel"
                        :min-width="260"
                        :count="filterCount"
                        :reset-disabled="!filterRole"
                        close-on-content-click
                        @reset="filterRole = ''"
                    >
                        <AppChoiceList v-model="filterRole" :items="roleItems" :label="t('tiersPage.filters.role')" />
                    </AppDropdownFilter>
                </div>
            </template>
            <template #actions>
                <button
                    type="button"
                    class="su-btn su-btn--ink"
                    :disabled="!store.items.length"
                    :aria-label="t('tiersPage.actions.export')"
                    @click="directoryRef?.exportCsv()"
                >
                    <FileExportIcon :size="16" stroke-width="1.6" />
                    <span class="app-board__label">{{ t('tiersPage.actions.export') }}</span>
                </button>
                <TierCreateMenu
                    v-if="!filterNature"
                    :compact="compactNotch"
                    :label="t('tiersPage.actions.create')"
                    :disabled="store.acting"
                    @select="onCreate"
                />
                <button
                    v-else
                    type="button"
                    class="su-btn su-btn--ink app-board__primary tiers-page__create"
                    :class="{ 'tiers-page__create--compact': compactNotch }"
                    :disabled="store.acting"
                    :aria-label="t('tiersPage.actions.create')"
                    @click="onCreate()"
                >
                    <PlusIcon :size="16" stroke-width="1.8" />
                    <span v-if="!compactNotch">{{ t('tiersPage.actions.create') }}</span>
                </button>
            </template>

            <TiersDirectory ref="directoryRef" @sort="listSort = $event" />
        </AppBoard>
    </AppPageShell>
</template>

<style scoped>
/* ── fiche : onglets sous le titre, comme la fiche d’un actif ── */
.tiers-page__detail-tabs {
    width: 100%;
    max-width: 100%;
    margin-top: 16px;
    margin-left: 0;
    justify-content: flex-start;
    flex-wrap: wrap;
}

.tiers-page__not-found {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
}

.tiers-page__back {
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;
}

/* la liste occupe tout le corps : le titre et les onglets suffisent au-dessus */
.tiers-page :deep(.su-body) {
    padding-bottom: 0;
}

.tiers-page__tab-count {
    font-size: 13px;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    color: var(--gray);
}

.su-tab.is-active .tiers-page__tab-count {
    color: var(--ink);
}

/* filtre « Rôle · Tous » : bouton discret (bordure fine grise, texte gris) */
.tiers-role-filter {
    margin-left: auto;
}

.tiers-role-filter :deep(.su-btn) {
    border-color: var(--line);
    color: var(--gray);
    font-weight: 400;
}

.tiers-role-filter :deep(.su-btn:hover:not(:disabled)),
.tiers-role-filter :deep(.su-btn[aria-expanded='true']) {
    border-color: var(--ink);
    color: var(--ink);
}

.tiers-role-filter :deep(.su-btn > svg) {
    display: none;
}

.tiers-page__create--compact {
    width: 40px;
    padding: 0;
}

@media (max-width: 767px) {
    .tiers-role-filter {
        margin-left: 0;
    }
}
</style>
