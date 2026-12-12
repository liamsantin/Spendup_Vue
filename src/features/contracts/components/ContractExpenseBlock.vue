<script setup lang="ts">
/** Sur la fiche d'une charge récurrente : son contrat (dernier jour pour résilier) ou un lien pour en créer un. */
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatCalendarDate } from '@/features/contracts/format';
import { CONTRACTS_PATH, contractDetailPath } from '@/features/contracts/paths';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';

const props = defineProps<{ expensePublicId: string }>();
const { t, locale } = useI18n();
const store = useContractsStore();

onMounted(() => void store.loadList().catch(() => undefined));

const contract = computed(() => store.findForExpense(props.expensePublicId));
const line = computed(() => {
    const c = contract.value;
    if (!c) return null;
    if (c.cancellationEffectiveOn)
        return t('contractsPage.expenseBlock.endsOn', { date: formatCalendarDate(c.cancellationEffectiveOn, locale.value) });
    if (c.cancellationDeadline)
        return t('contractsPage.expenseBlock.deadline', { date: formatCalendarDate(c.cancellationDeadline, locale.value) });
    return t(`contractsPage.statuses.${c.status}`);
});
</script>

<template>
    <div v-if="store.initialized" class="contract-expense-block" data-test="contract-expense-block">
        <template v-if="contract">
            <span class="contract-expense-block__label">{{ t('contractsPage.expenseBlock.label') }}</span>
            <RouterLink :to="contractDetailPath(contract.publicId)" class="su-link">{{ contract.name }}</RouterLink>
            <span class="contract-expense-block__line">{{ line }}</span>
        </template>
        <RouterLink v-else :to="{ path: CONTRACTS_PATH, query: { charge: expensePublicId } }" class="su-link">
            {{ t('contractsPage.expenseBlock.create') }}
        </RouterLink>
    </div>
</template>

<style scoped>
.contract-expense-block {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 12px;
    font-size: 14px;
}

.contract-expense-block__label,
.contract-expense-block__line {
    color: var(--gray);
    font-size: 13px;
}
</style>
