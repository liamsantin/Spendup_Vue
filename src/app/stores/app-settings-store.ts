import { defineStore } from 'pinia';
import { ref } from 'vue';
import config from '@/config';
import { isAppLocale, setI18nLocale, type AppLocale } from '@/plugins/i18n';
import { APP_THEMES } from '@/theme/themes';

/** Ancienne clé locale (thème et mise en page) : n'est plus lue, supprimée au démarrage. */
const LEGACY_STORAGE_KEY = 'spendup_app_settings';

/** Les 12 thèmes de l'application (source unique : `theme/themes.ts`, partagée avec Vuetify et le moteur maison). */
export const KNOWN_THEMES: ReadonlySet<string> = new Set(Object.keys(APP_THEMES));

/**
 * État d'affichage d'exécution (thème Vuetify courant, langue de l'interface).
 * Rien n'est persisté localement : la source est le réglage serveur (`/api/settings`).
 */
export const useAppSettingsStore = defineStore('app-settings', () => {
    const actTheme = ref(config.actTheme);
    const locale = ref<AppLocale>('fr');

    function SET_THEME(payload: string) {
        if (!KNOWN_THEMES.has(payload)) return;
        actTheme.value = payload;
    }

    function SET_LOCALE(payload: AppLocale) {
        if (!isAppLocale(payload)) return;
        locale.value = payload;
        setI18nLocale(payload);
    }

    if (typeof window !== 'undefined') {
        try {
            localStorage.removeItem(LEGACY_STORAGE_KEY);
        } catch {
            // stockage indisponible : rien à nettoyer
        }
        setI18nLocale(locale.value);
    }

    return { actTheme, locale, SET_THEME, SET_LOCALE };
});
