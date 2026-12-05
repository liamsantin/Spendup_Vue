import { createI18n } from 'vue-i18n';
import messages, { localeLoaders, type MessageSchema } from '@/utils/locales/messages';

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
    // Seul `fr` est présent au départ ; les autres langues arrivent par `loadLocaleMessages`.
    messages: messages as unknown as Record<AppLocale, MessageSchema>,
    globalInjection: true,
    missingWarn: false,
    fallbackWarn: false
});

const loadedLocales = new Set<AppLocale>(['fr']);
const pendingLoads = new Map<AppLocale, Promise<void>>();

/** Charge les messages d'une langue (une seule fois). `fr` est déjà dans le bundle initial. */
export function loadLocaleMessages(locale: AppLocale): Promise<void> {
    if (loadedLocales.has(locale)) return Promise.resolve();
    const loader = localeLoaders[locale as keyof typeof localeLoaders];
    let pending = pendingLoads.get(locale);
    if (!pending) {
        pending = loader()
            .then((module) => {
                i18n.global.setLocaleMessage(locale, module.default as never);
                loadedLocales.add(locale);
            })
            .finally(() => pendingLoads.delete(locale));
        pendingLoads.set(locale, pending);
    }
    return pending;
}

function applyLocale(locale: AppLocale) {
    i18n.global.locale.value = locale;
    if (typeof document !== 'undefined') {
        document.documentElement.lang = locale;
    }
}

/**
 * Applique la langue. Si ses messages ne sont pas encore chargés, l'interface reste dans la langue courante
 * (repli français) jusqu'à leur arrivée, puis bascule ; un changement plus récent l'emporte.
 */
let latestRequest: AppLocale = DEFAULT_LOCALE;
export function setI18nLocale(locale: AppLocale): Promise<void> {
    latestRequest = locale;
    if (loadedLocales.has(locale)) {
        applyLocale(locale);
        return Promise.resolve();
    }
    return loadLocaleMessages(locale)
        .then(() => {
            if (latestRequest === locale) applyLocale(locale);
        })
        .catch(() => {
            // réseau indisponible : on garde la langue courante
        });
}
