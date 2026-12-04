import { flushPromises, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('vue-router', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-router')>()),
    useRoute: () => ({ query: {}, params: {} }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}));
vi.mock('@/utils/helpers/fetch-helpers', () => ({
    fetchWrapper: {
        get: vi.fn().mockResolvedValue({ items: [] }),
        post: vi.fn().mockResolvedValue({}),
        put: vi.fn().mockResolvedValue({}),
        patch: vi.fn().mockResolvedValue({}),
        delete: vi.fn()
    }
}));

import CalendarView from '@/features/calendar/components/CalendarView.vue';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';

const LEGACY_KEY = 'spendup.calendar.hiddenLayers';
type View = { hiddenLayers: Set<string>; toggleLayer: (key: string) => void };

async function open(serverLayers: string[]) {
    const store = useUserSettingsStore();
    store.settings = { ...USER_SETTINGS_DEFAULTS, calendarHiddenLayers: serverLayers };
    store.loaded = true;
    const patch = vi.spyOn(store, 'patchSettings').mockResolvedValue(store.settings);
    const wrapper = shallowMount(CalendarView);
    await flushPromises();
    return { view: wrapper.vm as unknown as View, patch };
}

describe('calques masqués du calendrier (`calendarHiddenLayers`)', () => {
    beforeEach(() => {
        createTestPinia();
    });

    it('lit le réglage et enregistre un changement', async () => {
        const { view, patch } = await open(['events']);
        expect([...view.hiddenLayers]).toEqual(['events']);
        view.toggleLayer('taxes');
        expect(patch).toHaveBeenCalledWith({ calendarHiddenLayers: ['events', 'taxes'] });
    });

    it('reprend une fois l’ancienne liste locale si le réglage est vide', async () => {
        localStorage.setItem(LEGACY_KEY, JSON.stringify(['events']));
        const { patch } = await open([]);
        expect(patch).toHaveBeenCalledWith({ calendarHiddenLayers: ['events'] });
        expect(localStorage.getItem(LEGACY_KEY)).toBeNull();
    });

    it('réglage déjà rempli : l’ancienne liste est ignorée', async () => {
        localStorage.setItem(LEGACY_KEY, JSON.stringify(['events']));
        const { patch } = await open(['taxes']);
        expect(patch).not.toHaveBeenCalled();
    });
});
