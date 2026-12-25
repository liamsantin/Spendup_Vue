<script setup lang="ts">
/** Sous un total de soldes : cours des autres devises qu'il comprend, et montants laissés de côté faute de cours connu. */
defineOptions({ name: 'ConvertedTotalNote' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatAccountBalance } from '@/features/accounts/format';
import type { Currency } from '@/features/accounts/types';
import { useExchangeRateText } from '@/features/exchange-rates/composables/useExchangeRateText';
import type { ExchangeRate, Money } from '@/features/exchange-rates/types';

const props = withDefaults(
    defineProps<{
        rates: readonly ExchangeRate[];
        /** Devise du total. */
        currency: string;
        /** Montants absents du total, par devise. */
        missing?: readonly Money[];
        /** Phrase de l'écran sur ce qui est absent du total, quand seul le nombre est connu. */
        uncounted?: string | null;
    }>(),
    { missing: () => [], uncounted: null }
);

const { t } = useI18n();
const { converted } = useExchangeRateText();

const uncountedText = computed(() => {
    if (!props.missing.length) return props.uncounted;
    const list = props.missing.map((row) => formatAccountBalance(row.amount, row.currency as Currency)).join(' · ');
    return t('exchangeRates.notCounted', { list });
});
</script>

<template>
    <div v-if="rates.length || uncountedText">
        <p v-for="rate in rates" :key="rate.currency" class="su-fig__note">{{ converted(rate, currency) }}</p>
        <p v-if="uncountedText" class="su-fig__note">{{ uncountedText }}</p>
    </div>
</template>
