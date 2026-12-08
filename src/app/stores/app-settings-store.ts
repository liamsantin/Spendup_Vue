import { defineStore } from 'pinia';
import { ref } from 'vue';
import config from '@/config';
import { isAppLocale, setI18nLocale, type AppLocale } from '@/plugins/i18n';

/** Ancienne clé locale (thème et mise en page) : n'est plus lue, supprimée au démarrage. */
const LEGACY_STORAGE_KEY = 'spendup_app_settings';

export const KNOWN_THEMES = new Set([
    'BLUE_THEME',
    'AQUA_THEME',
    'PURPLE_THEME',
    'GREEN_THEME',
    'CYAN_THEME',
    'ORANGE_THEME',
    'DARK_BLUE_THEME',
    'DARK_AQUA_THEME',
    'DARK_PURPLE_THEME',
    'DARK_GREEN_THEME',
    'DARK_CYAN_THEME',
    'DARK_ORANGE_THEME'
]);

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
