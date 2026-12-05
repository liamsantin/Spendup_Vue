import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    suggest: vi.fn(),
    suggestForTier: vi.fn(),
    suggestFromRules: vi.fn()
}));

vi.mock('@/features/categories/api', () => ({ taxNaturesApi: api }));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({
        t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key),
        locale: { value: 'fr' }
    })
}));

import TransactionTaxNature from '@/features/transactions/components/forms/TransactionTaxNature.vue';

function mountNature(props: Record<string, unknown> = {}) {
    return mount(TransactionTaxNature, {
        props: {
            taxNature: null,
            taxNatureStatus: null,
            categoryNature: null,
            tierPublicId: 'TIER-1',
            transactionPublicId: 'TX-1',
            transactionType: 'depense',
            ...props
        },
        global: { stubs: { AppSelect: true, 'v-text-field': true } }
    });
}

describe('suggestion de nature par règle', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.suggestFromRules.mockResolvedValue({ taxNature: null, rulePublicId: null, ruleName: null });
        api.suggestForTier.mockResolvedValue({ taxNature: null, source: null });
    });

    it('propose la nature de la règle avant celle du tiers, et la confirme en un geste', async () => {
        api.suggestFromRules.mockResolvedValue({ taxNature: 'donation', rulePublicId: 'R-1', ruleName: 'Croix-Rouge' });
        const wrapper = mountNature();
        await flushPromises();

        const block = wrapper.get('[data-test="tx-tax-tier-suggestion"]');
        expect(block.text()).toContain('taxNatures.donation');
        expect(block.text()).toContain('transactionsPage.taxNature.ruleSource:{"name":"Croix-Rouge"}');
        expect(api.suggestFromRules).toHaveBeenCalledWith('TX-1');
        expect(api.suggestForTier).not.toHaveBeenCalled();

        await block.get('button').trigger('click');
        expect(wrapper.emitted('change')).toEqual([[{ taxNature: 'donation' }]]);
    });

    it('retombe sur le tiers sans règle, et ne demande rien quand la catégorie suggère déjà', async () => {
        api.suggestForTier.mockResolvedValue({ taxNature: 'donation', source: 'eligible' });
        const wrapper = mountNature();
        await flushPromises();
        expect(wrapper.get('[data-test="tx-tax-tier-suggestion"]').text()).toContain('transactionsPage.taxNature.tierSource.eligible');

        vi.clearAllMocks();
        const withCategory = mountNature({ categoryNature: 'medicalExpense' });
        await flushPromises();
        expect(withCategory.find('[data-test="tx-tax-tier-suggestion"]').exists()).toBe(false);
        expect(api.suggestFromRules).not.toHaveBeenCalled();
    });

    it('ne propose rien après un geste ni si la requête échoue', async () => {
        api.suggestFromRules.mockRejectedValue(new Error('réseau'));
        const failed = mountNature();
        await flushPromises();
        expect(failed.find('[data-test="tx-tax-tier-suggestion"]').exists()).toBe(false);

        vi.clearAllMocks();
        const dismissed = mountNature({ taxNatureStatus: 'ecartee' });
        await flushPromises();
        expect(dismissed.find('[data-test="tx-tax-tier-suggestion"]').exists()).toBe(false);
        expect(api.suggestFromRules).not.toHaveBeenCalled();
    });
});
