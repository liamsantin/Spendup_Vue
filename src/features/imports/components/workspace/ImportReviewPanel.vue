<script setup lang="ts">
/**
 * Revue des lignes (`aValider`) : recherche, tri, corrections, actions groupées, puis commit.
 * Filtres dans la query (`status`, `q`, `sort`) ; les onglets de statut sont dans le hero de la page.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import {
    ArrowsSortIcon,
    CalendarIcon,
    ChecksIcon,
    ChevronDownIcon,
    CoinIcon,
    ColumnsIcon,
    ListNumbersIcon,
    PlayerPlayIcon
} from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppBoard from '@/components/shared/board/AppBoard.vue';
import AppBoardSearch from '@/components/shared/board/AppBoardSearch.vue';
import { useBoardSearch } from '@/components/shared/board/useBoardSearch';
import AppDropdownFilter from '@/components/shared/dropdown-filter/AppDropdownFilter.vue';
import AppSortChoices from '@/components/shared/dropdown-filter/AppSortChoices.vue';
import type { AppSortGroup } from '@/components/shared/dropdown-filter/sort-choices';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import { TIER_PAGE_SIZE_MAX } from '@/features/tiers/types';
import { formatOperationDate } from '@/features/transactions/format';
import ImportLineListItem from '@/features/imports/components/list/ImportLineListItem.vue';
import ImportLineTable from '@/features/imports/components/list/ImportLineTable.vue';
import ImportCommitModal from '@/features/imports/components/modals/ImportCommitModal.vue';
import ImportLineEditModal from '@/features/imports/components/modals/ImportLineEditModal.vue';
import ImportStatementSummary from '@/features/imports/components/workspace/ImportStatementSummary.vue';
import { hasImportMapping, isImportLineStatus, parseImportLineSort } from '@/features/imports/format';
import { importDetailPath, importLinesRouteQuery } from '@/features/imports/paths';
import { isDemoSession } from '@/features/demo/session';
import { useImportsStore } from '@/features/imports/stores/imports-store';
import {
    IMPORT_LINE_SEARCH_MAX,
    IMPORT_LINE_SORT_DEFAULT,
    type BulkUpdateImportLinesPayload,
    type Import,
    type ImportLine,
    type ImportLineSort,
    type ImportLineStatus,
    type ImportWarning
} from '@/features/imports/types';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';

type BulkShortcut = { key: string; label: string; count: number; payload: BulkUpdateImportLinesPayload; confirm?: string };

const props = defineProps<{
    item: Import;
}>();

const emit = defineEmits<{
    remap: [];
}>();

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useImportsStore();
const categoriesStore = useCategoriesStore();
const tiersStore = useTiersStore();

const editTarget = ref<ImportLine | null>(null);
const commitOpen = ref(false);
const bulkMenuOpen = ref(false);
const pendingBulk = ref<BulkShortcut | null>(null);
const notice = ref<string | null>(null);
const localError = ref<string | null>(null);

const editOpen = computed({
    get: () => !!editTarget.value,
    set: (value: boolean) => {
        if (!value) editTarget.value = null;
    }
});

const bulkConfirmOpen = computed({
    get: () => !!pendingBulk.value,
    set: (value: boolean) => {
        if (!value) pendingBulk.value = null;
    }
});

function queryString(name: string): string {
    const raw = route.query[name];
    return typeof raw === 'string' ? raw : '';
}

const filterStatus = computed<ImportLineStatus | null>(() => {
    const raw = queryString('status');
    return isImportLineStatus(raw) ? raw : null;
});
// En démo, la recherche vit dans la page, jamais dans l'adresse (voir `importLinesRouteQuery`).
const demoSearch = ref('');
function readSearch(): string {
    return isDemoSession() ? demoSearch.value : queryString('q');
}

const filterSearch = computed(() => readSearch().trim().slice(0, IMPORT_LINE_SEARCH_MAX));
const listSort = computed(() => parseImportLineSort(queryString('sort')));

function patchQuery(patch: Record<string, string | undefined>) {
    const status = 'status' in patch ? patch.status : queryString('status') || undefined;
    const q = 'q' in patch ? patch.q : readSearch() || undefined;
    const sort = 'sort' in patch ? patch.sort : queryString('sort') || undefined;
    const inDemo = isDemoSession();
    if (inDemo) demoSearch.value = (q ?? '').slice(0, IMPORT_LINE_SEARCH_MAX);
    const next = importLinesRouteQuery(
        { status: status && isImportLineStatus(status) ? status : undefined, q, sort },
        { inDemo, maxSearch: IMPORT_LINE_SEARCH_MAX, defaultSort: IMPORT_LINE_SORT_DEFAULT }
    );
    void router.replace({ path: importDetailPath(props.item.publicId), query: next });
}

const search = useBoardSearch({
    read: readSearch,
    commit: (value) => patchQuery({ q: value }),
    max: IMPORT_LINE_SEARCH_MAX
});

const sortModel = computed({
    get: () => listSort.value,
    set: (value: ImportLineSort) => patchQuery({ sort: value })
});

const sortGroups = computed<AppSortGroup<ImportLineSort>[]>(() => [
    {
        id: 'lineNumber',
        label: t('importsPage.lines.sort.lineNumber'),
        icon: ListNumbersIcon,
        options: [
            { value: 'lineNumber', label: t('importsPage.lines.sort.firstFirst') },
            { value: '-lineNumber', label: t('importsPage.lines.sort.lastFirst') }
        ]
    },
    {
        id: 'date',
        label: t('importsPage.lines.sort.date'),
        icon: CalendarIcon,
        options: [
            { value: '-date', label: t('importsPage.lines.sort.recent') },
            { value: 'date', label: t('importsPage.lines.sort.oldest') }
        ]
    },
    {
        id: 'amount',
        label: t('importsPage.lines.sort.amount'),
        icon: CoinIcon,
        options: [
            { value: 'amount', label: t('importsPage.lines.sort.lowest') },
            { value: '-amount', label: t('importsPage.lines.sort.highest') }
        ]
    },
    {
        id: 'status',
        label: t('importsPage.lines.sort.status'),
        icon: ChecksIcon,
        options: [
            { value: 'status', label: t('importsPage.lines.sort.asc') },
            { value: '-status', label: t('importsPage.lines.sort.desc') }
        ]
    }
]);

/** Les compteurs viennent de `import.counts` (mis à jour après chaque correction). */
const bulkShortcuts = computed<BulkShortcut[]>(() => {
    const { toReview, errors } = props.item.counts;
    return [
        {
            key: 'validateToReview',
            label: t('importsPage.bulk.validateToReview', { count: toReview }, toReview),
            count: toReview,
            payload: { action: 'validate', status: 'aValider' },
            confirm: t('importsPage.bulk.validateToReviewConfirm', { count: toReview }, toReview)
        },
        {
            key: 'ignoreToReview',
            label: t('importsPage.bulk.ignoreToReview', { count: toReview }, toReview),
            count: toReview,
            payload: { action: 'ignore', status: 'aValider' }
        },
        {
            key: 'ignoreErrors',
            label: t('importsPage.bulk.ignoreErrors', { count: errors }, errors),
            count: errors,
            payload: { action: 'ignore', status: 'erreur' }
        }
    ];
});

