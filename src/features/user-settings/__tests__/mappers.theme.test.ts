import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppSettingsStore } from '@/app/stores/app-settings-store';
import { applyUserSettingsToRuntime, resolveDarkMode, resolveVuetifyTheme } from '@/features/user-settings/mappers';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';
import { createTestPinia } from '@/test/pinia';

function mockSystemDark(matches: boolean) {
    vi.stubGlobal(
        'matchMedia',
        vi.fn().mockImplementation(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
}

describe('themeActive', () => {
    beforeEach(() => {
        createTestPinia();
        vi.unstubAllGlobals();
    });

    it('resolveDarkMode : light, dark, system', () => {
        expect(resolveDarkMode('light', true)).toBe(false);
        expect(resolveDarkMode('dark', false)).toBe(true);
        expect(resolveDarkMode('system', true)).toBe(true);
        expect(resolveDarkMode('system', false)).toBe(false);
    });

    it('resolveVuetifyTheme : couleur du catalogue, sinon famille courante dans la bonne variante', () => {
        const s = { ...USER_SETTINGS_DEFAULTS, themeColor: '#763ebd', themeDarkColor: '#0074BA' };
        expect(resolveVuetifyTheme(s, false, 'BLUE_THEME')).toBe('PURPLE_THEME');
        expect(resolveVuetifyTheme(s, true, 'BLUE_THEME')).toBe('DARK_AQUA_THEME');

        const unknown = { ...USER_SETTINGS_DEFAULTS, themeColor: '#123456', themeDarkColor: '#123456' };
        expect(resolveVuetifyTheme(unknown, true, 'GREEN_THEME')).toBe('DARK_GREEN_THEME');
        expect(resolveVuetifyTheme(unknown, false, 'DARK_GREEN_THEME')).toBe('GREEN_THEME');
    });

    it('applyUserSettingsToRuntime passe en sombre selon le réglage', () => {
        mockSystemDark(false);
        const app = useAppSettingsStore();

        applyUserSettingsToRuntime({ ...USER_SETTINGS_DEFAULTS, themeActive: 'dark' });
        expect(app.actTheme).toBe('DARK_BLUE_THEME');

        applyUserSettingsToRuntime({ ...USER_SETTINGS_DEFAULTS, themeActive: 'light' });
        expect(app.actTheme).toBe('BLUE_THEME');
    });

    it('system suit prefers-color-scheme', () => {
        mockSystemDark(true);
        const app = useAppSettingsStore();
        applyUserSettingsToRuntime({ ...USER_SETTINGS_DEFAULTS, themeActive: 'system' });
        expect(app.actTheme).toBe('DARK_BLUE_THEME');
    });
});
