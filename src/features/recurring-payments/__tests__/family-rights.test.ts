import { flushPromises, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createTestPinia } from '@/test/pinia';
import type { Account } from '@/features/accounts/types';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Family } from '@/features/family/types';
import { useFamilyStore } from '@/features/family/stores/family-store';
import RecurringTemplatesDirectory from '@/features/recurring-payments/components/RecurringTemplatesDirectory.vue';
import RecurringTemplateTable from '@/features/recurring-payments/components/list/RecurringTemplateTable.vue';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import type { RecurringExpense } from '@/features/recurring-payments/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));
vi.mock('vue-router', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-router')>()),
    useRoute: () => ({ path: '/', params: {}, query: {} }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}));
vi.mock('@/utils/helpers/fetch-helpers', () => ({ fetchWrapper: { get: vi.fn().mockRejectedValue(new Error('hors ligne')) } }));

/** Récurrences que la personne peut modifier, avec le droit d'écrire sur le compte commun. */
async function editable(canManageResources: boolean) {
    createTestPinia();
    useFamilyStore().family = { name: 'Famille', permissions: { canManageResources } } as Family;
    useAccountsStore().accounts = ['COMMUN', 'MIEN'].map(
        (publicId) => ({ publicId, name: publicId, currency: 'CHF', isActive: true, myRole: 'editor' }) as unknown as Account
    );
    const store = useRecurringPaymentsStore();
    const charge = (publicId: string, accountPublicId: string, isFamily: boolean) =>
        ({
            publicId,
            name: publicId,
            expenseType: 'loyer',
            frequency: 'mensuel',
            plannedAmount: 10,
            currency: 'CHF',
            isActive: true,
            accountPublicId,
            isFamily,
            nextDueDate: '2027-01-05'
        }) as unknown as RecurringExpense;
    vi.spyOn(store, 'loadExpenses').mockResolvedValue(undefined as never);
    store.expenses = [charge('Loyer commun', 'COMMUN', true), charge('Mon loyer', 'MIEN', false)];
    const page = shallowMount(RecurringTemplatesDirectory, {
        props: { kind: 'expense' },
        global: { stubs: { RecurringTemplateTable } }
    });
    await flushPromises();
    return page
        .findAllComponents({ name: 'RecurringTemplateListItem' })
        .filter((row) => row.props('canWrite'))
        .map((row) => row.props('template').name);
}

describe('récurrence du foyer', () => {
    beforeEach(() => vi.clearAllMocks());

    it('se modifie par le propriétaire et les admins, pas par un simple membre', async () => {
        expect(await editable(true)).toEqual(['Loyer commun', 'Mon loyer']);
        expect(await editable(false)).toEqual(['Mon loyer']);
    });
});