const warnings = computed(() => props.item.analysis.warnings);

const WARNING_TEXTS: Record<string, string> = {
    FILE_ALREADY_IMPORTED: 'alreadyImported',
    PERIOD_OVERLAP: 'periodOverlap',
    EXPORT_TRUNCATED: 'exportTruncated',
    OTHER_ACCOUNTS_SKIPPED: 'otherAccountsSkipped',
    STATEMENT_ACCOUNT_UNVERIFIED: 'accountUnverified',
    PENDING_SKIPPED: 'pendingSkipped',
    STATEMENT_INCOMPLETE: 'statementIncomplete'
};

/** Texte traduit d’un avertissement connu, sinon celui de l’API. */
function warningText(warning: ImportWarning) {
    const key = WARNING_TEXTS[warning.code];
    if (!key) return warning.message;
    return t(`importsPage.warnings.${key}`, { date: warning.date ? formatOperationDate(warning.date, locale.value) : '' });
}

const emptyCopy = computed(() => {
    if (filterSearch.value) return t('importsPage.lines.empty.search');
    if (filterStatus.value) return t(`importsPage.lines.empty.${filterStatus.value}`);
    return t('importsPage.lines.empty.all');
});

watch(
    () => [filterStatus.value, filterSearch.value, listSort.value] as const,
    ([status, q, sort]) => {
        const current = store.linesFilter;
        if (current.status === status && current.q === q && current.sort === sort) return;
        localError.value = null;
        store.loadLines({ status, q, sort }).catch((e: unknown) => {
            localError.value = getErrorMessage(e);
        });
    },
    { immediate: true }
);

void categoriesStore.loadList().catch(() => undefined);
void tiersStore.loadList({ pageSize: TIER_PAGE_SIZE_MAX }).catch(() => undefined);

