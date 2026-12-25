import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { createTestPinia } from '@/test/pinia';
import { USER_SETTINGS_DEFAULTS, type DefaultDashboardView } from '@/features/user-settings/types';
import { daysFromToday, monthToDateRanges } from '@/features/dashboard/format';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));

vi.mock('@/features/user-settings/mappers', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/user-settings/mappers')>()),
    applyUserSettingsToRuntime: vi.fn()
}));

const apis = vi.hoisted(() => ({
    month: vi.fn(),
    expenses: vi.fn(),
    incomes: vi.fn()
}));

vi.mock('@/features/dashboard/insights', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/dashboard/insights')>()),
    insightsApi: { month: apis.month }
}));

vi.mock('@/features/recurring-payments/api', () => ({
    recurringExpensesApi: { list: apis.expenses },
    recurringIncomesApi: { list: apis.incomes }
}));

const overview = vi.hoisted(() => ({ view: 'overview' as string, hidden: [] as string[] }));

vi.mock('@/features/dashboard/composables/useDashboardOverview', async () => {
    const { ref: vueRef } = await import('vue');
    return {
        useDashboardOverview: () => ({
            greeting: vueRef('Bonjour'),
            todayLabel: vueRef('lundi'),
            showBalance: vueRef(false),
            hideAmounts: vueRef(false),
            primaryCurrency: vueRef(null),
            primaryTotal: vueRef(null),
            balance: vueRef({ total: 0, rates: [], missing: [] }),
            balancePending: vueRef(false),
            accountCount: vueRef(0),
            topAccounts: vueRef([]),
            activeAccountCount: vueRef(0),
            recentTransactions: vueRef([]),
            incomingFriends: vueRef(0),
            unreadCount: vueRef(0),
            overspentBudgetCount: vueRef(0),
            overdueSavingsGoalCount: vueRef(0),
            defaultDashboardView: vueRef(overview.view),
            showWidget: (widget: string) => !overview.hidden.includes(widget),
            categoryById: () => null,
            accountById: () => null
        })
    };
});

const { useUserSettingsStore } = await import('@/features/user-settings/stores/user-settings-store');
const { useDashboardMonth } = await import('@/features/dashboard/composables/useDashboardMonth');
const { default: DashboardContent } = await import('@/features/dashboard/components/DashboardContent.vue');

beforeEach(() => {
    createTestPinia();
    apis.month.mockReset();
    apis.month.mockResolvedValue(null);
    apis.expenses.mockResolvedValue({ items: [] });
    apis.incomes.mockResolvedValue({ items: [] });
});

afterEach(() => {
    vi.useRealTimers();
});

describe('« aujourd’hui » du tableau de bord dans le fuseau des réglages', () => {
    it('`monthToDateRanges` accepte le jour calculé dans le fuseau de l’utilisateur', () => {
        expect(monthToDateRanges('2026-04-01')).toEqual({
            current: { from: '2026-04-01', to: '2026-04-01' },
            previous: { from: '2026-03-01', to: '2026-03-01' }
        });
        expect(daysFromToday('2026-04-02', '2026-04-01')).toBe(1);
        expect(daysFromToday('2026-03-31', '2026-04-01')).toBe(-1);
    });

    it('le mois en cours et les échéances partent du jour du fuseau réglé, pas de celui du navigateur', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        // 16:00 UTC le 31 mars : déjà le 1er avril à Tokyo, encore le 31 mars en Europe et en Amérique.
        vi.setSystemTime(new Date('2026-03-31T16:00:00Z'));
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, timezone: 'Asia/Tokyo' };

        let result: ReturnType<typeof useDashboardMonth> | null = null;
        mount(
            defineComponent({
                setup() {
                    result = useDashboardMonth(ref('CHF'));
                    return () => h('div');
                }
            })
        );

        expect(result!.today).toBe('2026-04-01');
        expect(result!.ranges.current).toEqual({ from: '2026-04-01', to: '2026-04-01' });
        expect(result!.upcomingRange).toEqual({ from: '2026-04-01', to: '2026-05-01' });
    });

    it('horizon des échéances réglé (`dashboardUpcomingDays`)', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-03T10:00:00Z'));
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, timezone: 'Europe/Zurich', dashboardUpcomingDays: 60 };

        let result: ReturnType<typeof useDashboardMonth> | null = null;
        mount(
            defineComponent({
                setup() {
                    result = useDashboardMonth(ref('CHF'));
                    return () => h('div');
                }
            })
        );

        expect(result!.upcomingRange).toEqual({ from: '2026-12-03', to: '2027-02-01' });
    });
});

