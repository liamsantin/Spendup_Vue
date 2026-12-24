import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { i18n } from '@/plugins/i18n';
import { createTestPinia } from '@/test/pinia';

/** La démo répond à la place de l'API : mêmes formes de réponses, avec un compte en euros. */
vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import BudgetDetail from '@/features/budgets/components/BudgetDetail.vue';
import MonthOverviewContent from '@/features/dashboard/components/MonthOverviewContent.vue';
import { resetDemoDb } from '@/features/demo/db';
import NetWorthOverviewContent from '@/features/net-worth/components/NetWorthOverviewContent.vue';
import { useNetWorthStore } from '@/features/net-worth/stores/net-worth-store';
import AppForecastsPage from '@/views/app/analyses/AppForecastsPage.vue';

async function render(component: unknown, props: Record<string, unknown> = {}) {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { template: '<div />' } }] });
    await router.push('/');
    const wrapper = mount(component as Parameters<typeof mount>[0], {
        props,
        global: {
            plugins: [i18n, router],
            stubs: { LinkedTransactionsPanel: true, BudgetLinkTransactionsModal: true, NetWorthEvolutionChart: true }
        }
    });
    await vi.waitFor(async () => {
        await flushPromises();
        expect(wrapper.find('.su-loading').exists()).toBe(false);
    });
    return wrapper.text().replace(/\s+/g, ' ');
}

describe('montants convertis à l’écran', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date(2026, 10, 14, 12), toFake: ['Date'] });
        createTestPinia();
        resetDemoDb();
    });
    afterEach(() => vi.useRealTimers());

    it('« Mon mois » dit ce qui vient d’une autre devise, et d’où vient le cours', async () => {
        const text = await render(MonthOverviewContent, { month: '2026-11', hideAmounts: false, findCategory: () => null });
        expect(text).toContain('Compris dans ces montants');
        expect(text).toContain('sorties 38.20 EUR (35.53 CHF)');
        expect(text).toContain('Source : BCE');
    });

    it('un budget détaille la part convertie de ses dépenses', async () => {
        const text = await render(BudgetDetail, { budgetPublicId: 'BDGFOOD', tab: 'informations' });
        expect(text).toContain('38.20 EUR (35.53 CHF)');
        expect(text).not.toContain('Sans cours connu');
    });

    it('le patrimoine montre le cours, son jour et sa source', async () => {
        await useNetWorthStore().load();
        const text = await render(NetWorthOverviewContent);
        expect(text).toContain('412.50 EUR · 1 compte');
        expect(text).toContain('1 EUR = 0.9300 CHF · cours du 13 nov. 2026 · cours figé de la démo');
        expect(text).toContain('383.63 CHF');
    });

    it('les prévisions annoncent la conversion dès qu’il y a deux devises', async () => {
        expect(await render(AppForecastsPage)).toContain('Les autres y sont converties');
    });
});
