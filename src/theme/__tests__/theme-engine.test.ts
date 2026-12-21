import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createTheme } from 'vuetify/lib/composables/theme.js';
import vuetify from '@/plugins/vuetify';
import { useAppSettingsStore } from '@/app/stores/app-settings-store';
import { appThemePlugin, appThemeStylesheet, installThemeStylesheet, THEME_STYLESHEET_ID, useAppTheme } from '@/theme/appTheme';
import { apcaContrast, getForeground, getLuma, parseColor } from '@/theme/engine/colors';
import { buildThemeStylesheet, resolveThemes, themeClassName } from '@/theme/engine/stylesheet';
import { APP_THEMES, DEFAULT_THEME } from '@/theme/themes';

/**
 * Moteur de thèmes maison (sortie de Vuetify, phase 1.2) : la feuille produite doit être celle de Vuetify, au caractère près.
 */

describe('moteur de thèmes : même feuille que Vuetify', () => {
    it('les 12 thèmes de l’application, avec la configuration de l’application', () => {
        expect(appThemeStylesheet()).toBe(vuetify.theme.styles.value);
    });

    it('chaque thème comme thème global (variables de :root, color-scheme sombre)', () => {
        for (const name of Object.keys(APP_THEMES)) {
            const reference = createTheme({ defaultTheme: name, themes: APP_THEMES });
            expect(buildThemeStylesheet(APP_THEMES, name), name).toBe(reference.styles.value);
        }
    });

    it('couleurs abrégées, variables couleur et thème sans `dark`', () => {
        const themes = {
            A: {
                colors: { primary: '#abc', secondary: '#AABBCCDD', textPrimary: '#000' },
                variables: { 'border-color': '#123456', 'x-ratio': 0.5 }
            },
            B: { dark: true, colors: { primary: '#fafafa', 'on-primary': '#111111' } }
        };
        expect(buildThemeStylesheet(themes, 'B')).toBe(createTheme({ defaultTheme: 'B', themes }).styles.value);
    });
});

describe('moteur de thèmes : calculs de couleur', () => {
    it('lit #rgb, #rgba, #rrggbb, #rrggbbaa et les entiers', () => {
        expect(parseColor('#abc')).toEqual({ r: 170, g: 187, b: 204 });
        expect(parseColor('#abcd')).toEqual({ r: 170, g: 187, b: 204 });
        expect(parseColor('5D87FF')).toEqual({ r: 93, g: 135, b: 255 });
        expect(parseColor('#5D87FF80')).toEqual({ r: 93, g: 135, b: 255 });
        expect(parseColor(0xffffff)).toEqual({ r: 255, g: 255, b: 255 });
    });

    it('refuse les formes non prises en charge', () => {
        expect(() => parseColor('rgb(1, 2, 3)')).toThrow(TypeError);
        expect(() => parseColor('#12345')).toThrow(TypeError);
    });

    it('luminance, contraste et texte lisible', () => {
        expect(getLuma('#ffffff')).toBeCloseTo(1, 3);
        expect(getLuma('#000000')).toBe(0);
        expect(apcaContrast(parseColor(0), parseColor(0))).toBe(0);
        expect(getForeground(parseColor('#5D87FF'))).toBe('#fff');
        expect(getForeground(parseColor('#F4F5F8'))).toBe('#000');
    });

    it('thèmes complétés : thèmes de base de Vuetify en tête, couleurs `on-*` calculées', () => {
        const resolved = resolveThemes(APP_THEMES);
        expect(Object.keys(resolved)).toEqual(['light', 'dark', ...Object.keys(APP_THEMES)]);
        expect(resolved.BLUE_THEME.colors['on-primary']).toBe('#fff');
        expect(resolved.DARK_BLUE_THEME.dark).toBe(true);
        expect(themeClassName('DARK_AQUA_THEME')).toBe('v-theme--DARK_AQUA_THEME');
    });
});

describe('moteur de thèmes : feuille injectée et thème courant', () => {
    afterEach(() => document.getElementById(THEME_STYLESHEET_ID)?.remove());

    it('pose la feuille une seule fois, en fin de <head>, après celle de Vuetify', () => {
        const app = createApp({ render: () => null });
        app.use(vuetify).use(appThemePlugin);
        const styles = [...document.head.querySelectorAll('style')];
        const ours = document.getElementById(THEME_STYLESHEET_ID);
        expect(ours?.textContent).toBe(vuetify.theme.styles.value);
        expect(styles.indexOf(ours as HTMLStyleElement)).toBe(
            styles.indexOf(document.getElementById('vuetify-theme-stylesheet') as HTMLStyleElement) + 1
        );
        expect(installThemeStylesheet()).toBe(ours);
        expect(document.querySelectorAll(`#${THEME_STYLESHEET_ID}`)).toHaveLength(1);
    });

    it('suit le thème du store (bascule clair / sombre et couleurs)', () => {
        setActivePinia(createPinia());
        const settings = useAppSettingsStore();
        settings.SET_THEME(DEFAULT_THEME);
        const theme = useAppTheme();
        expect(theme.themeClass.value).toBe('v-theme--BLUE_THEME');
        expect(theme.isDark.value).toBe(false);
        settings.SET_THEME('DARK_GREEN_THEME');
        expect(theme.name.value).toBe('DARK_GREEN_THEME');
        expect(theme.themeClass.value).toBe('v-theme--DARK_GREEN_THEME');
        expect(theme.isDark.value).toBe(true);
    });
});
