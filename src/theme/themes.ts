import { BLUE_THEME, AQUA_THEME, PURPLE_THEME, GREEN_THEME, CYAN_THEME, ORANGE_THEME } from '@/theme/LightTheme';
import {
    DARK_BLUE_THEME,
    DARK_AQUA_THEME,
    DARK_ORANGE_THEME,
    DARK_PURPLE_THEME,
    DARK_GREEN_THEME,
    DARK_CYAN_THEME
} from '@/theme/DarkTheme';
import type { ThemeTypes } from '@/types/themeTypes/ThemeType';

/**
 * Les 12 thèmes de l'application, dans l'ordre de la feuille de style (celui de la configuration de Vuetify).
 * Source unique pour Vuetify (`plugins/vuetify.ts`) et pour le moteur maison (`theme/engine`), tant que les deux cohabitent.
 */
export const APP_THEMES: Record<string, ThemeTypes> = {
    BLUE_THEME,
    AQUA_THEME,
    PURPLE_THEME,
    GREEN_THEME,
    CYAN_THEME,
    ORANGE_THEME,

    DARK_BLUE_THEME,
    DARK_AQUA_THEME,
    DARK_ORANGE_THEME,
    DARK_PURPLE_THEME,
    DARK_GREEN_THEME,
    DARK_CYAN_THEME
};

/** Thème global (`defaultTheme` de Vuetify) : variables posées sur `:root`. */
export const DEFAULT_THEME = 'BLUE_THEME';
