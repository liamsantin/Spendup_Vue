import { flushPromises, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import type { Account } from '@/features/accounts/types';
import type { Tier } from '@/features/tiers/types';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('@/utils/helpers/fetch-helpers', () => ({
    fetchWrapper: {
        get: vi.fn().mockResolvedValue({ items: [] }),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn()
    }
}));
const categories = vi.hoisted(() => [
    { publicId: 'CAT', name: 'Courses', type: 'depense', isActive: true, children: [] },
    { publicId: 'CAT-FOYER', name: 'Courses du ménage', type: 'depense', isActive: true, isFamily: true, children: [] }
]);
vi.mock('@/features/categories/stores/categories-store', () => ({
    useCategoriesStore: () => ({
        tree: categories,
        items: [],
        initialized: true,
        loadTree: vi.fn().mockResolvedValue(undefined),
        loadList: vi.fn().mockResolvedValue(undefined),
        findByPublicId: (publicId: string) => categories.find((item) => item.publicId === publicId) ?? null
    })
}));
vi.mock('@/features/payment-methods/stores/payment-methods-store', () => ({
    usePaymentMethodsStore: () => ({
        allKnownItems: () => [{ publicId: 'PM', accountPublicId: 'ACC', label: 'Carte', isActive: true }],
        loadList: vi.fn().mockResolvedValue(undefined),
        loadForAccount: vi.fn().mockResolvedValue(undefined)
    })
}));

import TransactionFormModal from '@/features/transactions/components/modals/TransactionFormModal.vue';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import { useUserSettingsStore } from '@/features/user-settings';
import { fetchWrapper } from '@/utils/helpers/fetch-helpers';

type Form = { type: string; accountPublicId: string; categoryPublicId: string; tierPublicId: string; paymentMethodPublicId: string };

async function open(props: Record<string, unknown>) {
    const wrapper = shallowMount(TransactionFormModal, { props: { modelValue: false, ...props } });
    await wrapper.setProps({ modelValue: true });
    await flushPromises();
    return (wrapper.vm as unknown as { form: Form }).form;
}

describe('saisie par défaut d’une nouvelle transaction', () => {
    beforeEach(() => {
        createTestPinia();
        useUserSettingsStore().settings = {
            ...USER_SETTINGS_DEFAULTS,
            defaultExpenseCategoryPublicId: 'CAT',
            defaultPaymentMethodPublicId: 'PM'
        };
    });

    it('dépense sur le compte du moyen : catégorie et moyen proposés', async () => {
        const form = await open({ defaultAccountPublicId: 'ACC', defaultType: 'depense' });
        expect(form.categoryPublicId).toBe('CAT');
        expect(form.paymentMethodPublicId).toBe('PM');
    });

    it('revenu sur un autre compte : rien', async () => {
        const form = await open({ defaultAccountPublicId: 'AUTRE', defaultType: 'revenu' });
        expect(form.categoryPublicId).toBe('');
        expect(form.paymentMethodPublicId).toBe('');
    });
});

describe('compte commun : seulement le plan du foyer', () => {
    const account = (publicId: string, isFamily: boolean) =>
        ({
            publicId,
            name: publicId,
            currency: 'CHF',
            isActive: true,
            isOwned: true,
            myRole: 'owner',
            hiddenFields: [],
            isFamily
        }) as unknown as Account;
    const tier = (publicId: string, isFamily: boolean) => ({ publicId, name: publicId, roles: [], isFamily }) as unknown as Tier;

    beforeEach(async () => {
        createTestPinia();
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, defaultExpenseCategoryPublicId: 'CAT' };
        useAccountsStore().accounts = [account('ACC', false), account('COMMUN', true)];
        vi.mocked(fetchWrapper.get).mockResolvedValueOnce({ items: [tier('T-PERSO', false), tier('T-FOYER', true)] });
        await useTiersStore().searchForPicker('');
    });

    it('la catégorie des réglages, personnelle, n’y est pas proposée', async () => {
        expect((await open({ defaultAccountPublicId: 'COMMUN', defaultType: 'depense' })).categoryPublicId).toBe('');
        expect((await open({ defaultAccountPublicId: 'ACC', defaultType: 'depense' })).categoryPublicId).toBe('CAT');
    });

    it('passer d’un compte personnel à un compte commun retire la catégorie et le tiers de l’autre plan', async () => {
        const form = await open({ defaultAccountPublicId: 'ACC', defaultType: 'depense', defaultTierPublicId: 'T-PERSO' });
        form.accountPublicId = 'COMMUN';
        await flushPromises();
        expect(form).toMatchObject({ categoryPublicId: '', tierPublicId: '' });

        Object.assign(form, { categoryPublicId: 'CAT-FOYER', tierPublicId: 'T-FOYER' });
        form.accountPublicId = 'ACC';
        await flushPromises();
        expect(form).toMatchObject({ categoryPublicId: 'CAT', tierPublicId: '' });
    });

    it('depuis la page d’un tiers ou d’une catégorie du foyer, le compte proposé est commun', async () => {
        expect((await open({ defaultType: 'depense', defaultTierPublicId: 'T-FOYER' })).accountPublicId).toBe('COMMUN');
        expect((await open({ defaultType: 'depense', defaultCategoryPublicId: 'CAT-FOYER' })).accountPublicId).toBe('COMMUN');
        expect((await open({ defaultType: 'depense', defaultTierPublicId: 'T-PERSO' })).accountPublicId).toBe('ACC');
    });
});
