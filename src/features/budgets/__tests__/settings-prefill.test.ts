import { flushPromises, shallowMount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('@/utils/helpers/fetch-helpers', () => ({
    fetchWrapper: { get: vi.fn().mockResolvedValue({ items: [] }) }
}));

import BudgetFormModal from '@/features/budgets/components/modals/BudgetFormModal.vue';
import { useUserSettingsStore } from '@/features/user-settings';

describe('période d’un nouveau budget (`defaultBudgetPeriod`)', () => {
    it('reprend le réglage', async () => {
        createTestPinia();
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, defaultBudgetPeriod: 'annuel' };
        const wrapper = shallowMount(BudgetFormModal, { props: { modelValue: false } });
        await wrapper.setProps({ modelValue: true });
        await flushPromises();
        expect((wrapper.vm as unknown as { form: { periode: string } }).form.periode).toBe('annuel');
    });
});
