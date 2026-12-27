<script setup lang="ts">
/**
 * Page Contrats (Gestion) : liste `/app/gestion/contrats` (onglets en cours / terminés, recherche, type) et fiche
 * `/app/gestion/contrats/:publicId`. `?charge=<publicId>` (ou `?revenu=<publicId>`) ouvre la création depuis une charge
 * (ou un revenu) récurrente.
 * Bandeau de reprise (phase 5) : charges sans contrat, contrats créés seulement après coche.
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeftIcon, DotsIcon, PencilIcon, PlusIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppBoard from '@/components/shared/board/AppBoard.vue';
import AppBoardSearch from '@/components/shared/board/AppBoardSearch.vue';
import { useBoardSearch } from '@/components/shared/board/useBoardSearch';
import { useCreateFromQuery } from '@/components/shared/board/useCreateFromQuery';
import AppChoiceList from '@/components/shared/dropdown-filter/AppChoiceList.vue';
import AppDropdownFilter from '@/components/shared/dropdown-filter/AppDropdownFilter.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import ExchangeSendModal from '@/features/exchanges/components/ExchangeSendModal.vue';
import ContractDetail from '@/features/contracts/components/ContractDetail.vue';
import ContractsDirectory from '@/features/contracts/components/ContractsDirectory.vue';
import ContractCancellationModal from '@/features/contracts/components/modals/ContractCancellationModal.vue';
import ContractFormModal from '@/features/contracts/components/modals/ContractFormModal.vue';
import ContractLetterModal from '@/features/contracts/components/modals/ContractLetterModal.vue';
import ContractSuggestionsModal from '@/features/contracts/components/modals/ContractSuggestionsModal.vue';
import { contractsApi } from '@/features/contracts/api';
import { contractTypeForExpense, contractTypeForIncome, isContractOpen, isContractType } from '@/features/contracts/format';
import { CONTRACTS_PATH, contractDetailPath, contractPublicIdFromPath } from '@/features/contracts/paths';
import type { ContractFormFields } from '@/features/contracts/payload';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';
import { CONTRACT_NAME_MAX, CONTRACT_TYPES, type Contract, type ContractSuggestion } from '@/features/contracts/types';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useContractsStore();
const recurringStore = useRecurringPaymentsStore();

const formOpen = ref(false);
const editing = ref<Contract | null>(null);
const prefill = ref<Partial<ContractFormFields> | null>(null);
const cancelOpen = ref(false);
const letterOpen = ref(false);
const sendOpen = ref(false);
const confirm = ref<'delete' | 'uncancel' | null>(null);
const notFound = ref(false);
const actionError = ref<string | null>(null);

function queryString(name: string): string {
    const raw = route.query[name];
    return typeof raw === 'string' ? raw : '';
}

/* ── fiche ── */
const detailId = computed(() => contractPublicIdFromPath(route.path));
const detail = computed(() => (detailId.value ? store.findByPublicId(detailId.value) : null));
const detailTitle = computed(() => (notFound.value || !detail.value ? t('contractsPage.detail.title') : detail.value.name));
watch(detailId, () => {
    notFound.value = false;
    actionError.value = null;
});

function backToList() {
    const next: Record<string, string> = {};
    for (const key of ['q', 'type', 'tab'] as const) if (queryString(key)) next[key] = queryString(key);
    void router.push({ path: CONTRACTS_PATH, query: next });
}

async function run(action: () => Promise<unknown>) {
    actionError.value = null;
    try {
        await action();
    } catch (e: unknown) {
        actionError.value = getErrorMessage(e);
    }
}

