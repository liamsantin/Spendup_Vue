import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { createTestPinia } from '@/test/pinia';
import type { Category } from '@/features/categories/types';
import type { Transaction } from '@/features/transactions/types';

const categories = vi.hoisted(() => ({ tree: [] as unknown[] }));
vi.mock('@/features/categories/stores/categories-store', () => ({
    useCategoriesStore: () => ({ tree: categories.tree, findByPublicId: () => undefined })
}));

import TransactionSplit from '@/features/transactions/components/forms/TransactionSplit.vue';

const category = (publicId: string, name: string, isFamily: boolean): Category => ({
    publicId,
    name,
    type: 'depense',
    color: null,
    icone: null,
    parentPublicId: null,
    isFamily,
    createdAt: '2026-09-07T14:32:10Z',
    updatedAt: null,
    children: []
});

const transaction = {
    publicId: 'TX',
    type: 'depense',
    currency: 'CHF',
    amount: 100,
    categoryPublicId: null,
    movements: [{ accountPublicId: 'ACC', sens: 'debit', amount: 100 }]
} as unknown as Transaction;

async function titles(family: boolean) {
    const AppSelect = { name: 'AppSelect', props: ['items'], template: '<div />' };
    const wrapper = mount(TransactionSplit, { props: { transaction, family }, global: { plugins: [i18n], stubs: { AppSelect } } });
    await wrapper.get('[data-test="tx-split-start"]').trigger('click');
    return (wrapper.getComponent(AppSelect).props('items') as { title: string }[]).map((item) => item.title);
}

describe('ventilation : catégories du plan du compte', () => {
    beforeEach(() => {
        createTestPinia();
        categories.tree = [category('C1', 'Mes courses', false), category('C2', 'Courses du ménage', true)];
    });

    it('compte commun : seules les catégories du foyer ; compte personnel : seules les miennes', async () => {
        const [none, ...shared] = await titles(true);
        expect(shared).toEqual(['Courses du ménage']);
        expect(await titles(false)).toEqual([none, 'Mes courses']);
    });
});