async function patchLine(line: ImportLine, status: 'validee' | 'ignoree') {
    localError.value = null;
    try {
        await store.updateLine(line.publicId, { status });
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

async function runBulk(shortcut: BulkShortcut) {
    localError.value = null;
    notice.value = null;
    try {
        const result = await store.bulkUpdateLines(shortcut.payload);
        notice.value = t('importsPage.lines.bulkResult', { updated: result.updated, skipped: result.skipped }, result.updated);
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

function onBulk(shortcut: BulkShortcut) {
    bulkMenuOpen.value = false;
    if (!shortcut.count) return;
    if (shortcut.confirm) {
        pendingBulk.value = shortcut;
        return;
    }
    void runBulk(shortcut);
}

function confirmBulk() {
    const shortcut = pendingBulk.value;
    pendingBulk.value = null;
    if (shortcut) void runBulk(shortcut);
}
</script>

<template>
    <div class="import-review">
        <!-- un seul bandeau : empilés, ils ne laisseraient plus de place aux lignes sur un petit écran -->
        <AppAlert v-if="warnings.length" type="warning" class="import-review__banner">
            <p v-for="warning in warnings" :key="`${warning.code}-${warning.importPublicId ?? ''}`" class="import-review__warning">
                {{ warningText(warning) }}
                <RouterLink
                    v-if="warning.code === 'FILE_ALREADY_IMPORTED' && warning.importPublicId"
                    :to="importDetailPath(warning.importPublicId)"
                    class="import-review__link"
                >
                    {{ t('importsPage.warnings.openPrevious') }}
                </RouterLink>
            </p>
        </AppAlert>
        <ImportStatementSummary v-if="item.analysis.statement" :statement="item.analysis.statement" :currency="item.accountCurrency" />
        <AppAlert
            v-if="localError || store.error"
            type="error"
            class="import-review__banner"
            closable
            @dismiss="
                localError = null;
                store.clearError();
            "
        >
            {{ localError || store.error }}
        </AppAlert>
        <AppAlert v-if="notice" type="success" class="import-review__banner" closable :dismiss-ms="6000" @dismiss="notice = null">
            {{ notice }}
        </AppAlert>

        <AppBoard>
            <template #filters>
                <AppDropdownFilter
                    :label="t('importsPage.lines.sort.label')"
                    :icon="ArrowsSortIcon"
                    :min-width="340"
                    :reset-disabled="listSort === IMPORT_LINE_SORT_DEFAULT"
                    @reset="patchQuery({ sort: undefined })"
                >
                    <div class="pa-2">
                        <AppSortChoices v-model="sortModel" :groups="sortGroups" :label="t('importsPage.lines.sort.label')" />
                    </div>
                </AppDropdownFilter>
                <AppMenu v-model="bulkMenuOpen" location="bottom start" :offset="8">
                    <template #activator="{ props: menuProps }">
                        <button
                            type="button"
                            class="su-btn"
                            v-bind="menuProps"
                            :disabled="store.acting"
                            :aria-label="t('importsPage.bulk.label')"
                        >
                            <ChecksIcon :size="16" stroke-width="1.6" />
                            {{ t('importsPage.bulk.label') }}
                            <ChevronDownIcon :size="14" stroke-width="1.8" />
                        </button>
                    </template>
                    <AppSheet elevation="0" class="su-menu import-review__bulk-menu">
                        <button
                            v-for="shortcut in bulkShortcuts"
                            :key="shortcut.key"
                            type="button"
                            class="import-review__bulk-item"
                            :disabled="!shortcut.count || store.acting"
                            @click="onBulk(shortcut)"
                        >
                            {{ shortcut.label }}
                        </button>
                        <p class="import-review__bulk-hint">{{ t('importsPage.bulk.sameLabelHint') }}</p>
                    </AppSheet>
                </AppMenu>
            </template>
            <template #bar>
                <AppBoardSearch
                    :model-value="search.input.value"
                    :maxlength="IMPORT_LINE_SEARCH_MAX"
                    :placeholder="t('importsPage.lines.searchPlaceholder')"
                    :search-label="t('importsPage.lines.search')"
                    :clear-label="t('importsPage.lines.clearSearch')"
                    @update:model-value="search.onInput"
                    @clear="search.clear"
                />
                <span v-if="store.linesTotal" class="su-toolbar__count app-board__count">
                    {{ t('importsPage.lines.count', { count: store.linesTotal }, store.linesTotal) }}
                </span>
            </template>
            <template #actions>
                <button
                    v-if="hasImportMapping(item)"
                    type="button"
                    class="su-btn su-btn--ink"
                    :disabled="store.acting"
                    :aria-label="t('importsPage.actions.remap')"
                    @click="emit('remap')"
                >
                    <ColumnsIcon :size="16" stroke-width="1.6" />
                    <span class="app-board__label">{{ t('importsPage.actions.remap') }}</span>
                </button>
                <button
                    type="button"
                    class="su-btn su-btn--ink app-board__primary"
                    :disabled="store.acting || !item.counts.validated"
                    :aria-label="t('importsPage.actions.commit')"
                    @click="commitOpen = true"
                >
                    <PlayerPlayIcon :size="16" stroke-width="1.6" />
                    <span class="app-board__label">{{ t('importsPage.actions.commit') }}</span>
                </button>
            </template>

            <div class="import-review__scroll">
                <AppLoading v-if="store.linesLoading && !store.lines.length" />
                <div v-else-if="!store.lines.length" class="su-empty">
                    <p>{{ emptyCopy }}</p>
                </div>
                <div v-else class="import-review__directory">
                    <div class="import-review__list">
                        <ImportLineListItem
                            v-for="line in store.lines"
                            :key="line.publicId"
                            :line="line"
                            :currency="item.accountCurrency"
                            editable
                            :acting="store.acting"
                            @validate="patchLine($event, 'validee')"
                            @ignore="patchLine($event, 'ignoree')"
                            @restore="patchLine($event, 'validee')"
                            @edit="editTarget = $event"
                        />
                    </div>
                    <ImportLineTable
                        class="import-review__table"
                        :lines="store.lines"
                        :sort="listSort"
                        :currency="item.accountCurrency"
                        editable
                        :acting="store.acting"
                        @sort="patchQuery({ sort: $event })"
                        @validate="patchLine($event, 'validee')"
                        @ignore="patchLine($event, 'ignoree')"
                        @restore="patchLine($event, 'validee')"
                        @edit="editTarget = $event"
                    />
                </div>
                <div v-if="store.linesHasMore" class="su-more">
                    <button type="button" class="su-btn su-btn--ghost" :disabled="store.linesLoadingMore" @click="store.loadMoreLines()">
                        {{ t('importsPage.loadMore') }}
                    </button>
                </div>
            </div>
        </AppBoard>

        <ImportLineEditModal
            v-model="editOpen"
            :line="editTarget"
            :account-public-id="item.accountPublicId"
            :currency="item.accountCurrency"
            @notice="notice = $event"
        />
        <ImportCommitModal v-model="commitOpen" :item="item" />
        <AppConfirmationModal
            v-model="bulkConfirmOpen"
            :title="t('importsPage.bulk.confirmTitle')"
            :message="pendingBulk?.confirm"
            :confirm-label="t('common.continue')"
            :loading="store.acting"
            @confirm="confirmBulk"
        />
    </div>
</template>

<style scoped>
/* conteneur : le tableau ou la liste selon la largeur du panneau, qui dépend aussi du menu latéral */
.import-review {
    container-type: inline-size;
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
}

.import-review__banner {
    flex: none;
    margin-bottom: 12px;
}

.import-review__warning {
    margin: 0;
}

.import-review__warning + .import-review__warning {
    margin-top: 6px;
}

.import-review__link {
    margin-left: 6px;
    color: inherit;
    font-weight: 700;
}

.import-review__scroll {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

.import-review__directory {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 0 0 10px;
}

/* panneau étroit : lignes à filet fin, la première fermée par un filet 2 px */
.import-review__list {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
}

.import-review__table {
    display: none;
}

@container (min-width: 800px) {
    .import-review__list {
        display: none;
    }

    .import-review__table {
        display: flex;
        flex: 1 1 auto;
        min-height: 0;
        flex-direction: column;
    }
}

@container (max-width: 799.98px) {
    .import-review__scroll {
        display: block;
        overflow: auto;
        -webkit-overflow-scrolling: touch;
    }

    .import-review__directory {
        display: block;
        padding: 0 0 4px;
    }
}
</style>

<style>
/* Menu des actions groupées : items texte carrés, survol gris, note grise en bas. */
.import-review__bulk-menu.su-menu {
    display: flex;
    flex-direction: column;
    gap: 0;
    width: min(320px, calc(100vw - 24px));
    padding: 8px !important;
}

.import-review__bulk-item {
    appearance: none;
    width: 100%;
    min-height: 44px;
    padding: 10px 12px;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
}

.import-review__bulk-item:hover:not(:disabled),
.import-review__bulk-item:focus-visible {
    background: var(--soft);
}

.import-review__bulk-item:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: -2px;
}

.import-review__bulk-item:disabled {
    cursor: default;
    opacity: 0.45;
}

.import-review__bulk-hint {
    margin: 6px 12px 2px;
    font-size: 13px;
    color: var(--gray);
}
</style>
