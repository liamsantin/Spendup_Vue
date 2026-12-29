import { computed } from 'vue';
import { useConvertedTotal, type Money } from '@/features/exchange-rates';
import { convertedTotal } from '@/features/exchange-rates/convert';
import { userCurrency } from '@/features/user-settings/display-preferences';

/**
 * Totaux de récurrences dans une seule devise, celle des réglages si une ligne l'utilise, sinon celle de la première. Les
 * autres y sont converties au cours du jour ; sans cours connu, leur montant suit le total au lieu d'y être additionné.
 */
export function useRecurringTotals(rows: () => readonly Money[]) {
    const currency = computed(() => {
        const preferred = userCurrency();
        const all = rows();
        return all.some((row) => row.currency === preferred) ? preferred : (all[0]?.currency ?? preferred);
    });
    const { result, rates } = useConvertedTotal(currency, rows);

    const totalOf = (part: readonly Money[]) => convertedTotal(currency.value, part, rates.value);

    function totalLabel(part: readonly Money[], format: (amount: number, currency: string) => string): string {
        const { total, missing } = totalOf(part);
        const counted = missing.length < new Set(part.map((row) => row.currency)).size;
        const sums = counted || !missing.length ? [{ amount: total, currency: currency.value }, ...missing] : missing;
        return sums.map((sum) => format(sum.amount, sum.currency)).join(' · ');
    }

    return { currency, usedRates: computed(() => result.value.rates), totalOf, totalLabel };
}
