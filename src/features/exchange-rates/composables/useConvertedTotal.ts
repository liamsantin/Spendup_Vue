import { computed, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { exchangeRatesApi } from '@/features/exchange-rates/api';
import { convertedTotal } from '@/features/exchange-rates/convert';
import type { ExchangeRate, Money } from '@/features/exchange-rates/types';

/**
 * Total de soldes affichés, au cours du jour. Les cours ne sont lus que si une autre devise est en jeu : `pending` tant qu'ils
 * n'ont pas répondu. Après un échec, les autres devises restent hors du total, dans `missing`.
 */
export function useConvertedTotal(target: MaybeRefOrGetter<string>, rows: MaybeRefOrGetter<readonly Money[]>) {
    const known = shallowRef<{ base: string; rates: ExchangeRate[] } | null>(null);
    const base = computed(() => {
        const wanted = toValue(target);
        return toValue(rows).some((row) => row.currency !== wanted) ? wanted : null;
    });

    watch(
        base,
        async (wanted) => {
            if (!wanted || known.value?.base === wanted) return;
            const rates = await exchangeRatesApi.get(wanted).then(
                (result) => result.rates,
                () => []
            );
            if (base.value === wanted) known.value = { base: wanted, rates };
        },
        { immediate: true }
    );

    const rates = computed(() => (known.value?.base === toValue(target) ? known.value.rates : []));
    const pending = computed(() => base.value !== null && known.value?.base !== base.value);
    const result = computed(() => convertedTotal(toValue(target), toValue(rows), rates.value));

    return { result, rates, pending };
}
