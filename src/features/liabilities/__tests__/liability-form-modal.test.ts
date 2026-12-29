import { flushPromises, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import LiabilityFormModal from '@/features/liabilities/components/modals/LiabilityFormModal.vue';
import type { Liability } from '@/features/liabilities/types';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import type { RecurringExpense } from '@/features/recurring-payments/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('@/utils/helpers/fetch-helpers', () => ({
    fetchWrapper: { get: vi.fn().mockResolvedValue({ items: [] }), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

const expense = (publicId: string, currency: string, isActive = true) =>
    ({ publicId, name: publicId, expenseType: 'credit', plannedAmount: 100, currency, isActive }) as unknown as RecurringExpense;

type FormVm = {
    form: { currency: string; recurringExpensePublicId: string };
    expenseItems: { value: string }[];
};

async function openModal(liability: Liability | null) {
    const wrapper = shallowMount(LiabilityFormModal, { props: { modelValue: false, liability } });
    await wrapper.setProps({ modelValue: true });
    await flushPromises();
    return wrapper.vm as unknown as FormVm;
}

const offered = (vm: FormVm) => vm.expenseItems.map((item) => item.value).filter(Boolean);

describe('charge récurrente d’un passif', () => {
    beforeEach(() => {
        createTestPinia();
        const recurring = useRecurringPaymentsStore();
        recurring.expenses = [expense('CHF1', 'CHF'), expense('EUR1', 'EUR'), expense('OLD', 'CHF', false)];
        recurring.initializedExpenses = true;
    });

    it('n’est proposée que dans la devise du passif, et vidée quand la devise change', async () => {
        const vm = await openModal(null);
        expect(offered(vm)).toEqual(['CHF1']);

        vm.form.recurringExpensePublicId = 'CHF1';
        vm.form.currency = 'EUR';
        await flushPromises();
        expect(offered(vm)).toEqual(['EUR1']);
        expect(vm.form.recurringExpensePublicId).toBe('');
    });

    it('garde celle déjà liée, même arrêtée', async () => {
        const vm = await openModal({
            publicId: 'L1',
            name: 'Crédit',
            type: 'credit',
            initialAmount: 1000,
            remainingAmount: 500,
            currency: 'CHF',
            interestRate: 1.125,
            recurringExpensePublicId: 'OLD'
        } as unknown as Liability);
        expect(offered(vm)).toEqual(['CHF1', 'OLD']);
        expect(vm.form.recurringExpensePublicId).toBe('OLD');
    });
});
