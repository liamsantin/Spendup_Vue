import { mount, RouterLinkStub } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));

const linked = { publicId: 'C1', name: 'Bail Rue du Lac', status: 'active', cancellationEffectiveOn: null, cancellationDeadline: null };
vi.mock('@/features/contracts/stores/contracts-store', () => ({
    useContractsStore: () => ({
        initialized: true,
        loadList: () => Promise.resolve(),
        findForExpense: (id: string) => (id === 'REX1' ? linked : null),
        findForIncome: (id: string) => (id === 'RIN1' ? linked : null)
    })
}));

import ContractExpenseBlock from '@/features/contracts/components/ContractExpenseBlock.vue';

function render(props: { expensePublicId?: string; incomePublicId?: string }) {
    return mount(ContractExpenseBlock, { props, global: { stubs: { RouterLink: RouterLinkStub } } });
}

describe('ContractExpenseBlock', () => {
    it('revenu lié : nom du contrat et lien vers sa fiche', () => {
        const wrapper = render({ incomePublicId: 'RIN1' });
        expect(wrapper.text()).toContain('Bail Rue du Lac');
        expect(wrapper.findComponent(RouterLinkStub).props('to')).toContain('C1');
    });

    it('revenu sans contrat : création préremplie par ?revenu=', () => {
        const wrapper = render({ incomePublicId: 'RIN2' });
        expect(wrapper.text()).toContain('contractsPage.expenseBlock.createIncome');
        expect(wrapper.findComponent(RouterLinkStub).props('to')).toMatchObject({ query: { revenu: 'RIN2' } });
    });

    it('charge sans contrat : toujours ?charge=', () => {
        const wrapper = render({ expensePublicId: 'REX2' });
        expect(wrapper.text()).toContain('contractsPage.expenseBlock.create');
        expect(wrapper.findComponent(RouterLinkStub).props('to')).toMatchObject({ query: { charge: 'REX2' } });
    });
});
