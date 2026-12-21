import { computed, type ComputedRef, type Plugin } from 'vue';
import { useAppSettingsStore } from '@/app/stores/app-settings-store';
import { buildThemeStylesheet, resolveThemes, themeClassName } from '@/theme/engine/stylesheet';
import { APP_THEMES, DEFAULT_THEME } from '@/theme/themes';

/**
 * Moteur de thèmes maison (sortie de Vuetify, phase 1.2).
 *
 * - La feuille des 12 thèmes est injectée par `appThemePlugin`, juste après celle de Vuetify (installé juste avant) :
 *   même texte, même place dans la cascade. Les deux cohabitent jusqu'au retrait des styles de Vuetify (phase 7).
 * - Le thème courant vient de `useAppSettingsStore` (`actTheme`, choisi par `features/user-settings/mappers.ts`).
 *   Sa classe est encore posée par `<v-app :theme>` (coquille et banc) jusqu'au remplacement de `v-app` (phase 6) :
 *   `useAppTheme().themeClass` la donnera alors.
 */

export const THEME_STYLESHEET_ID = 'app-theme-stylesheet';

const RESOLVED_THEMES = resolveThemes(APP_THEMES);

/** Texte de la feuille des thèmes, identique à celle de Vuetify. */
export function appThemeStylesheet(): string {
    return buildThemeStylesheet(APP_THEMES, DEFAULT_THEME);
}

/** Pose (ou remet) la feuille des thèmes en fin de `<head>`. */
export function installThemeStylesheet(doc: Document = document): HTMLStyleElement {
    let style = doc.getElementById(THEME_STYLESHEET_ID) as HTMLStyleElement | null;
    if (!style) {
        style = doc.createElement('style');
        style.id = THEME_STYLESHEET_ID;
        style.type = 'text/css';
        doc.head.appendChild(style);
    }
    style.textContent = appThemeStylesheet();
    return style;
}

/** À installer juste après Vuetify (`app.use(vuetify).use(appThemePlugin)`). */
export const appThemePlugin: Plugin = {
    install() {
        if (typeof document !== 'undefined') installThemeStylesheet();
    }
};

export interface AppTheme {
    /** Nom du thème courant (`BLUE_THEME`, `DARK_AQUA_THEME`…). */
    name: ComputedRef<string>;
    /** Classe à poser sur la racine du thème (`v-theme--<NOM>`). */
    themeClass: ComputedRef<string>;
    /** Thème sombre. */
    isDark: ComputedRef<boolean>;
}

export function useAppTheme(): AppTheme {
    const settings = useAppSettingsStore();
    const name = computed(() => settings.actTheme);
    return {
        name,
        themeClass: computed(() => themeClassName(name.value)),
        isDark: computed(() => RESOLVED_THEMES[name.value]?.dark ?? false)
    };
}
