import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { handleDemoRequest } from '@/features/demo/handle';
import { resetDemoDb } from '@/features/demo/db';
import { USER_SETTINGS_DEFAULTS, type UserSettings, type UserSettingsPatch } from '@/features/user-settings/types';
import type { MonthInsights } from '@/features/dashboard/insights';
import type { TaxReminder } from '@/features/tax/types';

// Le store des réglages parle au mode démo, comme dans l'application (fonction posée après les imports).
const demo = vi.hoisted(() => ({ handle: null as null | ((method: string, url: string, body?: unknown) => unknown) }));

vi.mock('@/features/user-settings/api', () => ({
    userSettingsApi: {
        get: async () => demo.handle!('GET', '/api/settings') as UserSettings,
        patch: async (patch: UserSettingsPatch) => demo.handle!('PATCH', '/api/settings', patch) as UserSettings,
        put: async (body: UserSettings) => demo.handle!('PUT', '/api/settings', body) as UserSettings
    }
}));

demo.handle = handleDemoRequest;

vi.mock('@/features/user-settings/mappers', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/user-settings/mappers')>()),
    applyUserSettingsToRuntime: vi.fn()
}));

vi.mock('@/features/notifications/stores/notifications-store', () => ({
    useNotificationsStore: () => ({ syncRealtimePreference: vi.fn() })
}));

const { useUserSettingsStore } = await import('@/features/user-settings/stores/user-settings-store');
const { formatAccountBalance } = await import('@/features/accounts/format');
const { normalizeOverview } = await import('@/features/net-worth/format');
const {
    isoToVuetifyFirstDayOfWeek,
    resolveFormatLocale,
    setDisplayPreferences,
    userBudgetAlertThreshold,
    userCurrency,
    userDueSoonDays,
    userFinancialMonthStartDay,
    userFirstDayOfWeek
} = await import('@/features/user-settings/display-preferences');

describe('mode démo : réglages régionaux et masquage appliqués à l’affichage', () => {
    beforeEach(() => {
        resetDemoDb();
        createTestPinia();
    });

    afterEach(() => setDisplayPreferences(null));

    it('applique devise, locale, premier jour de semaine et masquage enregistrés', async () => {
        handleDemoRequest('PATCH', '/api/settings', {
            defaultCurrency: 'EUR',
            locale: 'de-CH',
            firstDayOfWeek: 7,
            hideSensitiveAmounts: true
        });

        const store = useUserSettingsStore();
        await store.ensureLoaded();

        expect(userCurrency()).toBe('EUR');
        // une réponse sans devise retombe sur celle de l'utilisateur, plus sur CHF
        expect(normalizeOverview({}).currency).toBe('EUR');
        expect(resolveFormatLocale('de-CH')).toBe('de-CH');
        expect(isoToVuetifyFirstDayOfWeek(userFirstDayOfWeek())).toBe(0);
        expect(formatAccountBalance(1200, 'EUR')).toBe('••••');
    });

    it('réafficher les montants depuis les Préférences les rend visibles sans recharger', async () => {
        handleDemoRequest('PATCH', '/api/settings', { hideSensitiveAmounts: true });
        const store = useUserSettingsStore();
        await store.ensureLoaded();
        expect(formatAccountBalance(1200, 'CHF')).toBe('••••');

        store.draft.hideSensitiveAmounts = false;
        await store.saveDraft();
        expect(formatAccountBalance(1200, 'CHF')).toBe('1’200.00 CHF');
    });
});

describe('mode démo : réglages de planification et menu', () => {
    beforeEach(() => {
        resetDemoDb();
        createTestPinia();
    });

    afterEach(() => setDisplayPreferences(null));

    it('expose les défauts des 7 nouveaux champs', () => {
        const settings = handleDemoRequest('GET', '/api/settings') as UserSettings;
        expect(settings).toMatchObject({
            budgetAlertThreshold: USER_SETTINGS_DEFAULTS.budgetAlertThreshold,
            lowBalanceThreshold: 0,
            dueSoonDays: 7,
            forecastAverageMonths: 3,
            financialMonthStartDay: 1,
            hiddenModules: [],
            navOrder: []
        });
    });

    it('refuse comme l’API les valeurs hors bornes et `dashboard` masqué', () => {
        expect(() => handleDemoRequest('PATCH', '/api/settings', { budgetAlertThreshold: 101 })).toThrow();
        expect(() => handleDemoRequest('PATCH', '/api/settings', { financialMonthStartDay: 29 })).toThrow();
        expect(() => handleDemoRequest('PATCH', '/api/settings', { lowBalanceThreshold: 1.234 })).toThrow();
        expect(() => handleDemoRequest('PATCH', '/api/settings', { hiddenModules: ['dashboard'] })).toThrow();
        expect(() => handleDemoRequest('PATCH', '/api/settings', { navOrder: ['wealth', 'wealth'] })).toThrow();
        expect((handleDemoRequest('GET', '/api/settings') as UserSettings).budgetAlertThreshold).toBe(80);
    });

    it('enregistre les réglages depuis les Préférences et les rend lisibles hors composant', async () => {
        const store = useUserSettingsStore();
        await store.ensureLoaded();
        Object.assign(store.draft, { budgetAlertThreshold: 60, dueSoonDays: 14, financialMonthStartDay: 25, hiddenModules: ['tools'] });
        await store.saveDraft();

        expect(handleDemoRequest('GET', '/api/settings')).toMatchObject({
            budgetAlertThreshold: 60,
            dueSoonDays: 14,
            hiddenModules: ['tools']
        });
        expect(userBudgetAlertThreshold()).toBe(60);
        expect(userDueSoonDays()).toBe(14);
        expect(userFinancialMonthStartDay()).toBe(25);
    });

    it('mois financier S = 25 : les insights couvrent du 25 au 24 et refusent une fin hors période', () => {
        handleDemoRequest('PATCH', '/api/settings', { financialMonthStartDay: 25 });
        const month = handleDemoRequest('GET', '/api/insights/month?month=2026-11') as MonthInsights;
        expect([month.from, month.to]).toEqual(['2026-11-25', '2026-12-24']);
        const toDate = handleDemoRequest('GET', '/api/insights/month?month=2026-11&to=2026-12-03') as MonthInsights;
        expect(toDate.to).toBe('2026-12-03');
        expect(() => handleDemoRequest('GET', '/api/insights/month?month=2026-11&to=2026-11-20')).toThrow();

        handleDemoRequest('PATCH', '/api/settings', { financialMonthStartDay: 1 });
        const civil = handleDemoRequest('GET', '/api/insights/month?month=2026-11') as MonthInsights;
        expect([civil.from, civil.to]).toEqual(['2026-11-01', '2026-11-30']);
    });

    it('échéance proche : une tranche d’impôt à 10 jours est rappelée avec 14 jours, pas avec 7', () => {
        const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
        handleDemoRequest('POST', '/api/tax-returns/TAX2026/installments', { competence: 'cantonal', dueDate: day(10), amount: 120 });
        const soon = () =>
            (handleDemoRequest('GET', '/api/tax-returns/TAX2026/reminders') as { items: TaxReminder[] }).items.filter(
                (item) => item.code === 'deadlineSoon' && item.amount === 120
            );

        expect(soon()).toHaveLength(0);
        handleDemoRequest('PATCH', '/api/settings', { dueSoonDays: 14 });
        expect(soon()).toHaveLength(1);
    });
});
