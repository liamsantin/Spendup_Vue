<script setup lang="ts">
/**
 * Picker de dépenses de la fenêtre courante.
 * `link` : pas encore dans l’enveloppe — confirmer assigne la catégorie du budget.
 * `unlink` : déjà dans l’enveloppe — confirmer vide la catégorie.
 */
defineOptions({ name: 'BudgetLinkTransactionsModal' });

import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { SearchIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppCheckbox from '@/components/shared/checkbox/AppCheckbox.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import {
    budgetLinkedCategoryIds,
    isTransactionLinkableToBudget,
    isTransactionUnlinkableFromBudget,
    transactionFormFieldsWithCategory
} from '@/features/budgets/link-transactions';
import { useBudgetsStore } from '@/features/budgets/stores/budgets-store';
import type { Budget } from '@/features/budgets/types';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import { formatOperationDate, matchesTransactionSearch, resolveTransactionAmountDisplay } from '@/features/transactions/format';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';
import { TRANSACTION_PAGE_SIZE_MAX, TRANSACTION_SEARCH_MAX, type Transaction } from '@/features/transactions/types';

const props = withDefaults(
    defineProps<{
        modelValue: boolean;
        budget: Budget | null;
        mode?: 'link' | 'unlink';
    }>(),
    { mode: 'link' }
);

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    linked: [];
}>();

const { t, locale } = useI18n();
const accountsStore = useAccountsStore();
const budgetsStore = useBudgetsStore();
const categoriesStore = useCategoriesStore();
const transactionsStore = useTransactionsStore();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const localError = ref<string | null>(null);
const search = ref('');
const selectedIds = ref<string[]>([]);
const linking = ref(false);

const linkedCategoryIds = computed(() => (props.budget ? budgetLinkedCategoryIds(props.budget, categoriesStore.items) : new Set<string>()));

const isUnlink = computed(() => props.mode === 'unlink');
const i18nPrefix = computed(() => (isUnlink.value ? 'budgetsPage.unlinkTransactions' : 'budgetsPage.linkTransactions'));

const candidates = computed(() => {
    const budget = props.budget;
    if (!budget) return [];
    const ids = linkedCategoryIds.value;
    const predicate = isUnlink.value ? isTransactionUnlinkableFromBudget : isTransactionLinkableToBudget;
    return transactionsStore.items.filter((item) => predicate(item, budget, ids, accountsStore.accounts));
});

const visibleItems = computed(() => {
    const needle = search.value.trim();
    if (!needle) return candidates.value;
    return candidates.value.filter((item) =>
        matchesTransactionSearch(item, needle, {
            typeLabel: t(`transactionsPage.types.${item.type}`),
            accountNames: [],
            categoryName: item.categoryPublicId ? (categoriesStore.findByPublicId(item.categoryPublicId)?.name ?? null) : null,
            tierHaystack: null,
            paymentMethodLabel: null,
            amountText: resolveTransactionAmountDisplay(item.amount, item.currency, locale.value).text
        })
    );
});

const selectedCount = computed(() => selectedIds.value.length);
const allVisibleSelected = computed(
    () => visibleItems.value.length > 0 && visibleItems.value.every((item) => selectedIds.value.includes(item.publicId))
);

const categoryName = computed(() => {
    const id = props.budget?.categoryPublicId;
    if (!id) return '';
    return categoriesStore.findByPublicId(id)?.name ?? t('budgetsPage.scope.unknownCategory');
});

const confirmLabel = computed(() => t(`${i18nPrefix.value}.confirm`, { count: selectedCount.value }, selectedCount.value));

function categoryLabel(transaction: Transaction): string {
    if (!transaction.categoryPublicId) return t('budgetsPage.linkTransactions.uncategorized');
    return categoriesStore.findByPublicId(transaction.categoryPublicId)?.name ?? t('budgetsPage.scope.unknownCategory');
}

function amountText(transaction: Transaction): string {
    return resolveTransactionAmountDisplay(transaction.amount, transaction.currency, locale.value).text;
}

function isSelected(publicId: string): boolean {
    return selectedIds.value.includes(publicId);
}

function toggle(publicId: string, value: boolean | null) {
    if (value) {
        if (!selectedIds.value.includes(publicId)) selectedIds.value = [...selectedIds.value, publicId];
        return;
    }
    selectedIds.value = selectedIds.value.filter((id) => id !== publicId);
}

function selectAllVisible() {
    const next = new Set(selectedIds.value);
    for (const item of visibleItems.value) next.add(item.publicId);
    selectedIds.value = [...next];
}

function selectNone() {
    selectedIds.value = [];
}

