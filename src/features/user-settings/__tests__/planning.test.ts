import { afterEach, describe, expect, it } from 'vitest';
import {
    clampPlanningValue,
    invalidPlanningFields,
    isQuietHour,
    isValidModuleList,
    isValidPlanningValue,
    normalizePlanningSettings,
    sanitizeModuleIds,
    withSettingsDefaults
} from '@/features/user-settings/planning';
import { cloneSettings, diffSettings, settingsEqual } from '@/features/user-settings/mappers';
import {
    setDisplayPreferences,
    userBudgetAlertThreshold,
    userDueSoonDays,
    userFinancialMonthStartDay,
    userForecastAverageMonths,
    userLowBalanceThreshold
} from '@/features/user-settings/display-preferences';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';
import { homePagePath } from '@/features/user-settings/home-page';

describe('réglages de planification : défauts', () => {
    it('défauts alignés sur l’API', () => {
        expect(USER_SETTINGS_DEFAULTS).toMatchObject({
            budgetAlertThreshold: 80,
            lowBalanceThreshold: 0,
            dueSoonDays: 7,
            forecastAverageMonths: 3,
            financialMonthStartDay: 1,
            importDateWindowDays: 7,
            importAmountTolerancePercent: 10,
            overdueGraceDays: 0,
            reminderHour: 8,
            dashboardHiddenWidgets: [],
            dashboardItemCount: 5,
            dashboardUpcomingDays: 30,
            hiddenModules: [],
            navOrder: []
        });
    });

    it('une réponse sans les nouveaux champs (API plus ancienne) prend les défauts', () => {
        const { hiddenModules, navOrder, budgetAlertThreshold, ...older } = USER_SETTINGS_DEFAULTS;
        void hiddenModules;
        void navOrder;
        void budgetAlertThreshold;
        const merged = withSettingsDefaults({ ...older, dueSoonDays: null as unknown as number });
        expect(merged.budgetAlertThreshold).toBe(80);
        expect(merged.dueSoonDays).toBe(7);
        expect(withSettingsDefaults(older)).toMatchObject({ overdueGraceDays: 0, reminderHour: 8, importDateWindowDays: 7 });
        expect(merged.hiddenModules).toEqual([]);
        expect(merged.navOrder).toEqual([]);
    });
});

describe('réglages de planification : bornes et validation', () => {
    it.each([
        ['budgetAlertThreshold', 50, 100, 49, 101, 80.5],
        ['dueSoonDays', 1, 60, 0, 61, 7.5],
        ['forecastAverageMonths', 1, 12, 0, 13, 2.5],
        ['financialMonthStartDay', 1, 28, 0, 29, 1.5],
        ['importDateWindowDays', 1, 30, 0, 31, 7.5],
        ['importAmountTolerancePercent', 0, 50, -1, 51, 10.5],
        ['overdueGraceDays', 0, 30, -1, 31, 2.5],
        ['reminderHour', 0, 23, -1, 24, 8.5],
        ['dashboardItemCount', 3, 20, 2, 21, 5.5],
        ['dashboardUpcomingDays', 7, 90, 6, 91, 30.5]
    ] as const)('%s : %d–%d entier', (key, min, max, below, above, fraction) => {
        expect(isValidPlanningValue(key, min)).toBe(true);
        expect(isValidPlanningValue(key, max)).toBe(true);
        expect(isValidPlanningValue(key, below)).toBe(false);
        expect(isValidPlanningValue(key, above)).toBe(false);
        expect(isValidPlanningValue(key, fraction)).toBe(false);
        expect(isValidPlanningValue(key, '')).toBe(false);
        expect(clampPlanningValue(key, below)).toBe(min);
        expect(clampPlanningValue(key, above)).toBe(max);
        expect(clampPlanningValue(key, '')).toBe(USER_SETTINGS_DEFAULTS[key]);
    });

    it('solde plancher : 0 à 1 000 000 000, deux décimales', () => {
        expect(isValidPlanningValue('lowBalanceThreshold', 0)).toBe(true);
        expect(isValidPlanningValue('lowBalanceThreshold', 250.55)).toBe(true);
        expect(isValidPlanningValue('lowBalanceThreshold', 1_000_000_000)).toBe(true);
        expect(isValidPlanningValue('lowBalanceThreshold', -1)).toBe(false);
        expect(isValidPlanningValue('lowBalanceThreshold', 1_000_000_000.01)).toBe(false);
        expect(isValidPlanningValue('lowBalanceThreshold', 1.005)).toBe(false);
        expect(clampPlanningValue('lowBalanceThreshold', 12.345)).toBe(12.35);
        expect(clampPlanningValue('lowBalanceThreshold', -5)).toBe(0);
    });

    it('listes du menu : motif, sans doublon, 30 au plus, jamais `dashboard` masqué', () => {
        expect(isValidModuleList(['finances', 'real-estate'])).toBe(true);
        expect(isValidModuleList(['Finances'])).toBe(false);
        expect(isValidModuleList(['compoundInterest'])).toBe(false);
        expect(isValidModuleList(['1abc'])).toBe(false);
        expect(isValidModuleList([`a${'b'.repeat(40)}`])).toBe(false);
        expect(isValidModuleList(['tools', 'tools'])).toBe(false);
        expect(isValidModuleList(Array.from({ length: 31 }, (_, i) => `m${i}`))).toBe(false);
        expect(isValidModuleList(['dashboard'])).toBe(true);
        expect(isValidModuleList(['dashboard'], true)).toBe(false);
        expect(sanitizeModuleIds(['tools', 'dashboard', 'tools', 'Bad', 3], true)).toEqual(['tools']);
    });

    it('signale les champs refusés par l’API, et seulement les clés présentes', () => {
        expect(
            invalidPlanningFields({ budgetAlertThreshold: 40, dueSoonDays: 14, hiddenModules: ['dashboard'], navOrder: ['a', 'a'] })
        ).toEqual(['budgetAlertThreshold', 'hiddenModules', 'navOrder']);
        expect(invalidPlanningFields({ locale: 'fr-CH' })).toEqual([]);
    });

    it('normalise avant envoi : bornes et listes nettoyées', () => {
        const next = normalizePlanningSettings({
            ...USER_SETTINGS_DEFAULTS,
            budgetAlertThreshold: 120,
            financialMonthStartDay: 31,
            hiddenModules: ['dashboard', 'tools'],
            navOrder: ['wealth', 'wealth', 'finances'],
            dashboardHiddenWidgets: ['spending', 'spending', 'Bad']
        });
        expect(next.dashboardHiddenWidgets).toEqual(['spending']);
        expect(invalidPlanningFields({ dashboardHiddenWidgets: ['recent', 'recent'] })).toEqual(['dashboardHiddenWidgets']);
        expect(next).toMatchObject({
            budgetAlertThreshold: 100,
            financialMonthStartDay: 28,
            hiddenModules: ['tools'],
            navOrder: ['wealth', 'finances']
        });
    });
});

