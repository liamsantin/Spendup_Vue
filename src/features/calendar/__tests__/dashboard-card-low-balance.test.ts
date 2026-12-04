import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createTestPinia } from '@/test/pinia';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';
import { MASKED_AMOUNT } from '@/features/user-settings/display-preferences';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({
        t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key),
        locale: ref('fr')
    })
}));
vi.mock('@/features/user-settings/mappers', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/user-settings/mappers')>()),
    applyUserSettingsToRuntime: vi.fn()
}));

const api = vi.hoisted(() => ({ occurrences: vi.fn(), preferences: vi.fn(), forecast: vi.fn() }));
vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));

const { useUserSettingsStore } = await import('@/features/user-settings/stores/user-settings-store');
const { default: DashboardCalendarCard } = await import('@/features/calendar/components/DashboardCalendarCard.vue');

const RouterLinkStub = { template: '<a class="router-link"><slot /></a>' };

async function mountCard(hideAmounts = false) {
    const wrapper = mount(DashboardCalendarCard, {
        props: { hideAmounts },
        global: { stubs: { RouterLink: RouterLinkStub } }
    });
    await flushPromises();
    return wrapper;
}

function riskText(wrapper: Awaited<ReturnType<typeof mountCard>>): string {
    return wrapper.find('.dash-cal__risk').exists() ? wrapper.get('.dash-cal__risk').text() : '';
}

beforeEach(() => {
    createTestPinia();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-31T10:00:00Z'));
    api.occurrences.mockResolvedValue({ items: [] });
    api.preferences.mockResolvedValue({ showProjectedBalance: true, discreetMode: false });
    api.forecast.mockResolvedValue({ days: [], firstRiskDate: '2026-04-05' });
});

afterEach(() => {
    vi.useRealTimers();
});

describe('alerte « solde plancher » de la carte calendrier et mode discret', () => {
    it('plancher réglé, montants visibles : « sous {montant} » affiche le montant', async () => {
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, lowBalanceThreshold: 500 };
        const text = riskText(await mountCard());
        expect(text).toContain('dashboard.calendar.riskBelow');
        expect(text).toContain('500');
        expect(text).not.toContain(MASKED_AMOUNT);
    });

    it('mode discret (`hideSensitiveAmounts`) : le montant du plancher est masqué', async () => {
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, lowBalanceThreshold: 500, hideSensitiveAmounts: true };
        const text = riskText(await mountCard());
        expect(text).toContain('dashboard.calendar.riskBelow');
        expect(text).toContain(MASKED_AMOUNT);
        expect(text).not.toContain('500');
    });

    it('montants masqués sur le tableau de bord (`hideAmounts`) : aucune alerte chiffrée', async () => {
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, lowBalanceThreshold: 500, hideSensitiveAmounts: true };
        const wrapper = await mountCard(true);
        expect(wrapper.find('.dash-cal__risk').exists()).toBe(false);
        expect(wrapper.text()).not.toContain('500');
    });

    it('plancher à 0 : message « négatif », sans montant', async () => {
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, lowBalanceThreshold: 0 };
        const text = riskText(await mountCard());
        expect(text).toContain('dashboard.calendar.risk ');
        expect(text).not.toContain('riskBelow');
    });

    it('mode discret du calendrier : la prévision n’est pas chargée', async () => {
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, lowBalanceThreshold: 500 };
        api.preferences.mockResolvedValue({ showProjectedBalance: true, discreetMode: true });
        const wrapper = await mountCard();
        expect(api.forecast).not.toHaveBeenCalled();
        expect(wrapper.find('.dash-cal__risk').exists()).toBe(false);
    });
});
