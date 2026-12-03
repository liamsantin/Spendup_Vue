import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import {
    currencyOrDefault,
    isoToVuetifyFirstDayOfWeek,
    MASKED_AMOUNT,
    resolveDefaultCurrency,
    resolveFormatLocale,
    sensitiveAmountsHidden,
    setDisplayPreferences,
    userCurrency,
    userFirstDayOfWeek
} from '@/features/user-settings/display-preferences';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';

vi.mock('@/features/user-settings/mappers', async () => {
    const actual = await vi.importActual<typeof import('@/features/user-settings/mappers')>('@/features/user-settings/mappers');
    return { ...actual, applyUserSettingsToRuntime: vi.fn() };
});

const { useUserSettingsStore } = await import('@/features/user-settings/stores/user-settings-store');

afterEach(() => setDisplayPreferences(null));

describe('devise par défaut', () => {
    it('repli unique sur la devise par défaut de l’application', () => {
        expect(resolveDefaultCurrency('EUR')).toBe('EUR');
        expect(resolveDefaultCurrency('XYZ')).toBe(USER_SETTINGS_DEFAULTS.defaultCurrency);
        expect(resolveDefaultCurrency(null)).toBe(USER_SETTINGS_DEFAULTS.defaultCurrency);
    });

    it('la devise d’une donnée prime, sinon celle de l’utilisateur', () => {
        setDisplayPreferences({ defaultCurrency: 'GBP' });
        expect(userCurrency()).toBe('GBP');
        expect(currencyOrDefault('USD')).toBe('USD');
        expect(currencyOrDefault(null)).toBe('GBP');
        expect(currencyOrDefault('  ')).toBe('GBP');
    });
});

describe('locale de format', () => {
    it('garde la région des réglages quand la langue de l’interface est la même', () => {
        setDisplayPreferences({ locale: 'fr-CH' });
        expect(resolveFormatLocale('fr')).toBe('fr-CH');
        expect(resolveFormatLocale()).toBe('fr-CH');
        setDisplayPreferences({ locale: 'de-CH' });
        expect(resolveFormatLocale('de-CH')).toBe('de-CH');
    });

    it('donne une locale complète si la langue affichée diffère des réglages', () => {
        setDisplayPreferences({ locale: 'de-CH' });
        expect(resolveFormatLocale('fr')).toBe('fr-CH');
        expect(resolveFormatLocale('en')).toBe('en-US');
        expect(resolveFormatLocale('it-CH')).toBe('it-CH');
    });

    it('ne laisse plus passer `fr-FR` pour les dates et pourcentages', () => {
        setDisplayPreferences({ locale: 'fr-CH' });
        const date = new Date(2026, 0, 5);
        expect(new Intl.NumberFormat(resolveFormatLocale('fr')).format(1234.5)).toBe(new Intl.NumberFormat('fr-CH').format(1234.5));
        expect(new Intl.DateTimeFormat(resolveFormatLocale('fr')).format(date)).toBe('05.01.2026');
    });
});

describe('premier jour de semaine', () => {
    it('convertit le codage ISO (1 = lundi … 7 = dimanche) en codage Vuetify (0 = dimanche)', () => {
        expect(isoToVuetifyFirstDayOfWeek(1)).toBe(1);
        expect(isoToVuetifyFirstDayOfWeek(6)).toBe(6);
        expect(isoToVuetifyFirstDayOfWeek(7)).toBe(0);
        expect(isoToVuetifyFirstDayOfWeek(0)).toBe(1);
        expect(isoToVuetifyFirstDayOfWeek(null)).toBe(1);
    });

    it('rejette une valeur hors ISO', () => {
        setDisplayPreferences({ firstDayOfWeek: 9 });
        expect(userFirstDayOfWeek()).toBe(USER_SETTINGS_DEFAULTS.firstDayOfWeek);
    });
});

describe('synchronisation avec le store des réglages', () => {
    beforeEach(() => {
        createTestPinia();
    });

    it('recopie devise, locale, masquage et premier jour de semaine dès qu’ils changent', () => {
        const store = useUserSettingsStore();
        expect(userCurrency()).toBe('CHF');
        expect(sensitiveAmountsHidden()).toBe(false);

        store.settings = {
            ...USER_SETTINGS_DEFAULTS,
            defaultCurrency: 'EUR',
            locale: 'de-CH',
            hideSensitiveAmounts: true,
            firstDayOfWeek: 7
        };
        expect(userCurrency()).toBe('EUR');
        expect(resolveFormatLocale('de-CH')).toBe('de-CH');
        expect(sensitiveAmountsHidden()).toBe(true);
        expect(userFirstDayOfWeek()).toBe(7);
        expect(MASKED_AMOUNT).toBe('••••');

        store.reset();
        expect(userCurrency()).toBe(USER_SETTINGS_DEFAULTS.defaultCurrency);
        expect(sensitiveAmountsHidden()).toBe(false);
        expect(userFirstDayOfWeek()).toBe(1);
    });
});
