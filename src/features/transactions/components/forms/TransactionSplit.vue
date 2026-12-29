<script setup lang="ts">
/**
 * Ventilation d'une dépense sur plusieurs catégories (« courses + pharmacie »). Chaque part compte dans sa catégorie pour
 * « Mon mois », les budgets et les prévisions ; la transaction garde la catégorie de la plus grosse part. Le geste est
 * enregistré tout de suite, à part du formulaire. Changer ensuite le montant ou la catégorie retire la ventilation.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { PlusIcon, TrashIcon } from 'vue-tabler-icons';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { AppError } from '@/utils/errors/app-error';
import { categorySelectItems } from '@/features/categories/payload';
import { categoriesInScope, filterCategoryTreeByType } from '@/features/categories/format';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import {
    SPLIT_MAX_PARTS,
    SPLIT_NOTE_MAX,
    buildSplitPayload,
    draftRows,
    splitRemaining,
    type SplitDraftRow,
    type TransactionSplitResult
} from '@/features/transactions/split';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';
import type { Transaction } from '@/features/transactions/types';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{
    transaction: Transaction;
    disabled?: boolean;
    /** Opération d'un compte commun : parts dans les catégories du foyer. */
    family?: boolean;
    /** Lignes lues sur un ticket joint (catégories à choisir) : proposées comme ventilation de départ. */
    proposedRows?: SplitDraftRow[];
}>();

const emit = defineEmits<{
    changed: [result: TransactionSplitResult];
}>();

const { t, n } = useI18n();
const categoriesStore = useCategoriesStore();
const store = useTransactionsStore();

const editing = ref(false);
const rows = ref<SplitDraftRow[]>([]);
const error = ref<string | null>(null);
const errorRow = ref<number | null>(null);

const total = computed(() => Math.abs(props.transaction.amount ?? 0));
const splits = computed(() => props.transaction.splits ?? []);
const busy = computed(() => props.disabled || store.acting);
const remaining = computed(() => splitRemaining(total.value, rows.value));

const categoryItems = computed(() =>
    categorySelectItems(filterCategoryTreeByType(categoriesInScope(categoriesStore.tree, props.family), 'depense'), {
        noneTitle: t('transactionsPage.split.pickCategory')
    })
);

