import type { ExchangeRates } from '@/features/exchange-rates/types';
import { fetchWrapper } from '@/utils/helpers/fetch-helpers';

export const exchangeRatesApi = {
    /** Cours de chaque devise vers `base`, connus à `date` (400 si elle est dans le futur) ; par défaut, aujourd'hui. */
    get(base: string, date?: string) {
        const params = new URLSearchParams(date ? { base, date } : { base });
        return fetchWrapper.get(`/api/exchange-rates?${params}`) as Promise<ExchangeRates>;
    }
};
