import { flushPromises, mount, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { createTestPinia } from '@/test/pinia';
import RecurringUpcomingTable from '@/features/recurring-payments/components/list/RecurringUpcomingTable.vue';
import RecurringTemplatesDirectory from '@/features/recurring-payments/components/RecurringTemplatesDirectory.vue';
import RecurringTemplateTable from '@/features/recurring-payments/components/list/RecurringTemplateTable.vue';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import type { RecurringExpense, RecurringUpcomingRow } from '@/features/recurring-payments/types';
import { useRecurringTotals } from '@/features/recurring-payments/composables/useRecurringTotals';
import { sortTemplatesBy } from '@/features/recurring-payments/format';
import { recurringCurrentAmount } from '@/features/recurring-payments/price-changes';
import type { Money } from '@/features/exchange-rates';
import { fetchWrapper } from '@/utils/helpers/fetch-helpers';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));
vi.mock('vue-router', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-router')>()),
    useRoute: () => ({ path: '/', params: {}, query: {} }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}));
vi.mock('@/utils/helpers/fetch-helpers', () => ({ fetchWrapper: { get: vi.fn() } }));

const plain = (amount: number, currency: string) => `${currency} ${amount.toFixed(2)}`;

async function label(rows: Money[], part = rows) {
    let totals!: ReturnType<typeof useRecurringTotals>;
    mount(
        defineComponent({
            setup() {
                totals = useRecurringTotals(() => rows);
                return () => h('p');
            }
        })
    );
    await flushPromises();
    return totals.totalLabel(part, plain);
}

const chf = { amount: 100, currency: 'CHF' };
const eur = { amount: 50, currency: 'EUR' };

describe('totaux des récurrences', () => {
    beforeEach(() => {
        createTestPinia();
        vi.mocked(fetchWrapper.get).mockReset();
        vi.mocked(fetchWrapper.get).mockResolvedValue({
            base: 'CHF',
            date: '2026-12-28',
            rates: [{ currency: 'EUR', rate: 0.9, rateDate: '2026-12-28', source: 'ecb' }]
        } as never);
    });

    it('convertit chaque devise au lieu d’additionner 100 CHF et 50 EUR', async () => {
        expect(await label([chf, eur])).toBe('CHF 145.00');
        expect(await label([chf, eur], [eur])).toBe('CHF 45.00');
        expect(await label([eur])).toBe('EUR 50.00');
    });

    it('additionne en francs les échéances d’un jour et les charges de la page Récurrences', async () => {
        const row = (publicId: string, { amount, currency }: Money) => ({
            kind: 'expense',
            templatePublicId: publicId,
            templateName: publicId,
            accountPublicId: 'ACC',
            currency,
            due: { publicId, scheduledAt: '2027-01-05', plannedAmount: amount, status: 'prevue', transactionPublicId: null }
        });
        const upcoming = shallowMount(RecurringUpcomingTable, {
            props: {
                rows: [row('A', chf), row('B', eur)] as unknown as RecurringUpcomingRow[],
                sort: 'dateAsc',
                accountName: () => 'Courant'
            }
        });
        await flushPromises();
        expect(upcoming.find('.upcoming-day__total').text()).toContain('145');

        const store = useRecurringPaymentsStore();
        const charge = (publicId: string, { amount, currency }: Money) => ({
            publicId,
            name: publicId,
            expenseType: 'loyer',
            frequency: 'mensuel',
            plannedAmount: amount,
            currency,
            isActive: true,
            accountPublicId: 'ACC',
            nextDueDate: '2027-01-05'
        });
        vi.spyOn(store, 'loadExpenses').mockResolvedValue(undefined as never);
        store.expenses = [charge('A', chf), charge('B', eur)] as unknown as RecurringExpense[];
        const page = shallowMount(RecurringTemplatesDirectory, {
            props: { kind: 'expense' },
            global: { stubs: { RecurringTemplateTable } }
        });
        await flushPromises();
        expect(page.find('.recurring-aside__fig dd').text()).toContain('145');
        expect(page.find('.recurring-group__total').text()).toContain('145');
    });

    it('garde à part un montant sans cours connu', async () => {
        vi.mocked(fetchWrapper.get).mockRejectedValue(new Error('panne'));
        expect(await label([chf, eur])).toBe('CHF 100.00 · EUR 50.00');
        expect(await label([chf, eur], [eur])).toBe('EUR 50.00');
    });

    it('prend le tarif en vigueur à la prochaine échéance', () => {
        const rent = {
            name: 'Loyer',
            plannedAmount: 1500,
            nextDueDate: '2027-01-01',
            priceChanges: [
                { effectiveFrom: '2026-10-01', amount: 1650 },
                { effectiveFrom: '2027-06-01', amount: 1700 }
            ]
        };
        const other = { name: 'Leasing', plannedAmount: 1600, nextDueDate: '2027-01-01' };
        expect(recurringCurrentAmount(rent)).toBe(1650);
        expect(recurringCurrentAmount(other)).toBe(1600);
        expect(sortTemplatesBy([other, rent], 'amountDesc').map((item) => item.name)).toEqual(['Loyer', 'Leasing']);
    });
});
