import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';

describe('useAppSettingsStore', () => {
    beforeEach(() => {
        localStorage.clear();
        createTestPinia();
        vi.resetModules();
    });

    it("SET_THEME n'écrit rien dans le localStorage (le thème vient des réglages serveur)", async () => {
        const { useAppSettingsStore } = await import('@/app/stores/app-settings-store');
        const store = useAppSettingsStore();

        store.SET_THEME('DARK_BLUE_THEME');
        expect(store.actTheme).toBe('DARK_BLUE_THEME');
        expect(localStorage.length).toBe(0);
    });

    it('ignore un thème inconnu', async () => {
        const { useAppSettingsStore } = await import('@/app/stores/app-settings-store');
        const store = useAppSettingsStore();
        store.SET_THEME('NOT_A_THEME');
        expect(store.actTheme).toBe('BLUE_THEME');
    });

    it("supprime l'ancienne clé locale de mise en page au démarrage", async () => {
        localStorage.setItem('spendup_app_settings', JSON.stringify({ v: 1, actTheme: 'DARK_AQUA_THEME', boxed: false }));
        const { useAppSettingsStore } = await import('@/app/stores/app-settings-store');
        const store = useAppSettingsStore();
        expect(store.actTheme).toBe('BLUE_THEME');
        expect(localStorage.getItem('spendup_app_settings')).toBeNull();
    });

    it('SET_LOCALE reste en mémoire', async () => {
        const { useAppSettingsStore } = await import('@/app/stores/app-settings-store');
        const store = useAppSettingsStore();

        store.SET_LOCALE('en');
        expect(store.locale).toBe('en');
        expect(localStorage.length).toBe(0);
    });
});
