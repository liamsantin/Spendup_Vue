import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { createTestPinia } from '@/test/pinia';
import { AppError } from '@/utils/errors/app-error';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock('@/utils/helpers/fetch-helpers', () => ({ fetchWrapper: http }));

import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Account } from '@/features/accounts/types';
import TransactionFormModal from '@/features/transactions/components/modals/TransactionFormModal.vue';
import type { TransactionFormFields } from '@/features/transactions/payload';
import { todayUtcYmd } from '@/features/transactions/format';

/** Cadres des modales réduits à leurs emplacements : les champs et les textes sont les vrais. */
const stubs = {
    AppModalTabs: {
        props: ['modelValue'],
        template: '<div v-if="modelValue"><slot name="panel-operation" /><slot name="footer" :close="() => {}" /></div>'
    },
    AppModalPanelScroll: { template: '<div><slot /></div>' },
    AppConfirmationModal: {
        props: ['modelValue', 'title'],
        emits: ['confirm', 'update:modelValue'],
        template:
            '<div v-if="modelValue" data-test="confirm"><p>{{ title }}</p><slot name="header-extra" /><button data-test="confirm-yes" @click="$emit(\'confirm\')" /><button data-test="confirm-no" @click="$emit(\'update:modelValue\', false)" /></div>'
    }
};

const account = (publicId: string, currency: string, name: string) =>
    ({
        publicId,
        currency,
        name,
        type: 'courant',
        isActive: true,
        isPrimary: publicId === 'acc-chf',
        isOwned: true,
        myRole: 'owner',
        hiddenFields: []
    }) as unknown as Account;

async function open() {
    const wrapper = mount(TransactionFormModal, {
        props: { modelValue: false, defaultAccountPublicId: 'acc-chf', defaultType: 'transfert' },
        global: { plugins: [i18n], stubs }
    });
    await wrapper.setProps({ modelValue: true });
    await flushPromises();
    const form = (wrapper.vm as unknown as { form: TransactionFormFields }).form;
    Object.assign(form, { label: 'Vers mon compte en euros', amount: '105' });
    return { wrapper, form };
}

const field = (wrapper: VueWrapper, id: string) => wrapper.find<HTMLInputElement>(`#tx-form-${id}`);

async function save(wrapper: VueWrapper) {
    await wrapper
        .findAll('button')
        .find((button) => button.text() === 'Enregistrer')!
        .trigger('click');
    await flushPromises();
}

describe('formulaire d’un transfert entre devises', () => {
    beforeEach(() => {
        createTestPinia();
        useAccountsStore().accounts = [
            account('acc-chf', 'CHF', 'Courant'),
            account('acc-2', 'CHF', 'Épargne'),
            account('acc-eur', 'EUR', 'Compte euros')
        ];
        http.get.mockImplementation(async (url: string) =>
            url.startsWith('/api/exchange-rates')
                ? { base: 'EUR', date: todayUtcYmd(), rates: [{ currency: 'CHF', rate: 1.0745, rateDate: '2026-12-18', source: 'ecb' }] }
                : { items: [] }
        );
        http.post.mockImplementation(async (_url: string, body: Record<string, unknown>) => ({
            ...body,
            publicId: 'tx-1',
            currency: 'CHF',
            movements: [],
            files: [],
            tagPublicIds: []
        }));
    });

    it('n’ajoute les champs que si les deux comptes ont des devises différentes', async () => {
        const { wrapper, form } = await open();
        form.counterpartyAccountPublicId = 'acc-2';
        await flushPromises();
        expect(field(wrapper, 'received').exists()).toBe(false);
        form.counterpartyAccountPublicId = 'acc-eur';
        await flushPromises();
        expect(field(wrapper, 'received').exists()).toBe(true);
        expect(field(wrapper, 'fee').exists()).toBe(true);
        expect(wrapper.text()).toContain('Montant débité');
    });

    it('propose le montant reçu au cours du jour, cite la BCE, et ne le remplit que sur demande', async () => {
        const { wrapper, form } = await open();
        form.counterpartyAccountPublicId = 'acc-eur';
        form.feeAmount = '';
        await flushPromises();
        form.feeAmount = '5';
        await flushPromises();
        const proposal = wrapper.get('[data-test="tx-exchange-proposal"]');
        expect(proposal.text()).toContain('107.45');
        expect(proposal.text()).toContain('Source : BCE');
        expect(form.counterpartyAmount).toBe('');
        await proposal.get('button').trigger('click');
        expect(form.counterpartyAmount).toBe('107.45');
        expect(wrapper.get('[data-test="tx-exchange-rate"]').text()).toContain('1 CHF = 1.0745 EUR');

        await save(wrapper);
        expect(http.post).toHaveBeenCalledWith(
            '/api/transactions',
            expect.objectContaining({ amount: 105, counterpartyAmount: 107.45, feeAmount: 5 })
        );
    });

    it('demande le montant reçu avant d’envoyer quoi que ce soit', async () => {
        const { wrapper, form } = await open();
        form.counterpartyAccountPublicId = 'acc-eur';
        await flushPromises();
        await save(wrapper);
        expect(http.post).not.toHaveBeenCalled();
        expect(wrapper.text()).toContain('Indiquez le montant reçu');
    });

    it('période verrouillée : demande, puis renvoie la même écriture en retirant le verrou', async () => {
        const { wrapper, form } = await open();
        form.counterpartyAccountPublicId = 'acc-2';
        await flushPromises();
        const period = { accountPublicId: 'acc-chf', balanceSnapshotPublicId: 'S1', from: '2026-12-01', to: '2026-12-31' };
        http.post.mockRejectedValueOnce(new AppError('Période verrouillée.', 409, 'PERIOD_LOCKED', { periods: [period] }));
        await save(wrapper);
        const dialog = wrapper.get('[data-test="confirm"]');
        expect(dialog.text()).toContain('Courant, du');
        await dialog.get('[data-test="confirm-yes"]').trigger('click');
        await flushPromises();
        expect(http.post).toHaveBeenCalledTimes(2);
        expect(http.post.mock.calls[0]![1]).not.toHaveProperty('unlockPeriod');
        expect(http.post.mock.calls[1]![1]).toMatchObject({ amount: 105, unlockPeriod: true });
        expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false]);
    });

    it('période verrouillée : refuser garde le formulaire ouvert et n’écrit rien', async () => {
        const { wrapper, form } = await open();
        form.counterpartyAccountPublicId = 'acc-2';
        await flushPromises();
        http.post.mockRejectedValueOnce(new AppError('Période verrouillée.', 409, 'PERIOD_LOCKED', { periods: [] }));
        await save(wrapper);
        await wrapper.get('[data-test="confirm-no"]').trigger('click');
        await flushPromises();
        expect(http.post).toHaveBeenCalledTimes(1);
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        expect(wrapper.text()).not.toContain('Période verrouillée.');
    });
});