const menuItems = computed(() => {
    const c = detail.value;
    if (!c) return [];
    const items: { id: string; label: string; danger?: boolean; onClick: () => void }[] = [];
    // la lettre ne change rien au contrat : tout lecteur peut la préparer (D5)
    if (isContractOpen(c)) items.push({ id: 'letter', label: t('contractsPage.actions.letter'), onClick: () => (letterOpen.value = true) });
    // modèle sans numéro, dates, note ni documents (D8) : tout lecteur peut l'envoyer
    items.push({ id: 'send', label: t('contractsPage.actions.send'), onClick: () => (sendOpen.value = true) });
    if (!c.canManage) return items;
    if (isContractOpen(c) && !c.cancellationEffectiveOn) {
        items.push({ id: 'cancel', label: t('contractsPage.actions.cancel'), onClick: () => (cancelOpen.value = true) });
    }
    if (c.cancellationEffectiveOn && c.status === 'active') {
        items.push({ id: 'uncancel', label: t('contractsPage.actions.uncancel'), onClick: () => (confirm.value = 'uncancel') });
    }
    if (c.status === 'active' && !c.cancellationEffectiveOn) {
        items.push({
            id: 'suspend',
            label: t('contractsPage.actions.suspend'),
            onClick: () => void run(() => store.suspendContract(c.publicId))
        });
    }
    if (c.status === 'suspendu') {
        items.push({
            id: 'resume',
            label: t('contractsPage.actions.resume'),
            onClick: () => void run(() => store.resumeContract(c.publicId))
        });
    }
    if (c.isFamily) {
        items.push({
            id: 'personal',
            label: t('contractsPage.actions.returnToPersonal'),
            onClick: () => void run(() => store.returnToPersonal(c.publicId))
        });
    }
    items.push({ id: 'delete', label: t('contractsPage.actions.delete'), danger: true, onClick: () => (confirm.value = 'delete') });
    return items;
});

function openLetterFromCancel() {
    cancelOpen.value = false;
    letterOpen.value = true;
}

const confirmOpen = computed({
    get: () => confirm.value !== null,
    set: (value: boolean) => {
        if (!value) confirm.value = null;
    }
});

async function onConfirm() {
    const c = detail.value;
    if (!c || !confirm.value) return;
    const kind = confirm.value;
    await run(async () => {
        if (kind === 'delete') {
            await store.deleteContract(c.publicId);
            backToList();
        } else {
            await store.uncancelContract(c.publicId);
        }
    });
    confirm.value = null;
}

/* ── liste ── */
const tab = computed<'current' | 'ended'>(() => (queryString('tab') === 'termines' ? 'ended' : 'current'));
const filterType = computed(() => (isContractType(queryString('type')) ? queryString('type') : ''));
const counts = computed(() => ({
    current: store.items.filter(isContractOpen).length,
    ended: store.items.filter((c) => !isContractOpen(c)).length
}));

function patchQuery(patch: Record<string, string | undefined>) {
    const next: Record<string, string> = {};
    for (const key of ['q', 'type', 'tab'] as const) {
        const value = key in patch ? patch[key] : queryString(key) || undefined;
        if (value) next[key] = value;
    }
    void router.replace({ path: CONTRACTS_PATH, query: next });
}

const search = useBoardSearch({ read: () => queryString('q'), commit: (value) => patchQuery({ q: value }), max: CONTRACT_NAME_MAX });
const typeItems = computed(() => [
    { title: t('contractsPage.filters.allTypes'), value: '' },
    ...CONTRACT_TYPES.map((value) => ({ title: t(`contractsPage.types.${value}`), value }))
]);
const typeLabel = computed(
    () =>
        `${t('contractsPage.filters.type')} · ${filterType.value ? t(`contractsPage.types.${filterType.value}`) : t('contractsPage.filters.all')}`
);

function openCreate(fields: Partial<ContractFormFields> | null = null) {
    editing.value = null;
    prefill.value = fields;
    formOpen.value = true;
}

useCreateFromQuery(
    () => openCreate(),
    () => !store.acting && !detailId.value
);

function openEdit() {
    if (!detail.value) return;
    editing.value = detail.value;
    prefill.value = null;
    formOpen.value = true;
}

function onSaved(contract: Contract) {
    if (!detailId.value) void router.push({ path: contractDetailPath(contract.publicId) });
}

/* ── reprise de l'existant (phase 5) ── */
const suggestions = ref<ContractSuggestion[]>([]);
const suggestionsOpen = ref(false);

async function loadSuggestions() {
    try {
        const result = await contractsApi.suggestions();
        suggestions.value = Array.isArray(result?.items) ? result.items : [];
    } catch {
        // bandeau facultatif : la liste des contrats reste utilisable
        suggestions.value = [];
    }
}

watch(
    () => [detailId.value, store.items.length] as const,
    ([id]) => {
        if (!id) void loadSuggestions();
    },
    { immediate: true }
);

