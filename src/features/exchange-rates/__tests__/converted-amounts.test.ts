import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { i18n } from '@/plugins/i18n';
import { createTestPinia } from '@/test/pinia';

/** La démo répond à la place de l'API : mêmes formes de réponses, avec un compte en euros. */
vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import AccountsTab from '@/features/accounts/components/tabs/AccountsTab.vue';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import AssetFinancingBlock from '@/features/assets/components/panels/AssetFinancingBlock.vue';
import BudgetDetail from '@/features/budgets/components/BudgetDetail.vue';
import DashboardContent from '@/features/dashboard/components/DashboardContent.vue';
import MonthOverviewContent from '@/features/dashboard/components/MonthOverviewContent.vue';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import NetWorthOverviewContent from '@/features/net-worth/components/NetWorthOverviewContent.vue';
import { useNetWorthStore } from '@/features/net-worth/stores/net-worth-store';
import PersonalLoansDirectory from '@/features/personal-loans/components/PersonalLoansDirectory.vue';
import RealEstateDetail from '@/features/real-estate/components/RealEstateDetail.vue';
import SharedDebtsPanel from '@/features/shared-debts/components/SharedDebtsPanel.vue';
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

    describe('soldes du jour', () => {
        const NOTE = 'Montants en EUR convertis : 1 EUR = 0.9300 CHF · cours du 13 nov. 2026 · cours figé de la démo.';

        it('la valeur nette des comptes comprend le compte en euros', async () => {
            await useAccountsStore().bootstrap();
            const text = await render(AccountsTab);
            // 412.50 EUR × 0.93 = 383.63 CHF, comme dans le patrimoine
            const francs = demoDb().accounts.filter((account) => account.isActive && account.currency === 'CHF');
            const total = francs.reduce((sum, account) => sum + (account.currentBalance ?? 0), 383.63);
            expect(text.replaceAll('’', '')).toContain(`Valeur nette CHF${total.toFixed(2)}`);
            expect(text).toContain(NOTE);
        });

        it('le solde visible du tableau de bord aussi', async () => {
            const text = await render(DashboardContent);
            expect(text).toContain('27’984.03 CHF');
            expect(text).toContain(NOTE);
            expect(text).not.toContain('Sans cours connu');
        });

        it('les prêts, les dettes partagées et l’hypothèque d’un bien aussi', async () => {
            const db = demoDb();
            const loan = db.personalLoans.find((item) => item.status === 'active')!;
            db.personalLoans = [
                { ...loan, publicId: 'PRETCHF', direction: 'pret', currency: 'CHF', remainingAmount: 100 },
                { ...loan, publicId: 'PRETEUR', direction: 'pret', currency: 'EUR', remainingAmount: 100 }
            ];
            let text = await render(PersonalLoansDirectory);
            expect(text).toContain('193.00 CHF');
            expect(text).toContain(NOTE);

            const debt = db.sharedDebts.find((item) => item.role === 'creditor')!;
            const open = { ...debt, repaidAmount: 0, status: 'aRembourser' as const };
            db.sharedDebts = [
                { ...open, publicId: 'DETTECHF', role: 'debtor', currency: 'CHF', amount: 12 },
                { ...open, publicId: 'DETTEEUR', role: 'creditor', currency: 'EUR', amount: 50 }
            ];
            text = await render(SharedDebtsPanel);
            expect(text).toContain('46.50 CHF');
            // le total « Je dois » reste juste sous l’onglet « On me doit »
            expect(text).toContain('12.00 CHF');
            expect(text).toContain(NOTE);

            const home = db.assets.find((item) => item.realEstate)!;
            const mortgage = db.liabilities.find((item) => item.assetPublicId === home.publicId && item.type === 'hypotheque')!;
            db.liabilities = [{ ...mortgage, currency: 'EUR', remainingAmount: 100_000 }];
            text = await render(RealEstateDetail, { assetPublicId: home.publicId });
            expect(text).toContain('−93’000.00 CHF');
            expect(text).toContain(NOTE);
        });

        it('le financement d’un actif aussi ; une devise sans cours connu reste signalée', async () => {
            const db = demoDb();
            const debt = db.liabilities.find((item) => item.status === 'active')!;
            const asset = { ...db.assets[0], currency: 'CHF' as const, estimatedValue: 20_000 };
            const link = { ...debt, assetPublicId: asset.publicId, residualValue: null };
            db.liabilities = [
                { ...link, publicId: 'LEASINGCHF', currency: 'CHF', remainingAmount: 5_000 },
                { ...link, publicId: 'LEASINGEUR', currency: 'EUR', remainingAmount: 10_000 },
                { ...link, publicId: 'LEASINGXXX', currency: 'XXX' as 'EUR', remainingAmount: 7 }
            ];
            const text = await render(AssetFinancingBlock, { asset });
            expect(text).toContain('14’300.00 CHF');
            expect(text).toContain('5’700.00 CHF');
            expect(text).toContain(NOTE);
            expect(text).toContain('Sans cours connu');
        });
    });

    it('les prévisions annoncent la conversion dès qu’il y a deux devises', async () => {
        expect(await render(AppForecastsPage)).toContain('Les autres y sont converties');
    });
});
