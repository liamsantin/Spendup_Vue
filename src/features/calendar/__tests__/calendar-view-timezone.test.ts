import { flushPromises, shallowMount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';
import { calendarApi } from '@/features/calendar/api';
import { monthGrid } from '@/features/calendar/dates';
import type { CalendarPreferences, CalendarSourceList, CalendarViewMode } from '@/features/calendar/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('vue-router', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-router')>()),
    useRoute: () => ({ query: {}, params: {}, path: '/app/calendrier' }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}));
vi.mock('@/features/user-settings/mappers', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/user-settings/mappers')>()),
    applyUserSettingsToRuntime: vi.fn()
}));

const { default: CalendarView } = await import('@/features/calendar/components/CalendarView.vue');
const { default: CalendarEventFormModal } = await import('@/features/calendar/components/modals/CalendarEventFormModal.vue');
const { default: CalendarMonthGrid } = await import('@/features/calendar/components/month/CalendarMonthGrid.vue');
const { useUserSettingsStore } = await import('@/features/user-settings/stores/user-settings-store');

type View = {
    todayYmd: string;
    selected: string;
    draft: { date: string };
    createEvent: () => void;
    shift: (delta: number) => void;
    goToday: () => void;
};

const mounted: VueWrapper[] = [];

async function open(view: CalendarViewMode, timezone: string) {
    useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, timezone };
    const wrapper = shallowMount(CalendarView, { props: { view } });
    mounted.push(wrapper);
    await flushPromises();
    return { wrapper, vm: wrapper.vm as unknown as View };
}

beforeEach(() => {
    createTestPinia();
    vi.useFakeTimers({ toFake: ['Date'] });
    // 16:00 UTC le 31 mars : déjà le 1er avril à Tokyo, encore le 31 mars en Europe et en Amérique.
    vi.setSystemTime(new Date('2026-03-31T16:00:00Z'));
    vi.spyOn(calendarApi, 'occurrences').mockResolvedValue({ items: [] } as never);
    vi.spyOn(calendarApi, 'sources').mockResolvedValue({ items: [], profileChosen: true } as unknown as CalendarSourceList);
    vi.spyOn(calendarApi, 'preferences').mockResolvedValue({
        weekStartsOn: 1,
        showWeekends: true,
        showProjectedBalance: false
    } as unknown as CalendarPreferences);
    vi.spyOn(calendarApi, 'forecast').mockResolvedValue({ days: [], firstRiskDate: null } as never);
});

afterEach(() => {
    while (mounted.length) mounted.pop()!.unmount();
    vi.useRealTimers();
});

describe('calendrier : « aujourd’hui » dans le fuseau des réglages, pas celui du navigateur', () => {
    it('vue Jour : le jour affiché et chargé est celui du fuseau réglé', async () => {
        const { vm } = await open('day', 'Asia/Tokyo');
        expect(vm.todayYmd).toBe('2026-04-01');
        expect(vm.selected).toBe('2026-04-01');
        expect(calendarApi.occurrences).toHaveBeenCalledWith({ from: '2026-04-01', to: '2026-04-01' });
    });

    it('vue Mois : la grille chargée est celle du mois du fuseau réglé', async () => {
        const { wrapper } = await open('month', 'Asia/Tokyo');
        const april = monthGrid(2026, 3, 1);
        expect(calendarApi.occurrences).toHaveBeenCalledWith({ from: april.from, to: april.to });
        expect(wrapper.findComponent(CalendarMonthGrid).props('today')).toBe('2026-04-01');
    });

    it('vue Mois : un fuseau en retard sur UTC garde le mois précédent', async () => {
        // 09:00 le 31 mars à Los Angeles.
        const { vm } = await open('month', 'America/Los_Angeles');
        const march = monthGrid(2026, 2, 1);
        expect(vm.todayYmd).toBe('2026-03-31');
        expect(calendarApi.occurrences).toHaveBeenCalledWith({ from: march.from, to: march.to });
    });

    it('bouton « Aujourd’hui » : revient au jour du fuseau réglé', async () => {
        const { vm } = await open('day', 'Asia/Tokyo');
        vm.shift(3);
        expect(vm.selected).toBe('2026-04-04');
        vm.goToday();
        expect(vm.selected).toBe('2026-04-01');
    });

    it('nouvel événement : proposé au jour du fuseau réglé', async () => {
        const { wrapper, vm } = await open('week', 'Asia/Tokyo');
        expect(vm.draft.date).toBe('2026-04-01');
        vm.createEvent();
        await flushPromises();
        expect(vm.draft.date).toBe('2026-04-01');
        expect(wrapper.findComponent(CalendarEventFormModal).props('date')).toBe('2026-04-01');
    });
});
