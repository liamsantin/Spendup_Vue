import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';

const { getSettings, putSettings, patchSettings, syncRealtimePreference } = vi.hoisted(() => ({
    getSettings: vi.fn(),
    putSettings: vi.fn(),
    patchSettings: vi.fn(),
    syncRealtimePreference: vi.fn()
}));

vi.mock('../../api', () => ({
    userSettingsApi: {
        get: () => getSettings(),
        put: (body: unknown) => putSettings(body),
        patch: (body: unknown) => patchSettings(body)
    }
}));

vi.mock('../../mappers', async () => {
    const actual = await vi.importActual<typeof import('../../mappers')>('../../mappers');
    return {
        ...actual,
        applyUserSettingsToRuntime: vi.fn()
    };
});

// Importé dynamiquement après une sauvegarde : mocké pour ne pas charger SignalR après la fin du test.
vi.mock('@/features/notifications/stores/notifications-store', () => ({
    useNotificationsStore: () => ({ syncRealtimePreference })
}));

import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';

describe('useUserSettingsStore draft', () => {
    beforeEach(() => {
        createTestPinia();
        getSettings.mockReset();
        putSettings.mockReset();
        patchSettings.mockReset();
        syncRealtimePreference.mockReset();
    });

    it('hydrate un brouillon unique et détecte le dirty', async () => {
        getSettings.mockResolvedValue({ ...USER_SETTINGS_DEFAULTS, locale: 'en-US' });
        const store = useUserSettingsStore();

        await store.ensureLoaded();

        expect(store.draftReady).toBe(true);
        expect(store.isDirty).toBe(false);
        expect(store.draft.locale).toBe('en-US');

        store.draft.locale = 'fr-CH';
        expect(store.isDirty).toBe(true);

        store.resetDraft();
        expect(store.draft.locale).toBe('en-US');
        expect(store.isDirty).toBe(false);
    });

    it('saveDraft envoie un PATCH partiel et ré-hydrate', async () => {
        getSettings.mockResolvedValue({ ...USER_SETTINGS_DEFAULTS, locale: 'en-US' });
        patchSettings.mockResolvedValue({ ...USER_SETTINGS_DEFAULTS, locale: 'fr-CH' });
        const store = useUserSettingsStore();

        await store.ensureLoaded();
        store.draft.locale = 'fr-CH';
        await store.saveDraft();
        await vi.waitFor(() => expect(syncRealtimePreference).toHaveBeenCalled());

        expect(patchSettings).toHaveBeenCalledWith({ locale: 'fr-CH' });
        expect(putSettings).not.toHaveBeenCalled();
        expect(store.isDirty).toBe(false);
        expect(store.draft.locale).toBe('fr-CH');
    });

    it('saveDraft clamp les champs sécurité hors bornes API dans le PATCH', async () => {
        getSettings.mockResolvedValue({ ...USER_SETTINGS_DEFAULTS });
        patchSettings.mockResolvedValue({
            ...USER_SETTINGS_DEFAULTS,
            idleLogoutMinutes: 5,
            trustedDeviceDurationDays: 365
        });
        const store = useUserSettingsStore();

        await store.ensureLoaded();
        store.draft.idleLogoutMinutes = 2;
        store.draft.trustedDeviceDurationDays = 999;
        await store.saveDraft();
        await vi.waitFor(() => expect(syncRealtimePreference).toHaveBeenCalled());

        expect(patchSettings).toHaveBeenCalledWith({
            idleLogoutMinutes: 5,
            trustedDeviceDurationDays: 365
        });
    });

    it('saveDraft borne les réglages de planification et envoie les listes du menu', async () => {
        getSettings.mockResolvedValue({ ...USER_SETTINGS_DEFAULTS });
        patchSettings.mockImplementation(async (patch: object) => ({ ...USER_SETTINGS_DEFAULTS, ...patch }));
        const store = useUserSettingsStore();

        await store.ensureLoaded();
        store.draft.budgetAlertThreshold = 30;
        store.draft.hiddenModules = ['tools', 'dashboard'];
        expect(store.isDirty).toBe(true);
        await store.saveDraft();

        expect(patchSettings).toHaveBeenCalledWith({ budgetAlertThreshold: 50, hiddenModules: ['tools'] });
        expect(store.current.hiddenModules).toEqual(['tools']);
        expect(store.isDirty).toBe(false);
    });

    it('patchSettings (ordre du menu) garde les autres modifications du brouillon', async () => {
        getSettings.mockResolvedValue({ ...USER_SETTINGS_DEFAULTS });
        patchSettings.mockImplementation(async (patch: object) => ({ ...USER_SETTINGS_DEFAULTS, ...patch }));
        const store = useUserSettingsStore();

        await store.ensureLoaded();
        store.draft.dueSoonDays = 14;
        await store.patchSettings({ navOrder: ['wealth', 'finances'] });

        expect(patchSettings).toHaveBeenCalledWith({ navOrder: ['wealth', 'finances'] });
        expect(store.current.navOrder).toEqual(['wealth', 'finances']);
        expect(store.draft.navOrder).toEqual(['wealth', 'finances']);
        expect(store.draft.dueSoonDays).toBe(14);
        expect(store.isDirty).toBe(true);
    });
});
