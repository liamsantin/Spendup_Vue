import { createVuetify } from 'vuetify';
import 'vuetify/styles';
import { aliases, mdi } from 'vuetify/iconsets/mdi-svg';
import { de, en, fr, it } from 'vuetify/locale';
import { DEFAULT_LOCALE } from '@/plugins/i18n';

import { BLUE_THEME, AQUA_THEME, PURPLE_THEME, GREEN_THEME, CYAN_THEME, ORANGE_THEME } from '@/theme/LightTheme';
import {
    DARK_BLUE_THEME,
    DARK_AQUA_THEME,
    DARK_ORANGE_THEME,
    DARK_PURPLE_THEME,
    DARK_GREEN_THEME,
    DARK_CYAN_THEME
} from '@/theme/DarkTheme';

/**
 * Icônes Vuetify en SVG inline (aliases) — pas de webfont `@mdi/font` (~1 Mo+).
 * Composants / directives auto-importés via `vite-plugin-vuetify`.
 */
const vuetify = createVuetify({
    icons: {
        defaultSet: 'mdi',
        aliases,
        sets: { mdi }
    },

    locale: {
        locale: DEFAULT_LOCALE,
        fallback: 'en',
        messages: { fr, en, 'de-CH': de, 'it-CH': it }
    },

    // Locales de format par défaut (la région des réglages les remplace : `applyVuetifyDateLocale`).
    date: {
        locale: {
            fr: 'fr-CH',
            en: 'en-US',
            'de-CH': 'de-CH',
            'it-CH': 'it-CH'
        }
    },

    theme: {
        defaultTheme: 'BLUE_THEME',
        themes: {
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
        }
    },
    defaults: {
        VCard: {
            rounded: 'md'
        },
        VTextField: {
            variant: 'outlined',
            density: 'comfortable',
            color: 'primary'
        },
        VTextarea: {
            variant: 'outlined',
            density: 'comfortable',
            color: 'primary'
        },
        VSelect: {
            variant: 'outlined',
            density: 'comfortable',
            color: 'primary'
        },
        VListItem: {
            minHeight: '45px'
        },
        VTooltip: {
            location: 'top'
        }
    }
});

export default vuetify;

/**
 * Locale de format complète des réglages (`fr-CH`, `de-CH`…) pour les dates Vuetify (sélecteur de dates) :
 * remplace la locale associée à la langue de l'interface (prise en compte par les sélecteurs à leur création).
 */
export function applyVuetifyDateLocale(appLocale: string, formatLocale: string): void {
    vuetify.date.options.locale[appLocale] = formatLocale;
    vuetify.date.instance.locale = formatLocale;
}