/** `?charge=` : création préremplie depuis la fiche d'une charge récurrente. */
async function openFromExpense() {
    const id = queryString('charge');
    if (!id) return;
    if (!recurringStore.initializedExpenses) await recurringStore.loadExpenses().catch(() => undefined);
    const expense = recurringStore.expenses.find((e) => e.publicId === id);
    patchQuery({});
    if (!expense) return;
    openCreate({
        name: expense.name,
        type: contractTypeForExpense(expense.expenseType),
        tierPublicId: expense.tierPublicId ?? '',
        startDate: expense.startDate,
        expensePublicIds: [expense.publicId],
        family: expense.isFamily === true
    });
}

/** `?revenu=` : création préremplie depuis la fiche d'un revenu récurrent. */
async function openFromIncome() {
    const id = queryString('revenu');
    if (!id) return;
    if (!recurringStore.initializedIncomes) await recurringStore.loadIncomes().catch(() => undefined);
    const income = recurringStore.incomes.find((i) => i.publicId === id);
    patchQuery({});
    if (!income) return;
    openCreate({
        name: income.name,
        type: contractTypeForIncome(income.incomeType),
        tierPublicId: income.tierPublicId ?? '',
        startDate: income.startDate,
        incomePublicIds: [income.publicId],
        family: income.isFamily === true
    });
}

onMounted(() => void (queryString('revenu') ? openFromIncome() : openFromExpense()));
</script>

