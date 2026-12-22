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
 * Les 12 thèmes de l'application, dans l'ordre de la feuille de style .
 * Source unique, lue par le moteur de thèmes (`theme/engine`).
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

/** Thème global : variables posées sur `:root`. */
export const DEFAULT_THEME = 'BLUE_THEME';
