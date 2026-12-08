import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import { createTestPinia } from '@/test/pinia';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));

vi.mock('@/features/user-settings/mappers', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/user-settings/mappers')>()),
    applyUserSettingsToRuntime: vi.fn()
}));

const api = vi.hoisted(() => ({ occurrences: vi.fn(), preferences: vi.fn(), forecast: vi.fn() }));
vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));

const { useUserSettingsStore } = await import('@/features/user-settings/stores/user-settings-store');
const { default: DashboardCalendarCard } = await import('@/features/calendar/components/DashboardCalendarCard.vue');
const { default: AccountSnapshotForm } = await import('@/features/accounts/components/forms/AccountSnapshotForm.vue');

const vuetify = createVuetify({ components });

beforeEach(() => {
    createTestPinia();
    vi.useFakeTimers({ toFake: ['Date'] });
    // 16:00 UTC le 31 mars : déjà le 1er avril à Tokyo, encore le 31 mars en Europe et en Amérique.
    vi.setSystemTime(new Date('2026-03-31T16:00:00Z'));
    useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, timezone: 'Asia/Tokyo' };
    api.occurrences.mockResolvedValue({ items: [] });
    api.preferences.mockResolvedValue({ showProjectedBalance: false, discreetMode: false });
});

afterEach(() => {
    vi.useRealTimers();
});

describe('« aujourd’hui » dans le fuseau des réglages, pas celui du navigateur', () => {
    it('carte calendrier du tableau de bord : les 7 jours partent du jour du fuseau réglé', async () => {
        mount(DashboardCalendarCard, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } });
        await flushPromises();
        expect(api.occurrences).toHaveBeenCalledWith({ from: '2026-04-01', to: '2026-04-08' });
    });

    it('relevé de solde : la date max (pas de futur) est le jour du fuseau réglé', () => {
        const form = { balance: 0, snapshotAt: '', note: '' };
        const wrapper = mount(AccountSnapshotForm, {
            props: { form },
            global: { plugins: [vuetify], stubs: { AppDatePicker: { name: 'AppDatePicker', props: ['max'], template: '<div />' } } }
        });
        expect(wrapper.findComponent({ name: 'AppDatePicker' }).props('max')).toBe('2026-04-01');
    });
});
