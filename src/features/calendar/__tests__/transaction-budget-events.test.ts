import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    transactionBudgetEvents: vi.fn(),
    attachBudgetTransaction: vi.fn(),
    detachBudgetTransaction: vi.fn()
}));

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({
        t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key),
        locale: { value: 'fr' }
    })
}));

import TransactionBudgetEvents from '@/features/calendar/components/TransactionBudgetEvents.vue';

const trip = { eventPublicId: 'EVT', title: 'Vacances', from: '2026-08-01', to: '2026-08-10', currency: 'CHF', attached: false };

describe('TransactionBudgetEvents', () => {
    beforeEach(() => vi.clearAllMocks());

    it('reste masquée sans événement à budget', async () => {
        api.transactionBudgetEvents.mockResolvedValue({ items: [] });
        const wrapper = mount(TransactionBudgetEvents, { props: { transactionPublicId: 'T1' } });
        await flushPromises();
        expect(api.transactionBudgetEvents).toHaveBeenCalledWith('T1');
        expect(wrapper.find('[data-test="tx-budget-events"]').exists()).toBe(false);
    });

    it('rattache puis détache la dépense, avec le poste reçu', async () => {
        api.transactionBudgetEvents
            .mockResolvedValueOnce({ items: [trip] })
            .mockResolvedValueOnce({ items: [{ ...trip, attached: true, linePublicId: 'L1', lineLabel: 'Logement' }] })
            .mockResolvedValueOnce({ items: [trip] });
        api.attachBudgetTransaction.mockResolvedValue({});
        api.detachBudgetTransaction.mockResolvedValue({});
        const wrapper = mount(TransactionBudgetEvents, { props: { transactionPublicId: 'T1' } });
        await flushPromises();

        expect(wrapper.text()).toContain('Vacances');
        await wrapper.find('button').trigger('click');
        await flushPromises();
        expect(api.attachBudgetTransaction).toHaveBeenCalledWith('EVT', 'T1');
        expect(wrapper.text()).toContain('calendarPage.budget.txBudget.inLine:{"line":"Logement"}');

        await wrapper.find('button').trigger('click');
        await flushPromises();
        expect(api.detachBudgetTransaction).toHaveBeenCalledWith('EVT', 'T1');
        expect(wrapper.find('button').text()).toBe('calendarPage.budget.txBudget.attach');
    });

    it('signale un échec sans masquer la liste', async () => {
        api.transactionBudgetEvents.mockResolvedValue({ items: [trip] });
        api.attachBudgetTransaction.mockRejectedValue(new Error('x'));
        const wrapper = mount(TransactionBudgetEvents, { props: { transactionPublicId: 'T1' } });
        await flushPromises();
        await wrapper.find('button').trigger('click');
        await flushPromises();
        expect(wrapper.text()).toContain('calendarPage.budget.txBudget.failed');
        expect(wrapper.text()).toContain('Vacances');
    });
});
