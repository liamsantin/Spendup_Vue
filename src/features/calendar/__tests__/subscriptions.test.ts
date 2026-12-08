import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isSubscriptionCalendar, isValidSubscriptionUrl } from '@/features/calendar/subscriptions';
import { routeCalendar } from '@/features/demo/calendar';
import { resetDemoDb } from '@/features/demo/db';

const api = vi.hoisted(() => ({
    subscriptions: vi.fn(),
    createSubscription: vi.fn(),
    updateSubscription: vi.fn(),
    refreshSubscription: vi.fn(),
    deleteSubscription: vi.fn()
}));

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr-CH' } }) }));

import CalendarSubscriptionsSettings from '@/features/calendar/components/settings/CalendarSubscriptionsSettings.vue';

const holidays = {
    calendarId: 'C1',
    kind: 'holidays' as const,
    name: 'Jours fériés (VD)',
    host: null,
    canton: 'VD',
    color: null,
    refreshMinutes: 1440,
    isEnabled: true,
    lastFetchedAt: '2026-12-05T10:00:00Z',
    lastError: null,
    eventCount: 36,
    createdAt: '2026-12-05T10:00:00Z'
};
const work = {
    ...holidays,
    calendarId: 'C2',
    kind: 'ics' as const,
    name: 'Travail',
    host: 'cal.example.com',
    canton: null,
    refreshMinutes: 360,
    lastError: 'Calendrier distant injoignable.',
    eventCount: 12
};

describe('abonnements entrants : règles', () => {
    it('accepte http(s) et webcal, refuse les autres schémas, ports et identifiants', () => {
        expect(isValidSubscriptionUrl('https://cal.example.com/a.ics')).toBe(true);
        expect(isValidSubscriptionUrl(' webcal://cal.example.com/a.ics ')).toBe(true);
        expect(isValidSubscriptionUrl('http://cal.example.com/a.ics')).toBe(true);
        expect(isValidSubscriptionUrl('ftp://cal.example.com/a.ics')).toBe(false);
        expect(isValidSubscriptionUrl('https://cal.example.com:8443/a.ics')).toBe(false);
        expect(isValidSubscriptionUrl('https://u:p@cal.example.com/a.ics')).toBe(false);
        expect(isValidSubscriptionUrl('pas une adresse')).toBe(false);
        expect(isValidSubscriptionUrl('')).toBe(false);
    });

    it('reconnaît un calendrier d’abonnement', () => {
        expect(isSubscriptionCalendar({ calendarType: 'abonnement' })).toBe(true);
        expect(isSubscriptionCalendar({ calendarType: 'personnel' })).toBe(false);
    });
});

describe('CalendarSubscriptionsSettings', () => {
    beforeEach(() => {
        Object.values(api).forEach((fn) => fn.mockReset());
        api.subscriptions.mockResolvedValue({ items: [holidays, work] });
    });

    it('liste les abonnements avec leur hôte et la dernière erreur', async () => {
        const wrapper = mount(CalendarSubscriptionsSettings, {
            global: { stubs: { AppSelect: true, AppSwitch: true, AppConfirmationModal: true } }
        });
        await flushPromises();

        expect(wrapper.find('[data-subscription="C1"]').exists()).toBe(true);
        expect(wrapper.find('[data-subscription="C2"]').text()).toContain('cal.example.com');
        expect(wrapper.find('[data-subscription="C2"] [data-test="subscription-error"]').exists()).toBe(true);
        expect(wrapper.find('[data-subscription="C1"] [data-test="subscription-error"]').exists()).toBe(false);
    });

    it('actualise tout de suite et efface l’erreur', async () => {
        api.refreshSubscription.mockResolvedValue({ ...work, lastError: null, eventCount: 13 });
        const wrapper = mount(CalendarSubscriptionsSettings, {
            global: { stubs: { AppSelect: true, AppSwitch: true, AppConfirmationModal: true } }
        });
        await flushPromises();

        const buttons = wrapper.find('[data-subscription="C2"]').findAll('button');
        await buttons[0]!.trigger('click');
        await flushPromises();
        expect(api.refreshSubscription).toHaveBeenCalledWith('C2');
        expect(wrapper.find('[data-subscription="C2"] [data-test="subscription-error"]').exists()).toBe(false);
    });
});

describe('routeCalendar : abonnements en mode démo', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('liste vide et création refusée (aucun flux externe en démo)', () => {
        expect(routeCalendar('GET', '/api/calendar/subscriptions', new URLSearchParams())!.body).toEqual({ items: [] });
        expect(() =>
            routeCalendar('POST', '/api/calendar/subscriptions', new URLSearchParams(), { kind: 'holidays', canton: 'VD' })
        ).toThrow();
        expect(() => routeCalendar('POST', '/api/calendar/subscriptions/x/refresh', new URLSearchParams(), {})).toThrow();
    });
});