function money(value: number): string {
    return `${props.transaction.currency} ${n(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function categoryName(publicId: string): string {
    return categoriesStore.findByPublicId(publicId)?.name ?? t('transactionsPage.split.unknownCategory');
}

function startEdit() {
    rows.value = draftRows(splits.value, props.transaction.categoryPublicId);
    error.value = null;
    errorRow.value = null;
    editing.value = true;
}

/** Ouvre la ventilation avec les lignes du ticket. */
function startFromReceipt() {
    rows.value = (props.proposedRows ?? []).map((row) => ({ ...row }));
    error.value = null;
    errorRow.value = null;
    editing.value = true;
}

function addRow() {
    if (rows.value.length >= SPLIT_MAX_PARTS) return;
    rows.value.push({ categoryPublicId: '', amount: remaining.value > 0 ? remaining.value.toFixed(2) : '', note: '' });
}

/** Met le reste à répartir dans cette ligne (en plus de ce qu'elle porte déjà). */
function fillRemaining(index: number) {
    const row = rows.value[index];
    if (!row || remaining.value === 0) return;
    const current = Number((row.amount || '0').replace(/['’\s]/g, '').replace(',', '.')) || 0;
    const next = Math.round((current + remaining.value) * 100) / 100;
    row.amount = next > 0 ? next.toFixed(2) : '';
}

async function save() {
    error.value = null;
    errorRow.value = null;
    const built = buildSplitPayload(total.value, rows.value);
    if (!built.ok) {
        error.value = t(`transactionsPage.split.errors.${built.code}`, { max: SPLIT_MAX_PARTS, note: SPLIT_NOTE_MAX });
        errorRow.value = built.row ?? null;
        return;
    }
    await run(built.payload);
}

async function run(payload: Parameters<typeof store.setTransactionSplit>[1]) {
    try {
        const result = await store.setTransactionSplit(props.transaction.publicId, payload);
        editing.value = false;
        emit('changed', result);
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        error.value = err.status === 404 ? t('transactionsPage.errors.notFound') : err.message;
    }
}

watch(
    () => props.transaction.publicId,
    () => {
        editing.value = false;
        error.value = null;
    }
);
</script>

<template>
    <section class="tx-split" :aria-label="t('transactionsPage.split.title')" data-test="tx-split">
        <span class="tx-split__title">{{ t('transactionsPage.split.title') }}</span>

        <template v-if="!editing">
            <template v-if="splits.length">
                <ul class="tx-split__parts" data-test="tx-split-parts">
                    <li v-for="(part, index) in splits" :key="index">
                        <span class="tx-split__name">{{ categoryName(part.categoryPublicId) }}</span>
                        <span v-if="part.note" class="tx-split__note">{{ part.note }}</span>
                        <span class="tx-split__amount">{{ money(part.amount) }}</span>
                    </li>
                </ul>
                <p class="tx-split__hint">{{ t('transactionsPage.split.keptHint') }}</p>
                <div class="tx-split__actions">
                    <button type="button" class="su-btn su-btn--ghost su-btn--sm" :disabled="busy" @click="startEdit">
                        {{ t('transactionsPage.split.edit') }}
                    </button>
                    <button
                        type="button"
                        class="su-btn su-btn--ghost su-btn--sm"
                        :disabled="busy"
                        data-test="tx-split-clear"
                        @click="run(null)"
                    >
                        {{ t('transactionsPage.split.clear') }}
                    </button>
                </div>
            </template>
            <template v-else>
                <p class="tx-split__hint">{{ t('transactionsPage.split.intro') }}</p>
                <div>
                    <button
                        type="button"
                        class="su-btn su-btn--ghost su-btn--sm"
                        :disabled="busy"
                        data-test="tx-split-start"
                        @click="startEdit"
                    >
                        {{ t('transactionsPage.split.start') }}
                    </button>
                    <button
                        v-if="proposedRows?.length"
                        type="button"
                        class="su-btn su-btn--ghost su-btn--sm"
                        :disabled="busy"
                        data-test="tx-split-from-receipt"
                        @click="startFromReceipt"
                    >
                        {{ t('transactionsPage.split.fromReceipt', { count: proposedRows.length }) }}
                    </button>
                </div>
            </template>
        </template>

        <template v-else>
            <div v-for="(row, index) in rows" :key="index" class="tx-split__row" :class="{ 'is-invalid': errorRow === index }">
                <AppSelect
                    v-model="row.categoryPublicId"
                    class="tx-split__category"
                    :items="categoryItems"
                    :label="t('transactionsPage.split.category')"
                    float-label
                    hide-details
                    searchable
                />
                <AppTextField
                    v-model="row.amount"
                    class="tx-split__value"
                    :label="t('transactionsPage.split.amount')"
                    color="primary"
                    variant="outlined"
                    inputmode="decimal"
                    autocomplete="off"
                    hide-details
                />
                <AppTextField
                    v-model="row.note"
                    class="tx-split__memo"
                    :label="t('transactionsPage.split.note')"
                    color="primary"
                    variant="outlined"
                    autocomplete="off"
                    :maxlength="SPLIT_NOTE_MAX"
                    hide-details
                />
                <div class="tx-split__row-actions">
                    <button
                        v-if="remaining !== 0"
                        type="button"
                        class="su-btn su-btn--ghost su-btn--sm"
                        :disabled="busy"
                        @click="fillRemaining(index)"
                    >
                        {{ t('transactionsPage.split.fill') }}
                    </button>
                    <button
                        type="button"
                        class="su-orb su-orb--danger"
                        :disabled="busy || rows.length <= 2"
                        :aria-label="t('transactionsPage.split.removePart')"
                        @click="rows.splice(index, 1)"
                    >
                        <TrashIcon :size="16" stroke-width="1.6" />
                    </button>
                </div>
            </div>

            <p class="tx-split__remaining" :class="{ 'is-off': remaining !== 0 }" data-test="tx-split-remaining">
                {{
                    remaining === 0
                        ? t('transactionsPage.split.balanced')
                        : t('transactionsPage.split.remaining', { amount: money(remaining) })
                }}
            </p>
            <p v-if="error" class="tx-split__error" role="alert">{{ error }}</p>

            <div class="tx-split__actions">
                <button
                    type="button"
                    class="su-btn su-btn--ghost su-btn--sm"
                    :disabled="busy || rows.length >= SPLIT_MAX_PARTS"
                    @click="addRow"
                >
                    <PlusIcon :size="16" stroke-width="1.6" />
                    {{ t('transactionsPage.split.addPart') }}
                </button>
                <span class="tx-split__spacer" />
                <button type="button" class="su-btn su-btn--ghost su-btn--sm" :disabled="busy" @click="editing = false">
                    {{ t('common.cancel') }}
                </button>
                <button type="button" class="su-btn su-btn--ink su-btn--sm" :disabled="busy" data-test="tx-split-save" @click="save">
                    {{ t('transactionsPage.split.save') }}
                </button>
            </div>
        </template>

        <p v-if="error && !editing" class="tx-split__error" role="alert">{{ error }}</p>
    </section>
</template>

<style scoped>
.tx-split {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
}

.tx-split__title {
    font-size: 14px;
    color: var(--ink);
}

.tx-split__hint {
    margin: 0;
    font-size: 13px;
    color: var(--gray);
}

.tx-split__parts {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 14px;
}

.tx-split__parts li {
    display: flex;
    gap: 8px;
    align-items: baseline;
}

.tx-split__name {
    color: var(--ink);
}

.tx-split__note {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    color: var(--gray);
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.tx-split__amount {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
}

.tx-split__row {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 2fr) auto;
    gap: 8px;
    align-items: center;
    padding: 4px;
    border-radius: 8px;
}

.tx-split__row.is-invalid {
    outline: 1px solid var(--danger);
}

.tx-split__row-actions {
    display: flex;
    gap: 4px;
    align-items: center;
}

.tx-split__remaining {
    margin: 0;
    font-size: 13px;
    color: var(--gray);
    font-variant-numeric: tabular-nums;
}

.tx-split__remaining.is-off {
    color: var(--ink);
    font-weight: 600;
}

.tx-split__error {
    margin: 0;
    font-size: 13px;
    color: var(--danger);
}

.tx-split__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
}

.tx-split__spacer {
    flex: 1 1 auto;
}

@media (max-width: 600px) {
    .tx-split__row {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }

    .tx-split__category,
    .tx-split__memo {
        grid-column: 1 / -1;
    }
}
</style>
