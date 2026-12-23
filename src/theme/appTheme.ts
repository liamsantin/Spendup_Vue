import { computed, type ComputedRef, type Plugin } from 'vue';
import { useAppSettingsStore } from '@/app/stores/app-settings-store';
import { buildThemeStylesheet, resolveThemes, themeClassName } from '@/theme/engine/stylesheet';
import { APP_THEMES, DEFAULT_THEME } from '@/theme/themes';

/**
 * Thèmes de l'application.
 *
 * - `appThemePlugin` pose en fin de `<head>` la feuille des 12 thèmes, produite par `theme/engine`.
 * - Le thème courant vient de `useAppSettingsStore` (`actTheme`, choisi par `features/user-settings/mappers.ts`) ;
 *   `<AppRoot :theme>` pose sa classe, que les surcouches reprennent.
 */

export const THEME_STYLESHEET_ID = 'app-theme-stylesheet';

const RESOLVED_THEMES = resolveThemes(APP_THEMES);

/** Texte de la feuille des thèmes. */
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

export const appThemePlugin: Plugin = {
    install() {
        if (typeof document !== 'undefined') installThemeStylesheet();
    }
};

export interface AppTheme {
    /** Nom du thème courant (`BLUE_THEME`, `DARK_AQUA_THEME`…). */
    name: ComputedRef<string>;
    /** Classe à poser sur la racine du thème (`app-theme--<NOM>`). */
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
