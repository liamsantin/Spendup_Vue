<script setup lang="ts">
/** Ce que dit le relevé camt : son compte, ses soldes d’ouverture et de clôture. Un avis (`camt.054`) n’a pas de solde. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatOperationDate } from '@/features/transactions/format';
import { formatImportAmount } from '@/features/imports/format';
import type { ImportStatement } from '@/features/imports/types';

const props = defineProps<{
    statement: ImportStatement;
    currency: string | null;
}>();

const { t, locale } = useI18n();

const facts = computed(() => {
    const { accountIbanEnding, openingDate, openingBalance, closingDate, closingBalance } = props.statement;
    const list: { label: string; value: string }[] = [];
    if (accountIbanEnding) list.push({ label: t('importsPage.statement.account'), value: accountIbanEnding });
    if (openingDate && openingBalance != null) {
        list.push({
            label: t('importsPage.statement.opening', { date: formatOperationDate(openingDate, locale.value) }),
            value: formatImportAmount(openingBalance, props.currency, locale.value)
        });
    }
    if (closingDate && closingBalance != null) {
        list.push({
            label: t('importsPage.statement.closing', { date: formatOperationDate(closingDate, locale.value) }),
            value: formatImportAmount(closingBalance, props.currency, locale.value)
        });
    }
    return list;
});
</script>

<template>
    <div class="import-statement">
        <dl v-if="facts.length" class="import-statement__facts">
            <div v-for="fact in facts" :key="fact.label">
                <dt>{{ fact.label }}</dt>
                <dd>{{ fact.value }}</dd>
            </div>
        </dl>
        <p v-if="statement.closingBalance == null" class="import-statement__note">{{ t('importsPage.statement.noBalance') }}</p>
    </div>
</template>

<style scoped>
/* Relevé : libellés gris et valeurs 700 côte à côte, à la ligne sur mobile, filet fin dessous. */
.import-statement {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 32px;
    margin-bottom: 12px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--line);
}

.import-statement__facts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 32px;
    margin: 0;
}

.import-statement__facts > div {
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
}

.import-statement__facts dt,
.import-statement__note {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.import-statement__facts dd {
    margin: 0;
    font-size: 13px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}
</style>
