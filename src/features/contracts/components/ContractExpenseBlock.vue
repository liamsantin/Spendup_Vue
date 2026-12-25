<script setup lang="ts">
/** Sur la fiche d'une charge ou d'un revenu récurrent : son contrat (dernier jour pour résilier) ou un lien pour en créer un. */
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatCalendarDate } from '@/features/contracts/format';
import { CONTRACTS_PATH, contractDetailPath } from '@/features/contracts/paths';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';

const props = defineProps<{ expensePublicId?: string; incomePublicId?: string }>();
const { t, locale } = useI18n();
const store = useContractsStore();

onMounted(() => void store.loadList().catch(() => undefined));

const contract = computed(() =>
    props.incomePublicId ? store.findForIncome(props.incomePublicId) : store.findForExpense(props.expensePublicId)
);
/** `?charge=` ou `?revenu=` : création préremplie sur la page des contrats. */
const createQuery = computed(() => (props.incomePublicId ? { revenu: props.incomePublicId } : { charge: props.expensePublicId ?? '' }));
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
        <RouterLink v-else :to="{ path: CONTRACTS_PATH, query: createQuery }" class="su-link">
            {{ incomePublicId ? t('contractsPage.expenseBlock.createIncome') : t('contractsPage.expenseBlock.create') }}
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

/* un lien d’une phrase entière passe à la ligne au lieu de sortir de l’écran d’un téléphone */
.contract-expense-block .su-link {
    white-space: normal;
}

.contract-expense-block__label,
.contract-expense-block__line {
    color: var(--gray);
    font-size: 13px;
}
</style>
