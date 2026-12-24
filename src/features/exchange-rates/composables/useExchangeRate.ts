import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { exchangeRatesApi } from '@/features/exchange-rates/api';
import { findRate } from '@/features/exchange-rates/convert';
import type { ExchangeRate, ExchangeRates } from '@/features/exchange-rates/types';

export type ExchangeRateQuery = {
    /** Devise à convertir. */
    from: string;
    /** Devise d'arrivée. */
    to: string;
    /** Jour voulu (`yyyy-MM-dd`), jamais dans le futur. */
    date: string;
};

/**
 * Cours d'une devise vers une autre à une date, relu quand la demande change ; `null` tant qu'il n'est pas connu.
 * Un échec reste muet : le cours est une aide à la saisie, le virement se fait aussi sans lui.
 */
export function useExchangeRate(query: MaybeRefOrGetter<ExchangeRateQuery | null>) {
    const rate = ref<ExchangeRate | null>(null);
    /** Réponses déjà reçues par ce composant, par base et par jour. */
    const known = new Map<string, Promise<ExchangeRates>>();
    const key = computed(() => {
        const wanted = toValue(query);
        return wanted && wanted.from !== wanted.to && wanted.date ? `${wanted.from}|${wanted.to}|${wanted.date}` : null;
    });

    function load(base: string, date: string): Promise<ExchangeRates> {
        const id = `${base}|${date}`;
        const current = known.get(id);
        if (current) return current;
        const request = exchangeRatesApi.get(base, date);
        known.set(id, request);
        request.catch(() => known.delete(id));
        return request;
    }

    watch(
        key,
        async (wanted) => {
            rate.value = null;
            if (!wanted) return;
            const [from, to, date] = wanted.split('|') as [string, string, string];
            try {
                const rates = await load(to, date);
                if (key.value === wanted) rate.value = findRate(rates, from);
            } catch {
                // sans cours, la personne saisit le montant de son relevé
            }
        },
        { immediate: true }
    );

    return { rate };
}
