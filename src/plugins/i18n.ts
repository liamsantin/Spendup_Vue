import { createI18n } from 'vue-i18n';
import messages from '@/utils/locales/messages';

/**
 * Langues de l'interface. L'allemand et l'italien portent la région (`de-CH`, `it-CH`) : la locale i18n sert aussi
 * aux formats `Intl` (montants 1’234.50, dates), qui doivent être suisses.
 */
export type AppLocale = 'fr' | 'en' | 'de-CH' | 'it-CH';

export const APP_LOCALES: AppLocale[] = ['fr', 'en', 'de-CH', 'it-CH'];

export function isAppLocale(value: unknown): value is AppLocale {
    return typeof value === 'string' && (APP_LOCALES as string[]).includes(value);
}

export const DEFAULT_LOCALE: AppLocale = 'fr';

export const i18n = createI18n({
    legacy: false,
    locale: DEFAULT_LOCALE,
    fallbackLocale: 'fr',
    messages,
    globalInjection: true,
    missingWarn: false,
    fallbackWarn: false
});

export function setI18nLocale(locale: AppLocale) {
    i18n.global.locale.value = locale;
    if (typeof document !== 'undefined') {
        document.documentElement.lang = locale;
    }
}
