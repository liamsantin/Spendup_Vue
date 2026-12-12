<script setup lang="ts">
/**
 * Reprise de l'existant (phase 5) : un contrat proposé par charge d'assurance, d'abonnement, de loyer, de leasing ou de
 * crédit sans contrat. Rien n'est coché d'office ; les contrats cochés sont créés ensemble, à compléter ensuite (préavis).
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppCheckbox from '@/components/shared/checkbox/AppCheckbox.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { formatPlannedAmount } from '@/features/recurring-payments/format';
import { formatCalendarDate } from '@/features/contracts/format';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';
import type { Contract, ContractSuggestion } from '@/features/contracts/types';

const props = defineProps<{ modelValue: boolean; suggestions: ContractSuggestion[] }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; created: [contracts: Contract[]] }>();

const { t, te, locale } = useI18n();
const store = useContractsStore();
const error = ref<string | null>(null);
const selected = ref<Set<string>>(new Set());

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => {
        if (!value) {
            selected.value = new Set();
            error.value = null;
        }
        emit('update:modelValue', value);
    }
});
const allSelected = computed(() => props.suggestions.length > 0 && selected.value.size === props.suggestions.length);
const someSelected = computed(() => selected.value.size > 0 && !allSelected.value);

function toggle(id: string, value: boolean | null) {
    const next = new Set(selected.value);
    if (value) next.add(id);
    else next.delete(id);
    selected.value = next;
}

function toggleAll(value: boolean | null) {
    selected.value = value ? new Set(props.suggestions.map((s) => s.recurringExpensePublicId)) : new Set();
}

function amountOf(s: ContractSuggestion): string {
    const key = `recurrencesPage.expenseFrequencies.${s.frequency}`;
    const amount = formatPlannedAmount(s.amount, s.currency, locale.value);
    return te(key) ? `${amount} · ${t(key)}` : amount;
}

function takenOver(s: ContractSuggestion): string {
    const parts: string[] = [];
    if (s.contractNumber) parts.push(t('contractsPage.suggestions.policy', { number: s.contractNumber }));
    if (s.endDate) parts.push(t('contractsPage.suggestions.termEnd', { date: formatCalendarDate(s.endDate, locale.value) }));
    return parts.join(' · ');
}

async function onCreate() {
    if (!selected.value.size) return;
    error.value = null;
    try {
        const created = await store.createFromExpenses([...selected.value]);
        emit('created', created);
        open.value = false;
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase v-model="open" :title="t('contractsPage.suggestions.title')" :max-width="600">
        <AppAlert v-if="error" type="error" class="mb-4" closable @dismiss="error = null">{{ error }}</AppAlert>
        <p class="contract-suggestions__intro">{{ t('contractsPage.suggestions.intro') }}</p>
        <div v-if="suggestions.length > 1" class="contract-suggestions__all">
            <AppCheckbox
                :model-value="allSelected"
                :indeterminate="someSelected"
                :label="t('contractsPage.suggestions.selectAll')"
                data-test="contract-suggestions-all"
                @update:model-value="toggleAll"
            />
        </div>
        <ul class="contract-suggestions__list">
            <li v-for="s in suggestions" :key="s.recurringExpensePublicId" class="contract-suggestions__row">
                <AppCheckbox
                    :model-value="selected.has(s.recurringExpensePublicId)"
                    :aria-label="s.name"
                    :data-test="`contract-suggestion-${s.recurringExpensePublicId}`"
                    @update:model-value="toggle(s.recurringExpensePublicId, $event)"
                />
                <div class="contract-suggestions__text">
                    <p class="contract-suggestions__name">
                        {{ s.name }}
                        <span v-if="s.isFamily" class="contract-suggestions__badge">{{ t('contractsPage.family') }}</span>
                    </p>
                    <p class="contract-suggestions__meta">
                        {{ [t(`contractsPage.types.${s.type}`), s.tierName, amountOf(s)].filter(Boolean).join(' · ') }}
                    </p>
                    <p v-if="takenOver(s)" class="contract-suggestions__meta">{{ takenOver(s) }}</p>
                </div>
            </li>
        </ul>
        <p class="contract-suggestions__hint">{{ t('contractsPage.suggestions.hint') }}</p>
        <template #footer="{ close }">
            <button type="button" class="su-btn" :disabled="store.acting" @click="close">{{ t('common.cancel') }}</button>
            <button
                type="button"
                class="su-btn su-btn--ink"
                :disabled="store.acting || !selected.size"
                data-test="contract-suggestions-create"
                @click="onCreate"
            >
                {{ t('contractsPage.suggestions.create', { count: selected.size }, selected.size) }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.contract-suggestions__intro,
.contract-suggestions__hint {
    margin: 0 0 16px;
    color: var(--gray);
    font-size: 14px;
}

.contract-suggestions__hint {
    margin: 16px 0 0;
    font-size: 13px;
}

.contract-suggestions__all {
    padding-bottom: 8px;
    border-bottom: 1px solid var(--line);
}

.contract-suggestions__list {
    margin: 0;
    padding: 0;
    list-style: none;
}

.contract-suggestions__row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
}

.contract-suggestions__text {
    min-width: 0;
    padding-top: 8px;
}

.contract-suggestions__name {
    margin: 0;
    font-size: 15px;
    color: var(--ink);
}

.contract-suggestions__badge {
    margin-left: 6px;
    font-size: 12px;
    color: var(--gray);
}

.contract-suggestions__meta {
    margin: 2px 0 0;
    font-size: 13px;
    color: var(--gray);
}
</style>
