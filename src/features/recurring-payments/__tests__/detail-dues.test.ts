import { flushPromises, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createTestPinia } from '@/test/pinia';
import type { Account } from '@/features/accounts/types';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import RecurringDetail from '@/features/recurring-payments/components/RecurringDetail.vue';
import RecurringLinkTransactionsModal from '@/features/recurring-payments/components/modals/RecurringLinkTransactionsModal.vue';
import RecurringTemplateFormModal from '@/features/recurring-payments/components/modals/RecurringTemplateFormModal.vue';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import type { RecurringDue, RecurringIncome } from '@/features/recurring-payments/types';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';
import type { Transaction } from '@/features/transactions/types';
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
vi.mock('@/utils/helpers/fetch-helpers', () => ({
    fetchWrapper: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

const due = (publicId: string, scheduledAt: string, status = 'encaisse') =>
    ({
        publicId,
        scheduledAt,
        status,
        plannedAmount: 100,
        actualAmount: null,
        transactionPublicId: status === 'prevu' || status === 'retard' ? null : `TX-${publicId}`
    }) as unknown as RecurringDue;

/** Trois échéances du serveur, de la plus ancienne à la plus récente ; la première est restée ouverte. */
const all = [due('OLD', '2021-01-25', 'retard'), due('PAID', '2026-11-25'), due('NEXT', '2027-01-25', 'prevu')];
const income = {
    publicId: 'INC',
    name: 'Salaire',
    incomeType: 'salaire',
    frequency: 'mensuel',
    plannedAmount: 100,
    currency: 'CHF',
    startDate: '2021-01-25',
    endDate: null,
    nextDueDate: '2027-01-25',
    isActive: true,
    accountPublicId: 'ACC',
    upcomingDues: [all[0], all[2]]
} as unknown as RecurringIncome;

const dueRequests: URLSearchParams[] = [];
let settledStatus = 'encaisse';

function serve(url: string) {
    const { pathname, searchParams } = new URL(url, 'http://localhost');
    if (pathname === '/api/recurring-incomes/INC') return income;
    if (pathname === '/api/recurring-incomes/INC/dues') {
        dueRequests.push(searchParams);
        const status = searchParams.get('status');
        if (status)
            return { items: status === settledStatus ? [due('SETTLED', '2026-10-25', status)] : [], page: 1, pageSize: 1, totalCount: 1 };
        const rows = searchParams.get('order') === 'desc' ? [...all].reverse() : all;
        // le serveur borne la page à deux lignes
        const page = Number(searchParams.get('page'));
        return { items: rows.slice((page - 1) * 2, page * 2), page, pageSize: 2, totalCount: rows.length };
    }
    if (pathname === '/api/transactions')
        return { items: [{ publicId: 'OTHER', type: 'revenu', amount: 1 }], page: 1, pageSize: 200, totalCount: 1 };
    return { items: [] };
}

describe('échéances d’une fiche de récurrence', () => {
    beforeEach(() => {
        createTestPinia();
        dueRequests.length = 0;
        settledStatus = 'encaisse';
        vi.mocked(fetchWrapper.get).mockImplementation(async (url: string) => serve(url) as never);
        useAccountsStore().accounts = [
            { publicId: 'ACC', name: 'Courant', currency: 'CHF', isActive: true, isOwned: true, myRole: 'owner', hiddenFields: [] }
        ] as unknown as Account[];
        useAccountsStore().initialized = true;
    });

    it('lit les plus récentes d’abord, puis la suite sans perdre les premières', async () => {
        const store = useRecurringPaymentsStore();
        await store.loadDues('income', 'INC');
        expect(dueRequests[0].get('order')).toBe('desc');
        expect(store.getDues('income', 'INC').map((item) => item.publicId)).toEqual(['PAID', 'NEXT']);
        expect(store.hasMoreDues('income', 'INC')).toBe(true);

        await store.loadMoreDues('income', 'INC');
        expect(store.getDues('income', 'INC').map((item) => item.publicId)).toEqual(['OLD', 'PAID', 'NEXT']);
        expect(store.hasMoreDues('income', 'INC')).toBe(false);
    });

    it('propose « charger plus » et garde liable une échéance ouverte plus ancienne que la page chargée', async () => {
        const wrapper = shallowMount(RecurringDetail, { props: { kind: 'income', publicId: 'INC', tab: 'dues' } as never });
        await flushPromises();
        const modal = wrapper.findComponent(RecurringLinkTransactionsModal);
        expect((modal.props('dues') as RecurringDue[]).map((item) => item.publicId)).toEqual(['OLD', 'PAID', 'NEXT']);

        const more = wrapper.findAll('button').find((button) => button.text() === 'recurrencesPage.loadMore');
        await more!.trigger('click');
        await flushPromises();
        expect(dueRequests.at(-1)!.get('page')).toBe('2');
        expect(wrapper.text()).not.toContain('recurrencesPage.loadMore');
    });

    it('ouvrir « Lier » ne remplace pas la liste de l’onglet Transactions', async () => {
        const transactions = useTransactionsStore();
        transactions.items = [{ publicId: 'LINKED' }] as Transaction[];
        const wrapper = shallowMount(RecurringLinkTransactionsModal, {
            props: { modelValue: false, kind: 'income', template: income, dues: all }
        });
        await wrapper.setProps({ modelValue: true });
        await flushPromises();
        expect(transactions.items.map((item) => item.publicId)).toEqual(['LINKED']);
        expect((wrapper.vm as unknown as { loaded: Transaction[] }).loaded.map((item) => item.publicId)).toEqual(['OTHER']);
    });

    it('fige le compte d’un revenu encaissé, même en partie, sans vider ses échéances', async () => {
        const store = useRecurringPaymentsStore();
        for (const status of ['encaisse', 'partiel', 'aucun']) {
            settledStatus = status;
            await store.loadDues('income', 'INC');
            const wrapper = shallowMount(RecurringTemplateFormModal, { props: { modelValue: false, template: income } });
            await wrapper.setProps({ modelValue: true });
            await flushPromises();
            expect((wrapper.vm as unknown as { accountLocked: boolean }).accountLocked).toBe(status !== 'aucun');
            expect(store.getDues('income', 'INC')).toHaveLength(2);
        }
    });
});
