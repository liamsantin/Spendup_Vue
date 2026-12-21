import { createVuetify } from 'vuetify';
import 'vuetify/styles';
// Copie maison des règles de `vuetify/styles` utilisées (base, typographie, utilitaires), juste après l'original :
// même place dans la cascade. Générée par `scripts/build-vuetify-base-css.mjs` (phases 1.3 et 1.4).
import '@/scss/vuetify-base.css';
import { mdi } from 'vuetify/iconsets/mdi-svg';
import { DEFAULT_LOCALE } from '@/plugins/i18n';

import { VUETIFY_MESSAGES } from '@/utils/locales/vuetify-messages';
import { MDI_ALIASES } from '@/theme/icons';
import { APP_THEMES, DEFAULT_THEME } from '@/theme/themes';

/**
 * Icônes Vuetify en SVG inline (aliases) — pas de webfont `@mdi/font` (~1 Mo+). Tracés maison (`theme/icons`, phase 1.5) :
 * ceux de `vuetify/iconsets/mdi-svg` que les composants utilisés appellent, repris tels quels.
 * Composants / directives auto-importés via `vite-plugin-vuetify`.
 */
const vuetify = createVuetify({
    icons: {
        defaultSet: 'mdi',
        aliases: MDI_ALIASES,
        sets: { mdi }
    },

    locale: {
        locale: DEFAULT_LOCALE,
        fallback: 'en',
        // Textes de Vuetify utilisés, repris tels quels (phase 1.6).
        messages: VUETIFY_MESSAGES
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

    // Mêmes thèmes que le moteur maison (`theme/engine`), qui produit la même feuille (phase 1.2).
    theme: {
        defaultTheme: DEFAULT_THEME,
        themes: APP_THEMES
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
