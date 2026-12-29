import { flushPromises, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createTestPinia } from '@/test/pinia';
import type { Account } from '@/features/accounts/types';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import LinkedTransactionsPanel from '@/features/transactions/components/LinkedTransactionsPanel.vue';
import TransactionsTimeline from '@/features/transactions/components/TransactionsTimeline.vue';
import { transactionFormFieldsWithoutRecurrence } from '@/features/transactions/link-asset';
import { buildUpdateTransactionPayload, transactionToFormFields } from '@/features/transactions/payload';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';
import type { Transaction } from '@/features/transactions/types';
import { fetchWrapper } from '@/utils/helpers/fetch-helpers';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));
vi.mock('@/utils/helpers/fetch-helpers', () => ({
    fetchWrapper: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

const accounts = ['ACC', 'EPARGNE'].map((publicId) => ({
    publicId,
    name: publicId,
    currency: 'CHF',
    isActive: true,
    isOwned: true,
    myRole: 'owner',
    hiddenFields: []
})) as unknown as Account[];

const linked = (publicId: string, over: Partial<Transaction> = {}) =>
    ({
        publicId,
        type: 'depense',
        label: publicId,
        amount: 10,
        currency: 'CHF',
        operationDate: '2026-12-01',
        source: 'manuelle',
        movements: [{ accountPublicId: 'ACC', sens: 'debit', amount: 10 }],
        recurringExpensePublicId: 'REC',
        duePublicId: `DUE-${publicId}`,
        tagPublicIds: [],
        ...over
    }) as unknown as Transaction;

describe('transaction liée à une récurrence', () => {
    beforeEach(async () => {
        createTestPinia();
        useAccountsStore().accounts = accounts;
        useAccountsStore().initialized = true;
        vi.spyOn(useAccountsStore(), 'loadAccounts').mockResolvedValue(undefined as never);
        vi.mocked(fetchWrapper.get).mockImplementation(
            async (url: string) =>
                (url.startsWith('/api/transactions')
                    ? { items: [linked('A'), linked('B')], page: 1, pageSize: 50, totalCount: 2 }
                    : { items: [] }) as never
        );
        // réponse de l'API : le lien demandé
        vi.mocked(fetchWrapper.put).mockImplementation(
            async (url: string, body: unknown) =>
                linked(url.split('/').pop()!, { recurringExpensePublicId: (body as Transaction).recurringExpensePublicId }) as never
        );
    });

    it('reste dans l’onglet après une modification, le quitte une fois déliée', async () => {
        const store = useTransactionsStore();
        await store.loadList({ recurringExpensePublicId: 'REC' });
        const ids = () => store.items.map((item) => item.publicId).sort();
        await store.updateTransaction('A', { ...transactionToFormFields(store.items[0])!, label: 'Corrigée' });
        expect(ids()).toEqual(['A', 'B']);
        await store.updateTransaction('A', transactionFormFieldsWithoutRecurrence(linked('A'))!);
        expect(vi.mocked(fetchWrapper.put).mock.lastCall![1]).toMatchObject({ recurringExpensePublicId: null });
        expect(ids()).toEqual(['B']);
    });

    it('garde le lien d’un virement permanent quand on corrige le virement', () => {
        const transfer = linked('T', {
            type: 'transfert',
            movements: [
                { accountPublicId: 'ACC', sens: 'debit', amount: 10 },
                { accountPublicId: 'EPARGNE', sens: 'credit', amount: 10 }
            ]
        } as Partial<Transaction>);
        const built = buildUpdateTransactionPayload(transactionToFormFields(transfer)!, {
            accounts,
            now: new Date('2026-12-28T12:00:00Z')
        });
        expect(built).toMatchObject({ ok: true, payload: { recurringExpensePublicId: 'REC', recurringIncomePublicId: null } });
    });

    it('prévient la fiche après un ajout, une modification et un « Délier » interrompu', async () => {
        const store = useTransactionsStore();
        await store.loadList({ recurringExpensePublicId: 'REC' });
        const wrapper = shallowMount(LinkedTransactionsPanel, {
            props: { lockedFilters: { recurringExpensePublicId: 'REC' }, unlinkFields: transactionFormFieldsWithoutRecurrence }
        });
        const timeline = wrapper.findComponent(TransactionsTimeline);
        timeline.vm.$emit('saved');
        expect(wrapper.emitted('changed')).toHaveLength(1);

        // la première ligne est déliée, la seconde échoue : la première compte
        vi.mocked(fetchWrapper.put).mockResolvedValueOnce(linked('A', { recurringExpensePublicId: null }) as never);
        vi.mocked(fetchWrapper.put).mockRejectedValueOnce(new Error('refus'));
        timeline.vm.$emit('update:selectedIds', ['A', 'B']);
        await (wrapper.vm as unknown as { confirmUnlink: () => Promise<void> }).confirmUnlink();
        await flushPromises();
        expect(wrapper.emitted('changed')).toHaveLength(2);
    });
});
