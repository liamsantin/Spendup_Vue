import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { flatDialogs } from '@/test/flat-dialogs';
import { createTestPinia } from '@/test/pinia';
import { AppError } from '@/utils/errors/app-error';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock('@/utils/helpers/fetch-helpers', () => ({ fetchWrapper: http }));

import PeriodUnlockModal from '@/features/accounts/components/modals/PeriodUnlockModal.vue';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Account } from '@/features/accounts/types';
import RecurringDueConfirmModal from '@/features/recurring-payments/components/modals/RecurringDueConfirmModal.vue';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import type { RecurringDue, RecurringExpense } from '@/features/recurring-payments/types';

const due = { publicId: 'DUE1', plannedAmount: 90, notes: null, status: 'planifiee' } as unknown as RecurringDue;
const account = { publicId: 'ACC1', name: 'Compte courant', myRole: 'owner', isActive: true } as Account;
const period = { accountPublicId: 'ACC1', balanceSnapshotPublicId: 'SNAP1', from: '2026-11-01', to: '2026-11-30' };

async function confirmDue() {
    useAccountsStore().accounts = [account];
    useRecurringPaymentsStore().expenses = [{ publicId: 'REC1', accountPublicId: 'ACC1' } as RecurringExpense];
    const wrapper = mount(RecurringDueConfirmModal, {
        props: { modelValue: false, kind: 'expense', templatePublicId: 'REC1', accountPublicId: 'ACC1', due },
        global: { plugins: [i18n], stubs: { ...flatDialogs, PaymentMethodFormModal: true, AppDatePicker: true } }
    });
    await wrapper.setProps({ modelValue: true });
    await flushPromises();
    await wrapper.find('.su-btn--ink').trigger('click');
    await flushPromises();
    return { wrapper, unlock: wrapper.findComponent(PeriodUnlockModal).props('unlock') };
}

const bodies = () => http.post.mock.calls.map(([, body]) => body as Record<string, unknown>);

describe('échéance confirmée dans une période verrouillée', () => {
    beforeEach(() => {
        createTestPinia();
        Object.values(http).forEach((mock) => mock.mockReset());
        http.get.mockImplementation(async (url: string) => ({
            items: url.startsWith('/api/accounts') ? [account] : [],
            page: 1,
            pageSize: 50,
            totalCount: 0
        }));
        http.post.mockRejectedValueOnce(new AppError('Période verrouillée.', 409, 'PERIOD_LOCKED', { periods: [period] }));
        http.post.mockResolvedValue({ ...due, status: 'payee' });
    });

    it('demande, puis renvoie la même échéance avec le déverrouillage', async () => {
        const { wrapper, unlock } = await confirmDue();
        expect(wrapper.find('[data-test="period-unlock-periods"]').text()).toBe('Compte courant, du 1 nov. 2026 au 30 nov. 2026');
        expect(wrapper.emitted('confirmed')).toBeUndefined();
        expect(useRecurringPaymentsStore().error).toBeNull();

        unlock.confirm();
        await flushPromises();
        expect(bodies()).toHaveLength(2);
        expect(bodies()[0]).not.toHaveProperty('unlockPeriod');
        expect(bodies()[1]).toEqual({ ...bodies()[0], unlockPeriod: true });
        expect(wrapper.emitted('confirmed')).toHaveLength(1);
        expect(wrapper.emitted('update:modelValue')).toEqual([[false]]);
    });

    it('n’écrit rien et garde la fenêtre ouverte si la personne garde le verrou', async () => {
        const { wrapper, unlock } = await confirmDue();
        unlock.cancel();
        await flushPromises();
        expect(bodies()).toHaveLength(1);
        expect(wrapper.emitted('confirmed')).toBeUndefined();
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });
});