describe('page d’accueil, heures calmes, saisie par défaut', () => {
    it('page d’accueil : adresse de chaque page, tableau de bord pour une valeur inconnue', () => {
        expect(homePagePath('calendar')).toBe('/app/calendrier');
        expect(homePagePath('recurring')).toBe('/app/finances/recurrences/echeances');
        expect(homePagePath('settings')).toBe('/app');
        expect(normalizePlanningSettings({ ...USER_SETTINGS_DEFAULTS, homePage: 'x' as never }).homePage).toBe('dashboard');
    });

    it('heures calmes : plage du jour, plage qui passe minuit, désactivées si incomplètes ou égales', () => {
        expect(isQuietHour(13, 12, 14)).toBe(true);
        expect(isQuietHour(14, 12, 14)).toBe(false);
        expect(isQuietHour(23, 22, 7)).toBe(true);
        expect(isQuietHour(3, 22, 7)).toBe(true);
        expect(isQuietHour(7, 22, 7)).toBe(false);
        expect(isQuietHour(3, null, 7)).toBe(false);
        expect(isQuietHour(3, 7, 7)).toBe(false);
        expect(normalizePlanningSettings({ ...USER_SETTINGS_DEFAULTS, quietHoursStart: 22, quietHoursEnd: null })).toMatchObject({
            quietHoursStart: null,
            quietHoursEnd: null
        });
    });

    it('calques du calendrier, période de budget et interrupteurs normalisés', () => {
        const next = normalizePlanningSettings({
            ...USER_SETTINGS_DEFAULTS,
            calendarHiddenLayers: ['events', 'recurringExpense', 'events', 'bad key'],
            defaultBudgetPeriod: 'quotidien' as never,
            showCents: undefined as never,
            rememberListFilters: 'yes' as never
        });
        expect(next).toMatchObject({
            calendarHiddenLayers: ['events', 'recurringExpense'],
            defaultBudgetPeriod: 'mensuel',
            showCents: true,
            rememberListFilters: false
        });
    });

    it('PATCH : les deux heures calmes partent ensemble ; identifiants vides ramenés à null', () => {
        const base = cloneSettings({ ...USER_SETTINGS_DEFAULTS, quietHoursStart: 22, quietHoursEnd: 7 });
        expect(diffSettings({ ...base, quietHoursEnd: 6 }, base)).toEqual({ quietHoursStart: 22, quietHoursEnd: 6 });
        expect(
            normalizePlanningSettings({ ...base, defaultExpenseCategoryPublicId: '  ', defaultPaymentMethodPublicId: ' pm ' })
        ).toMatchObject({
            defaultExpenseCategoryPublicId: null,
            defaultPaymentMethodPublicId: 'pm'
        });
    });
});

describe('brouillon : listes comparées par valeur', () => {
    it('égalité, copie et PATCH des listes', () => {
        const base = cloneSettings(USER_SETTINGS_DEFAULTS);
        const same = cloneSettings(base);
        expect(same.hiddenModules).not.toBe(base.hiddenModules);
        expect(same.dashboardHiddenWidgets).not.toBe(base.dashboardHiddenWidgets);
        expect(settingsEqual(base, same)).toBe(true);

        same.hiddenModules = ['tools'];
        expect(settingsEqual(base, same)).toBe(false);
        expect(diffSettings(same, base)).toEqual({ hiddenModules: ['tools'] });
    });
});

describe('copie réactive des réglages de planification', () => {
    afterEach(() => setDisplayPreferences(null));

    it('valeurs des réglages, défaut si absent ou hors bornes', () => {
        setDisplayPreferences({
            budgetAlertThreshold: 60,
            lowBalanceThreshold: 500,
            dueSoonDays: 14,
            forecastAverageMonths: 6,
            financialMonthStartDay: 25
        });
        expect([
            userBudgetAlertThreshold(),
            userLowBalanceThreshold(),
            userDueSoonDays(),
            userForecastAverageMonths(),
            userFinancialMonthStartDay()
        ]).toEqual([60, 500, 14, 6, 25]);

        setDisplayPreferences({ budgetAlertThreshold: 10, financialMonthStartDay: 30 });
        expect(userBudgetAlertThreshold()).toBe(80);
        expect(userFinancialMonthStartDay()).toBe(1);
        expect(userDueSoonDays()).toBe(7);
    });
});