describe('mois financier du tableau de bord', () => {
    function mountMonth() {
        let result: ReturnType<typeof useDashboardMonth> | null = null;
        mount(
            defineComponent({
                setup() {
                    result = useDashboardMonth(ref('CHF'));
                    return () => h('div');
                }
            })
        );
        return result!;
    }

    it('S = 25 : le 3 décembre est dans la période du 25 novembre au 24 décembre', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-03T10:00:00Z'));
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, timezone: 'Europe/Zurich', financialMonthStartDay: 25 };

        const month = mountMonth();
        expect(month.periods.current).toEqual({ from: '2026-11-25', to: '2026-12-24' });
        expect(month.ranges.current).toEqual({ from: '2026-11-25', to: '2026-12-03' });
        await vi.waitFor(() => expect(apis.month).toHaveBeenCalledTimes(2));
        expect(apis.month).toHaveBeenCalledWith('2026-11', 'CHF', '2026-12-03');
        expect(apis.month).toHaveBeenCalledWith('2026-10', 'CHF', '2026-11-02');
    });

    it('S = 1 : mois civil, appels inchangés', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-03T10:00:00Z'));
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, timezone: 'Europe/Zurich' };

        const month = mountMonth();
        expect(month.periods.current).toEqual({ from: '2026-12-01', to: '2026-12-31' });
        await vi.waitFor(() => expect(apis.month).toHaveBeenCalledTimes(2));
        expect(apis.month).toHaveBeenCalledWith('2026-12', 'CHF', '2026-12-03');
        expect(apis.month).toHaveBeenCalledWith('2026-11', 'CHF', '2026-11-03');
    });
});

describe('vue par défaut du tableau de bord', () => {
    function mountWith(view: DefaultDashboardView, hidden: string[] = []) {
        overview.view = view;
        overview.hidden = hidden;
        return mount(DashboardContent, {
            global: {
                stubs: {
                    RouterLink: { template: '<a><slot /></a>' },
                    MonthRemainingCard: { name: 'MonthRemainingCard', template: '<div class="stub-remaining" />' },
                    DashboardBudgetsCard: { name: 'DashboardBudgetsCard', template: '<div class="stub-budgets" />' },
                    DashboardCalendarCard: true,
                    DashboardSavingsGoalsCard: true,
                    AppAlert: true
                }
            }
        });
    }

    /** Ordre des blocs de la colonne principale. */
    function mainOrder(wrapper: ReturnType<typeof mountWith>): string[] {
        const main = wrapper.find('.dash-col--main').element;
        return [...main.children].map((child) => {
            if (child.classList.contains('stub-remaining')) return 'remaining';
            if (child.classList.contains('stub-budgets')) return 'budgets';
            return child.querySelector('h2')?.textContent ?? '?';
        });
    }

    it('`overview` : reste du mois, transactions récentes puis dépenses', () => {
        expect(mainOrder(mountWith('overview'))).toEqual(['remaining', 'dashboard.recent.title', 'dashboard.spending.title']);
    });

    it('`budget` : les budgets passent dans la colonne principale', () => {
        expect(mainOrder(mountWith('budget'))).toEqual(['remaining', 'budgets', 'dashboard.recent.title', 'dashboard.spending.title']);
    });

    it('`transactions` : les transactions récentes passent en tête', () => {
        expect(mainOrder(mountWith('transactions'))).toEqual(['dashboard.recent.title', 'remaining', 'dashboard.spending.title']);
    });

    it('widgets masqués (`dashboardHiddenWidgets`) : retirés des deux colonnes, quelle que soit la vue', () => {
        const wrapper = mountWith('budget', ['remaining', 'budgets', 'spending', 'accounts']);
        expect(mainOrder(wrapper)).toEqual(['dashboard.recent.title']);
        const side = wrapper.find('.dash-col--side').text();
        expect(side).toContain('dashboard.upcoming.title');
        expect(side).not.toContain('dashboard.accounts.title');
    });
});
