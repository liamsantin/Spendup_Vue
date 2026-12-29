import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { i18n } from '@/plugins/i18n';
import { axeViolations } from '@/test/axe';
import { createTestPinia } from '@/test/pinia';

vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import { demoDb, resetDemoDb } from '@/features/demo/db';
import { notificationsApi } from '@/features/notifications/api';
import InboxTab from '@/features/notifications/components/InboxTab.vue';
import { useNotificationsStore } from '@/features/notifications/stores/notifications-store';
import { closeUndo, useUndoBar } from '@/features/undo/undo';

/** Vendredi 25 décembre 2026, 10 h à Zurich ; rappels à 8 h. */
const FRIDAY = new Date(2026, 11, 25, 10);

let wrapper: VueWrapper;

beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: FRIDAY });
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            unobserve() {}
            disconnect() {}
        }
    );
    createTestPinia();
    resetDemoDb();
    demoDb().settings.reminderHour = 8;
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { template: '<div />' } }] });
    wrapper = mount(InboxTab, { attachTo: document.body, global: { plugins: [i18n, router] } });
    await vi.waitFor(() => expect(wrapper.find('.snooze-menu').exists()).toBe(true));
});

afterEach(() => {
    closeUndo();
    wrapper.unmount();
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const store = () => useNotificationsStore();
const titles = () => wrapper.findAll('.inbox-item').map((row) => row.find('.su-person__name').text());

async function snoozeFirst(label: string) {
    await wrapper.get('.snooze-menu').trigger('click');
    await flushPromises();
    const item = [...document.querySelectorAll<HTMLElement>('.su-menu-item')].find((el) => el.textContent?.trim() === label);
    item!.click();
    await flushPromises();
}

describe('reporter une notification', () => {
    it.each([
        ['Demain', '2026-12-26T08:00'],
        ['Dans 3 jours', '2026-12-28T08:00'],
        ['La semaine prochaine', '2026-12-28T08:00']
    ])('%s : retour le bon jour, à l’heure des rappels', async (label, expected) => {
        await snoozeFirst(label);
        const [snoozed] = store().snoozedItems;
        expect(new Date(snoozed.snoozedUntil!)).toEqual(new Date(expected));
    });

    it('elle quitte la boîte et le compteur ; le bandeau la remet', async () => {
        const before = titles();
        const { unreadCount } = store();
        await snoozeFirst('Demain');
        expect(titles()).toEqual(before.slice(1));
        expect(store().unreadCount).toBe(unreadCount - 1);

        const { bar, runUndo } = useUndoBar();
        expect(bar.value?.text).toBe('Notification reportée au samedi 26 décembre à 08:00.');
        await runUndo();
        await flushPromises();
        expect(titles()).toEqual(before);
        expect(store().snoozedCount).toBe(0);
    });

    it('les reportées sont dans un volet, d’où elles reviennent', async () => {
        await snoozeFirst('Demain');
        const panel = wrapper.get('.inbox-snoozed');
        expect(panel.text()).toContain('1 notification reportée');
        await panel.get('.app-accordion__trigger').trigger('click');
        await flushPromises();
        expect(panel.text()).toContain('Revient le samedi 26 décembre à 08:00');
        expect(await axeViolations(wrapper.element.parentElement!)).toEqual([]);

        await panel.get('.su-btn').trigger('click');
        await flushPromises();
        expect(wrapper.find('.inbox-snoozed').exists()).toBe(false);
    });

    it('à l’échéance, elle revient en tête, non lue, une seule fois', async () => {
        const last = store().items.at(-1)!;
        await store().markRead(last.id);
        await store().snooze(last.id, 'tomorrow');
        vi.setSystemTime(new Date(2026, 11, 26, 8, 1));
        await store().openInbox();
        await flushPromises();
        expect(store().items[0]).toMatchObject({ id: last.id, isRead: false, snoozedUntil: null });
        expect(wrapper.find('.inbox-item').text()).toContain('Reportée le 25.12');
        expect(store().snoozedCount).toBe(0);
    });

    it('jamais une alerte de sécurité', async () => {
        demoDb().notifications[0].type = 'securityAlert';
        await store().openInbox();
        expect(store().items[0].canSnooze).toBe(false);
        await expect(notificationsApi.snooze(store().items[0].id, 'tomorrow')).rejects.toMatchObject({ status: 400 });
    });
});
