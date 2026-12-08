import { flushPromises, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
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
vi.mock('@/features/categories/stores/categories-store', () => ({
    useCategoriesStore: () => ({
        tree: [{ publicId: 'CAT', name: 'Courses', type: 'depense', isActive: true, children: [] }],
        items: [],
        initialized: true,
        loadTree: vi.fn().mockResolvedValue(undefined),
        loadList: vi.fn().mockResolvedValue(undefined),
        findByPublicId: () => null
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
import { useUserSettingsStore } from '@/features/user-settings';

type Form = { type: string; categoryPublicId: string; paymentMethodPublicId: string };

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
