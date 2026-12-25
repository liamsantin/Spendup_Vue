import { effectScope, nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exchangeRatesApi } from '@/features/exchange-rates/api';
import { useExchangeRate, type ExchangeRateQuery } from '@/features/exchange-rates/composables/useExchangeRate';
import type { ExchangeRates } from '@/features/exchange-rates/types';

vi.mock('@/features/exchange-rates/api', () => ({ exchangeRatesApi: { get: vi.fn() } }));

const get = vi.mocked(exchangeRatesApi.get);
const settle = async () => {
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve));
};

function answer(base: string, date = '2026-12-21', rate = 1.08): ExchangeRates {
    return { base, date, rates: [{ currency: 'CHF', rate, rateDate: date, source: 'ecb' }] };
}

describe('cours proposé dans un formulaire', () => {
    beforeEach(() => {
        get.mockReset();
    });

    it('demande les cours dans la devise reçue et suit la date', async () => {
        get.mockImplementation(async (base, date) => answer(base, date, date === '2026-12-18' ? 1.0745 : 1.08));
        const query = ref<ExchangeRateQuery | null>({ from: 'CHF', to: 'EUR', date: '2026-12-18' });
        const scope = effectScope();
        const { rate } = scope.run(() => useExchangeRate(query))!;
        await settle();
        expect(get).toHaveBeenCalledWith('EUR', '2026-12-18');
        expect(rate.value?.rate).toBe(1.0745);

        query.value = { from: 'CHF', to: 'EUR', date: '2026-12-21' };
        await settle();
        expect(rate.value?.rate).toBe(1.08);

        // un jour déjà lu n'est pas redemandé
        query.value = { from: 'CHF', to: 'EUR', date: '2026-12-18' };
        await settle();
        expect(rate.value?.rate).toBe(1.0745);
        expect(get).toHaveBeenCalledTimes(2);
        scope.stop();
    });

    it('ne demande rien sans change et reste muet en cas d’échec, puis réessaie', async () => {
        const query = ref<ExchangeRateQuery | null>(null);
        const scope = effectScope();
        const { rate } = scope.run(() => useExchangeRate(query))!;
        query.value = { from: 'CHF', to: 'CHF', date: '2026-12-18' };
        await settle();
        expect(get).not.toHaveBeenCalled();

        get.mockRejectedValueOnce(new Error('hors ligne'));
        query.value = { from: 'CHF', to: 'EUR', date: '2026-12-18' };
        await settle();
        expect(rate.value).toBeNull();

        get.mockResolvedValueOnce(answer('EUR', '2026-12-18', 1.0745));
        query.value = null;
        await settle();
        query.value = { from: 'CHF', to: 'EUR', date: '2026-12-18' };
        await settle();
        expect(rate.value?.rate).toBe(1.0745);
        scope.stop();
    });

    it('ignore une réponse arrivée après un changement de demande', async () => {
        const slow: { resolve?: (value: ExchangeRates) => void } = {};
        get.mockImplementationOnce(() => new Promise((resolve) => (slow.resolve = resolve)));
        get.mockResolvedValueOnce(answer('EUR', '2026-12-21', 1.08));
        const query = ref<ExchangeRateQuery | null>({ from: 'CHF', to: 'EUR', date: '2026-12-18' });
        const scope = effectScope();
        const { rate } = scope.run(() => useExchangeRate(query))!;
        query.value = { from: 'CHF', to: 'EUR', date: '2026-12-21' };
        await settle();
        slow.resolve?.(answer('EUR', '2026-12-18', 9));
        await settle();
        expect(rate.value?.rate).toBe(1.08);
        scope.stop();
    });
});