<template>
    <!-- ── fiche ── -->
    <AppPageShell v-if="detailId" :key="`detail-${detailId}`" :title="detailTitle">
        <template #actions>
            <button type="button" class="su-btn" @click="backToList">
                <ArrowLeftIcon :size="16" stroke-width="1.6" />
                {{ t('common.back') }}
            </button>
            <button
                v-if="!notFound && detail?.canManage"
                type="button"
                class="su-btn su-btn--ink"
                :disabled="store.acting"
                @click="openEdit"
            >
                <PencilIcon :size="16" stroke-width="1.6" />
                {{ t('contractsPage.actions.edit') }}
            </button>
            <AppMenu v-if="!notFound && menuItems.length" location="bottom end" :offset="4">
                <template #activator="{ props: menuProps }">
                    <button v-bind="menuProps" type="button" class="su-btn" :disabled="store.acting" :aria-label="t('common.more')">
                        <DotsIcon :size="16" stroke-width="1.75" />
                    </button>
                </template>
                <AppSheet class="su-menu contracts-page__menu">
                    <button
                        v-for="item in menuItems"
                        :key="item.id"
                        type="button"
                        class="su-menu-item"
                        :class="{ 'contracts-page__danger': item.danger }"
                        :data-test="`contract-action-${item.id}`"
                        @click="item.onClick"
                    >
                        <span class="su-menu-item__title">{{ item.label }}</span>
                    </button>
                </AppSheet>
            </AppMenu>
        </template>

        <AppAlert v-if="actionError" type="error" class="su-alert" closable @dismiss="actionError = null">{{ actionError }}</AppAlert>
        <div v-if="notFound" class="su-empty">
            <p>{{ t('contractsPage.detail.notFound') }}</p>
            <button type="button" class="su-link contracts-page__back" @click="backToList">
                {{ t('contractsPage.detail.backToList') }}
            </button>
        </div>
        <ContractDetail v-else :contract-public-id="detailId" @not-found="notFound = true" />

        <ContractFormModal v-model="formOpen" :contract="editing" />
        <ContractCancellationModal v-model="cancelOpen" :contract="detail" @letter="openLetterFromCancel" />
        <ContractLetterModal v-model="letterOpen" :contract="detail" />
        <ExchangeSendModal v-if="detail" v-model="sendOpen" :contract="detail" />
        <AppConfirmationModal
            v-model="confirmOpen"
            :title="confirm === 'delete' ? t('contractsPage.deleteModal.title') : t('contractsPage.uncancelModal.title')"
            :message="confirm === 'delete' ? t('contractsPage.deleteModal.body') : t('contractsPage.uncancelModal.body')"
            :confirm-label="confirm === 'delete' ? t('contractsPage.actions.delete') : t('contractsPage.actions.uncancel')"
            :confirm-color="confirm === 'delete' ? 'error' : undefined"
            :loading="store.acting"
            @confirm="onConfirm"
        />
    </AppPageShell>

    <!-- ── liste ── -->
    <AppPageShell v-else class="contracts-page" :title="t('contractsPage.title')" :body-scroll="false">
        <template #tabs>
            <nav class="su-tabs" :aria-label="t('contractsPage.tabs.label')">
                <button
                    v-for="item in ['current', 'ended'] as const"
                    :key="item"
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': tab === item }"
                    :aria-pressed="tab === item"
                    @click="patchQuery({ tab: item === 'ended' ? 'termines' : undefined })"
                >
                    <span class="su-tab__label" :data-label="t(`contractsPage.tabs.${item}`)">{{ t(`contractsPage.tabs.${item}`) }}</span>
                    <span v-if="store.initialized" class="contracts-page__tab-count">{{ counts[item] }}</span>
                </button>
            </nav>
        </template>

        <AppBoard>
            <template #bar>
                <AppBoardSearch
                    :model-value="search.input.value"
                    :maxlength="CONTRACT_NAME_MAX"
                    :placeholder="t('contractsPage.searchPlaceholder')"
                    :search-label="t('contractsPage.actions.search')"
                    :clear-label="t('contractsPage.actions.clearSearch')"
                    @update:model-value="search.onInput"
                    @clear="search.clear"
                />
                <div class="contracts-page__filter">
                    <AppDropdownFilter
                        :label="typeLabel"
                        :min-width="240"
                        :count="filterType ? 1 : 0"
                        :reset-disabled="!filterType"
                        close-on-content-click
                        @reset="patchQuery({ type: undefined })"
                    >
                        <AppChoiceList
                            :model-value="filterType"
                            :items="typeItems"
                            :label="t('contractsPage.filters.type')"
                            @update:model-value="patchQuery({ type: ($event as string) || undefined })"
                        />
                    </AppDropdownFilter>
                </div>
            </template>
            <template #actions>
                <button type="button" class="su-btn su-btn--ink app-board__primary" :disabled="store.acting" @click="openCreate()">
                    <PlusIcon :size="16" stroke-width="1.8" />
                    <span class="app-board__label">{{ t('contractsPage.actions.create') }}</span>
                </button>
            </template>

            <div v-if="tab === 'current' && suggestions.length" class="contracts-page__suggest" data-test="contract-suggestions-banner">
                <span>{{ t('contractsPage.suggestions.banner', { count: suggestions.length }, suggestions.length) }}</span>
                <button type="button" class="su-link contracts-page__suggest-open" @click="suggestionsOpen = true">
                    {{ t('contractsPage.suggestions.open') }}
                </button>
            </div>
            <ContractsDirectory
                :tab="tab"
                :search="queryString('q')"
                :type="isContractType(filterType) ? filterType : null"
                @open="router.push({ path: contractDetailPath($event.publicId), query: route.query })"
            />
        </AppBoard>

        <ContractFormModal v-model="formOpen" :prefill="prefill" @saved="onSaved" />
        <ContractSuggestionsModal v-model="suggestionsOpen" :suggestions="suggestions" @created="loadSuggestions" />
    </AppPageShell>
</template>

<style scoped>
.contracts-page :deep(.su-body) {
    padding-bottom: 0;
}

.contracts-page__tab-count {
    font-size: 13px;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    color: var(--gray);
}

.su-tab.is-active .contracts-page__tab-count {
    color: var(--ink);
}

.contracts-page__filter {
    margin-left: auto;
}

.contracts-page__filter :deep(.su-btn) {
    border-color: var(--line);
    color: var(--gray);
    font-weight: 400;
}

.contracts-page__filter :deep(.su-btn > svg) {
    display: none;
}

.contracts-page__suggest {
    display: flex;
    flex: 0 0 auto;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
    margin-top: 8px;
    padding: 10px 14px;
    border: 1px solid var(--line);
    border-radius: 8px;
    font-size: 14px;
    color: var(--ink);
}

.contracts-page__suggest-open {
    padding: 0;
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;
}

.contracts-page__menu {
    width: min(260px, calc(100vw - 32px));
}

.contracts-page__danger .su-menu-item__title {
    color: var(--danger);
}

.contracts-page__back {
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;
}

@media (max-width: 767px) {
    .contracts-page__filter {
        margin-left: 0;
    }
}
</style>
