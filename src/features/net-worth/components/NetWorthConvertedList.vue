<script setup lang="ts">
/** Devises converties dans un total de patrimoine : montant d'origine, contre-valeur, cours, jour du cours et source. */
defineOptions({ name: 'NetWorthConvertedList' });

import { useI18n } from 'vue-i18n';
import { useExchangeRateText } from '@/features/exchange-rates';
import { elementCountsText, formatNetWorthAmount } from '@/features/net-worth/format';
import type { NetWorthConverted } from '@/features/net-worth/types';

defineProps<{
    rows: NetWorthConverted[];
    /** Devise du total. */
    currency: string;
}>();

const { t, locale } = useI18n();
const { quote, origin } = useExchangeRateText();

function money(amount: number, currency: string): string {
    return formatNetWorthAmount(amount, currency, locale.value);
}
</script>

<template>
    <div class="nw-converted">
        <p class="nw-converted__title">{{ t('netWorthPage.converted.title') }}</p>
        <ul class="nw-converted__list">
            <li v-for="row in rows" :key="row.currency" class="su-kv nw-converted__row">
                <span>
                    {{ money(row.amount, row.currency) }} · {{ elementCountsText(row, t) }}
                    <small>{{ quote(row.currency, currency, row.rate) }} · {{ origin(row.rateDate, row.source) }}</small>
                </span>
                <span>{{ money(row.convertedAmount, currency) }}</span>
            </li>
        </ul>
    </div>
</template>

<style scoped>
.nw-converted__title {
    margin: 0 0 4px;
    color: var(--gray);
    font-size: 13px;
}

.nw-converted__list {
    margin: 0;
    padding: 0;
    list-style: none;
}

.nw-converted__row small {
    display: block;
    color: var(--gray);
    font-size: 13px;
}

.nw-converted__row > :last-child {
    flex: none;
    white-space: nowrap;
}
</style>