async function loadCandidates() {
    const budget = props.budget;
    if (!budget) return;
    localError.value = null;
    try {
        await Promise.all([accountsStore.loadAccounts(), categoriesStore.loadList().catch(() => undefined)]);
        await transactionsStore.loadList({
            from: budget.periodStart,
            to: budget.periodEnd,
            pageSize: TRANSACTION_PAGE_SIZE_MAX,
            force: true
        });
        let guard = 0;
        while (transactionsStore.hasMore && guard++ < 30) {
            await transactionsStore.loadMore();
        }
        selectedIds.value = selectedIds.value.filter((id) => candidates.value.some((item) => item.publicId === id));
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

watch(
    () => props.modelValue,
    (value) => {
        if (!value) return;
        search.value = '';
        selectedIds.value = [];
        localError.value = null;
        void loadCandidates();
    }
);

async function onConfirm() {
    const budget = props.budget;
    const categoryPublicId = budget?.categoryPublicId?.trim();
    if (!budget || !categoryPublicId || !selectedCount.value) return;
    linking.value = true;
    localError.value = null;
    const chosen = candidates.value.filter((item) => selectedIds.value.includes(item.publicId));
    let updatedCount = 0;
    let failure: string | null = null;
    try {
        const nextCategory = isUnlink.value ? '' : categoryPublicId;
        for (const item of chosen) {
            const fields = transactionFormFieldsWithCategory(item, nextCategory);
            if (!fields) continue;
            await transactionsStore.updateTransaction(item.publicId, fields);
            updatedCount += 1;
        }
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        failure = err.status === 404 ? t('transactionsPage.errors.notFound') : getErrorMessage(e);
    } finally {
        // Même en cas d'échec partiel, les mises à jour déjà faites modifient dépensé/restant : on rafraîchit le budget.
        await budgetsStore.fetchBudget(budget.publicId, true).catch(() => undefined);
        if (updatedCount > 0 || !failure) emit('linked');
        if (failure) {
            await loadCandidates();
            // loadCandidates efface l'erreur locale : on réaffiche celle de la mise à jour.
            localError.value = failure;
        } else {
            open.value = false;
        }
        linking.value = false;
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="t(`${i18nPrefix}.title`)"
        :subtitle="t(`${i18nPrefix}.subtitle`, { category: categoryName })"
        :max-width="640"
        :height="720"
        scrollable
        mobile-layout="fullscreen"
        :persistent="linking"
    >
        <AppAlert v-if="localError" type="error" class="mb-4" closable @dismiss="localError = null">
            {{ localError }}
        </AppAlert>

        <label class="su-search su-search--discover mb-3">
            <SearchIcon class="su-search__icon" :size="18" stroke-width="1.8" />
            <input
                v-model="search"
                class="su-search__input"
                type="search"
                :maxlength="TRANSACTION_SEARCH_MAX"
                :placeholder="t(`${i18nPrefix}.searchPlaceholder`)"
                :aria-label="t(`${i18nPrefix}.searchPlaceholder`)"
                autocomplete="off"
            />
        </label>

        <div class="budget-link-tx__toolbar">
            <span>{{ t(`${i18nPrefix}.selected`, { count: selectedCount }, selectedCount) }}</span>
            <div class="d-flex ga-2">
                <button type="button" class="su-btn su-btn--ghost" :disabled="linking || allVisibleSelected" @click="selectAllVisible">
                    {{ t(`${i18nPrefix}.selectAll`) }}
                </button>
                <button type="button" class="su-btn su-btn--ghost" :disabled="linking || !selectedCount" @click="selectNone">
                    {{ t(`${i18nPrefix}.selectNone`) }}
                </button>
            </div>
        </div>

        <AppLoading v-if="transactionsStore.loading && !candidates.length" />
        <p v-else-if="!visibleItems.length" class="budget-link-tx__empty">
            {{ search.trim() ? t(`${i18nPrefix}.emptyFiltered`) : t(`${i18nPrefix}.empty`) }}
        </p>
        <div v-else class="budget-link-tx__list" role="list">
            <button
                v-for="item in visibleItems"
                :key="item.publicId"
                type="button"
                class="budget-link-tx__row"
                :class="{ 'is-selected': isSelected(item.publicId) }"
                role="listitem"
                :disabled="linking"
                @click="toggle(item.publicId, !isSelected(item.publicId))"
            >
                <AppCheckbox
                    :model-value="isSelected(item.publicId)"
                    density="compact"
                    :disabled="linking"
                    :aria-label="item.label"
                    @click.stop
                    @update:model-value="(value) => toggle(item.publicId, !!value)"
                />
                <span class="budget-link-tx__meta">
                    <span class="budget-link-tx__name">{{ item.label }}</span>
                    <span class="budget-link-tx__sub">
                        {{ formatOperationDate(item.operationDate, locale) }} · {{ categoryLabel(item) }}
                    </span>
                </span>
                <span class="budget-link-tx__amount">{{ amountText(item) }}</span>
            </button>
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn" :disabled="linking" @click="close">
                {{ t('common.cancel') }}
            </button>
            <button type="button" class="su-btn su-btn--ink" :disabled="linking || !selectedCount" @click="onConfirm">
                {{ confirmLabel }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.budget-link-tx__toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    margin-bottom: 8px;
    color: var(--gray);
    font-size: 13px;
}

.budget-link-tx__toolbar .su-btn--ghost {
    height: 32px;
    min-height: 32px;
    padding: 0 10px;
    font-size: 13px;
}

.budget-link-tx__empty {
    margin: 0;
    color: var(--gray);
    font-size: 14px;
}

/* lignes sur filets fins ; sélection = fond bleu pâle + filet gauche 2 px */
.budget-link-tx__list {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
}

.budget-link-tx__row {
    appearance: none;
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 52px;
    padding: 8px 8px 8px 4px;
    border: 0;
    border-top: 1px solid var(--line);
    box-shadow: inset 2px 0 0 transparent;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition:
        background 0.15s var(--ease),
        box-shadow 0.15s var(--ease);
}

.budget-link-tx__list > .budget-link-tx__row:first-child {
    border-top: 0;
}

.budget-link-tx__row:hover:not(:disabled) {
    background: var(--soft);
}

.budget-link-tx__row.is-selected {
    background: var(--blue-soft);
    box-shadow: inset 2px 0 0 var(--blue-btn);
}

.budget-link-tx__row:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: -2px;
}

.budget-link-tx__row:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.budget-link-tx__meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1 1 auto;
    gap: 2px;
}

.budget-link-tx__name {
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.budget-link-tx__sub {
    font-size: 13px;
    color: var(--gray);
}

.budget-link-tx__amount {
    flex: 0 0 auto;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}
</style>
