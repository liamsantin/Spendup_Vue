import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { NAV_MODULE_ID_PATTERN, USER_SETTINGS_DEFAULTS, type UserSettings } from '@/features/user-settings/types';

const { getSettings, patchSettings } = vi.hoisted(() => ({ getSettings: vi.fn(), patchSettings: vi.fn() }));

vi.mock('@/features/user-settings/api', () => ({
    userSettingsApi: {
        get: () => getSettings(),
        put: vi.fn(),
        patch: (body: unknown) => patchSettings(body)
    }
}));

vi.mock('@/features/user-settings/mappers', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/user-settings/mappers')>()),
    applyUserSettingsToRuntime: vi.fn()
}));

vi.mock('@/features/notifications/stores/notifications-store', () => ({
    useNotificationsStore: () => ({ syncRealtimePreference: vi.fn() })
}));

const { useUserSettingsStore } = await import('@/features/user-settings/stores/user-settings-store');
const {
    applyNavOrder,
    LEGACY_NAV_ORDER_STORAGE_KEY,
    mergeVisibleNavOrder,
    migrateLegacyNavOrder,
    PRIMARY_NAV_SECTIONS,
    useNavOrder,
    withoutHiddenNav
} = await import('../navOrder');
const { SHELL_NAV_IDS } = await import('../composables/useShellNav');

/** Ancienne clé locale de l'ordre du menu. */
const LEGACY_KEY = LEGACY_NAV_ORDER_STORAGE_KEY;

const items = PRIMARY_NAV_SECTIONS.map(({ id }) => ({ id }));
const ids = (list: { id: string }[]) => list.map((item) => item.id);

async function loadedStore(settings: Partial<UserSettings> = {}) {
    getSettings.mockResolvedValue({ ...USER_SETTINGS_DEFAULTS, ...settings });
    const store = useUserSettingsStore();
    await store.ensureLoaded();
    return store;
}

describe('sections du menu', () => {
    it('ids des sections connus du menu et acceptés par l’API', () => {
        const known: string[] = Object.values(SHELL_NAV_IDS);
        for (const { id } of PRIMARY_NAV_SECTIONS) {
            expect(known).toContain(id);
            expect(NAV_MODULE_ID_PATTERN.test(id), id).toBe(true);
        }
    });

    it('masque une section, jamais le tableau de bord', () => {
        expect(ids(withoutHiddenNav(items, ['wealth', 'dashboard']))).toEqual([
            'dashboard',
            'finances',
            'recurrences',
            'planning',
            'tools',
            'gestion',
            'network'
        ]);
        expect(ids(withoutHiddenNav(items, []))).toEqual(ids(items));
    });

    it('réordonner les sections visibles laisse les masquées à leur place', () => {
        expect(mergeVisibleNavOrder(['finances', 'wealth', 'tools', 'network'], ['network', 'finances', 'tools'])).toEqual([
            'network',
            'wealth',
            'finances',
            'tools'
        ]);
    });
});

describe('ordre du menu : réglage serveur', () => {
    beforeEach(() => {
        createTestPinia();
        getSettings.mockReset();
        patchSettings.mockReset();
        patchSettings.mockImplementation(async (patch: object) => ({ ...USER_SETTINGS_DEFAULTS, ...patch }));
        window.localStorage.removeItem(LEGACY_KEY);
    });

    afterEach(() => window.localStorage.removeItem(LEGACY_KEY));

    it('lit l’ordre dans les réglages et l’enregistre par PATCH, sans stockage local', async () => {
        await loadedStore({ navOrder: ['tools', 'wealth', 'finances'] });
        const nav = useNavOrder();
        expect(nav.savedOrder.value).toEqual(['tools', 'wealth', 'finances']);
        const order = ids(applyNavOrder(items, nav.savedOrder.value));
        expect(order.slice(0, 2)).toEqual(['dashboard', 'tools']);
        expect(order.indexOf('wealth')).toBeLessThan(order.indexOf('finances'));

        await nav.save(['network', 'finances']);
        expect(patchSettings).toHaveBeenCalledWith({ navOrder: ['network', 'finances'] });
        expect(nav.savedOrder.value).toEqual(['network', 'finances']);
        expect(window.localStorage.getItem(LEGACY_KEY)).toBeNull();
    });

    it('un échec du PATCH rend l’ordre du serveur', async () => {
        await loadedStore({ navOrder: ['tools'] });
        patchSettings.mockRejectedValueOnce(new Error('réseau'));
        const nav = useNavOrder();
        await nav.save(['network']);
        expect(nav.savedOrder.value).toEqual(['tools']);
    });

    it('migration : ancien ordre local envoyé une fois si l’ordre serveur est vide, puis clé supprimée', async () => {
        window.localStorage.setItem(LEGACY_KEY, JSON.stringify(['wealth', 'finances', 'Bad Id']));
        const store = await loadedStore();

        await expect(migrateLegacyNavOrder(store)).resolves.toBe(true);
        expect(patchSettings).toHaveBeenCalledTimes(1);
        expect(patchSettings).toHaveBeenCalledWith({ navOrder: ['wealth', 'finances'] });
        expect(store.current.navOrder).toEqual(['wealth', 'finances']);
        expect(window.localStorage.getItem(LEGACY_KEY)).toBeNull();

        await expect(migrateLegacyNavOrder(store)).resolves.toBe(false);
        expect(patchSettings).toHaveBeenCalledTimes(1);
    });

    it('migration : ordre serveur déjà présent → clé locale supprimée sans envoi', async () => {
        window.localStorage.setItem(LEGACY_KEY, JSON.stringify(['wealth']));
        const store = await loadedStore({ navOrder: ['tools'] });

        await expect(migrateLegacyNavOrder(store)).resolves.toBe(false);
        expect(patchSettings).not.toHaveBeenCalled();
        expect(window.localStorage.getItem(LEGACY_KEY)).toBeNull();
        expect(store.current.navOrder).toEqual(['tools']);
    });

    it('migration : envoi en échec → la clé reste pour un prochain essai', async () => {
        window.localStorage.setItem(LEGACY_KEY, JSON.stringify(['wealth']));
        const store = await loadedStore();
        patchSettings.mockRejectedValueOnce(new Error('réseau'));

        await expect(migrateLegacyNavOrder(store)).rejects.toThrow('réseau');
        expect(window.localStorage.getItem(LEGACY_KEY)).not.toBeNull();
    });
});
