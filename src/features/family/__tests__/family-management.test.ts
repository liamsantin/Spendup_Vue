import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'vue';
import { i18n } from '@/plugins/i18n';
import { createTestPinia } from '@/test/pinia';
import type { Family } from '@/features/family/types';

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/features/family/api', () => ({ familyApi: api }));

import BudgetListItem from '@/features/budgets/components/list/BudgetListItem.vue';
import CategoryListItem from '@/features/categories/components/list/CategoryListItem.vue';
import LiabilityListItem from '@/features/liabilities/components/list/LiabilityListItem.vue';
import SavingsGoalListItem from '@/features/savings-goals/components/list/SavingsGoalListItem.vue';
import TierListItem from '@/features/tiers/components/list/TierListItem.vue';
import TierTableRow from '@/features/tiers/components/list/TierTableRow.vue';

/** Menu à plat : ses actions se lisent sur place. */
const stubs = { AppMenu: { template: '<div><slot name="activator" :props="{}" /><slot /></div>' } };
const base = {
    publicId: 'x',
    name: 'Commun',
    roles: [],
    nature: 'company',
    type: 'depense',
    status: 'active',
    currency: 'CHF',
    isActive: true,
    isCurrent: true,
    startDate: '2026-12-01'
};

const rows: [string, Component, string][] = [
    ['tiers (carte)', TierListItem, 'tier'],
    ['tiers (tableau)', TierTableRow, 'tier'],
    ['catégorie', CategoryListItem, 'category'],
    ['objectif', SavingsGoalListItem, 'savingsGoal'],
    ['budget', BudgetListItem, 'budget'],
    ['dette', LiabilityListItem, 'liability']
];

async function actions(component: Component, prop: string, isFamily: boolean) {
    const wrapper = mount(component, { props: { [prop]: { ...base, isFamily } }, global: { plugins: [i18n], stubs } });
    await flushPromises();
    const text = wrapper.html().replace(/<!--[\s\S]*?-->/g, '');
    return { edit: text.includes('Modifier'), remove: text.includes('Supprimer') };
}

describe('élément du foyer : actions réservées au propriétaire et aux admins', () => {
    beforeEach(() => {
        createTestPinia();
        api.get.mockReset();
    });

    it.each(rows)('%s : un simple membre ne voit ni « Modifier » ni « Supprimer », un responsable les voit', async (_, component, prop) => {
        api.get.mockResolvedValue({ name: 'Famille', permissions: { canManageResources: false } } as Family);
        expect(await actions(component, prop, true)).toEqual({ edit: false, remove: false });

        createTestPinia();
        api.get.mockResolvedValue({ name: 'Famille', permissions: { canManageResources: true } } as Family);
        expect(await actions(component, prop, true)).toEqual({ edit: true, remove: true });
    });

    it.each(rows)('%s : les siens restent modifiables, sans demander le foyer', async (_, component, prop) => {
        expect(await actions(component, prop, false)).toEqual({ edit: true, remove: true });
        expect(api.get).not.toHaveBeenCalled();
    });
});
