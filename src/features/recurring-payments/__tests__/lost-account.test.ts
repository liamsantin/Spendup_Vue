import { flushPromises, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import type { Account } from '@/features/accounts/types';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import RecurringTemplateFormModal from '@/features/recurring-payments/components/modals/RecurringTemplateFormModal.vue';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import type { RecurringDue, RecurringExpense } from '@/features/recurring-payments/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('@/utils/helpers/fetch-helpers', () => ({
    fetchWrapper: { get: vi.fn().mockResolvedValue({ items: [] }), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

const account = (publicId: string) =>
    ({ publicId, name: publicId, currency: 'CHF', isActive: true, isOwned: true, myRole: 'owner', hiddenFields: [] }) as unknown as Account;

/** Verrous des deux comptes d'un virement permanent dont une échéance est payée. */
async function locks(accountPublicId: string, targetAccountPublicId: string | null) {
    const template = {
        publicId: 'REC',
        name: 'Épargne',
        expenseType: 'virement',
        frequency: 'mensuel',
        plannedAmount: 100,
        currency: 'CHF',
        startDate: '2026-07-01',
        isActive: true,
        accountPublicId,
        targetAccountPublicId,
        tagPublicIds: [],
        files: [],
        upcomingDues: []
    } as unknown as RecurringExpense;
    vi.spyOn(useRecurringPaymentsStore(), 'loadDues').mockResolvedValue([
        { publicId: 'DUE', status: 'payee', transactionPublicId: 'TX' } as RecurringDue
    ]);
    const wrapper = shallowMount(RecurringTemplateFormModal, { props: { modelValue: false, template } });
    await wrapper.setProps({ modelValue: true });
    await flushPromises();
    const { accountLocked, targetLocked } = wrapper.vm as unknown as { accountLocked: boolean; targetLocked: boolean };
    return [accountLocked, targetLocked];
}

describe('récurrence déjà payée qui a perdu un compte', () => {
    beforeEach(() => {
        createTestPinia();
        useAccountsStore().accounts = [account('COURANT'), account('EPARGNE')];
    });

    it('fige les comptes connus et laisse choisir celui qui manque', async () => {
        expect(await locks('COURANT', 'EPARGNE')).toEqual([true, true]);
        expect(await locks('COURANT', null)).toEqual([true, false]);
        expect(await locks('', 'EPARGNE')).toEqual([false, true]);
        expect(await locks('COMPTE-D-UN-AMI', 'EPARGNE')).toEqual([false, true]);
    });
});
