import { flushPromises, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';

const api = vi.hoisted(() => ({ pillar3aBalance: vi.fn(), getProfile: vi.fn(), simulate: vi.fn() }));

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('@/features/retirement/api', () => ({ retirementApi: api }));
vi.mock('@/features/aids/api', () => ({ legalParametersApi: { get: vi.fn().mockResolvedValue({ items: [] }) } }));

import AppRetirementPage from '@/views/app/analyses/AppRetirementPage.vue';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';

describe('durée du 3e pilier proposée (`pillar3aSpreadYears`)', () => {
    beforeEach(() => {
        createTestPinia();
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, pillar3aSpreadYears: 15 };
        api.pillar3aBalance.mockResolvedValue({ accountCount: 0 });
        api.getProfile.mockResolvedValue({ input: null });
    });

    it('sans profil enregistré : le champ prend le réglage', async () => {
        const wrapper = shallowMount(AppRetirementPage);
        await flushPromises();
        expect((wrapper.vm as unknown as { spreadText: string }).spreadText).toBe('15');
    });
});
