import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import type { Account } from '@/features/accounts/types';
import type { Asset } from '@/features/assets/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('@/utils/helpers/fetch-helpers', () => ({
    fetchWrapper: { get: vi.fn().mockResolvedValue({ items: [] }), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import AssetForm from '@/features/assets/components/forms/AssetForm.vue';
import AssetFormModal from '@/features/assets/components/modals/AssetFormModal.vue';

const account = (publicId: string, rest: Partial<Account>) =>
    ({ publicId, name: publicId, currency: 'CHF', isActive: true, isOwned: true, myRole: 'owner', ...rest }) as Account;

const accounts = [
    account('perso-chf', {}),
    account('perso-eur', { currency: 'EUR' }),
    account('foyer-admin', { isFamily: true, isOwned: false, myRole: 'editor' }),
    account('foyer-lecteur', { isFamily: true, isOwned: false, myRole: 'viewer' }),
    account('partage', { isOwned: false, myRole: 'editor' })
];

const savings = (rest: Partial<Asset>) =>
    ({
        publicId: 'A1',
        name: 'Épargne',
        type: 'compteEpargne',
        estimatedValue: 0,
        currency: 'CHF',
        isActive: true,
        savingsAccount: { savingsType: 'livret', accountPublicId: null, interestRate: null, isBlocked: false, releaseDate: null },
        ...rest
    }) as Asset;

const stubs = {
    AppModalBase: { template: '<div><slot /></div>' },
    AppModalTabs: { template: '<div><slot name="panel-details" /></div>' },
    AppModalPanelScroll: { template: '<div><slot /></div>' },
    AppAlert: true,
    FamilyShareSwitch: true,
    AssetForm: true
};

function open(props: Record<string, unknown>) {
    const pinia = createTestPinia();
    const store = useAccountsStore();
    store.$patch({ accounts, initialized: true });
    const wrapper = mount(AssetFormModal, { props: { modelValue: true, ...props }, global: { plugins: [pinia], stubs } });
    return wrapper.findComponent(AssetForm);
}
const choices = (form: ReturnType<typeof open>) =>
    (form.props('accountItems') as { value: string }[]).map((item) => item.value).filter(Boolean);

describe('AssetFormModal — épargne', () => {
    beforeEach(() => vi.clearAllMocks());

    it('création : la devise suit celle du compte lié et se verrouille', async () => {
        const form = open({ defaultType: 'compteEpargne' });
        const fields = form.props('form');
        expect(fields.currency).toBe('CHF');
        expect(form.props('currencyLocked')).toBe(false);
        fields.savingsAccount.accountPublicId = 'perso-eur';
        await nextTick();
        expect(fields.currency).toBe('EUR');
        expect(form.props('currencyLocked')).toBe(true);
        expect(form.props('currencyHint')).toBe('assetsPage.form.currencyFromAccountHint');
        fields.savingsAccount.accountPublicId = '';
        await nextTick();
        expect(form.props('currencyLocked')).toBe(false);
    });

    it('bien personnel : ses propres comptes, dans la devise figée en modification', () => {
        expect(choices(open({ defaultType: 'compteEpargne' }))).toEqual(['perso-chf', 'perso-eur']);
        expect(choices(open({ asset: savings({}), formOnly: true }))).toEqual(['perso-chf']);
    });

    it('bien du foyer : les comptes du foyer que l’on peut modifier, même sans en être propriétaire', () => {
        expect(choices(open({ asset: savings({ isFamily: true }), formOnly: true }))).toEqual(['foyer-admin']);
    });
});
