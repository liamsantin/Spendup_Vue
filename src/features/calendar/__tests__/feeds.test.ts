import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { feedUrl, webcalUrl } from '@/features/calendar/feeds';

const api = vi.hoisted(() => ({
    feeds: vi.fn(),
    sources: vi.fn(),
    createFeed: vi.fn(),
    revokeFeed: vi.fn(),
    updateFeed: vi.fn(),
    updateSource: vi.fn()
}));

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr-CH' } }) }));

import CalendarFeedsSettings from '@/features/calendar/components/settings/CalendarFeedsSettings.vue';

const feed = {
    publicId: 'F1',
    name: 'Téléphone',
    showAmounts: true,
    createdAt: '2026-11-01T10:00:00Z',
    lastUsedAt: null,
    revokedAt: null
};
const source = {
    key: 'recurringExpense',
    label: 'Dépenses récurrentes',
    color: '#000',
    isEnabled: true,
    displayMode: 'detailed',
    minAmount: null,
    isCustom: false,
    includeInFeed: false,
    shareWithFamily: false
};

const SwitchStub = {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: `<input type="checkbox" class="sw" :checked="modelValue" @change="$emit('update:modelValue', $event.target.checked)" />`
};
const ModalStub = {
    props: ['modelValue'],
    emits: ['confirm', 'update:modelValue'],
    template: `<div v-if="modelValue" class="modal"><button class="confirm" @click="$emit('confirm')" /></div>`
};

function mountSettings() {
    return mount(CalendarFeedsSettings, { global: { stubs: { AppSwitch: SwitchStub, AppConfirmationModal: ModalStub } } });
}

describe('flux d’abonnement : adresse', () => {
    it('adresse absolue selon la base de l’API, sinon l’origine ; variante webcal', () => {
        expect(feedUrl('/api/calendar/feed/abc', 'https://api.spendup.ch/', 'https://app.spendup.ch')).toBe(
            'https://api.spendup.ch/api/calendar/feed/abc'
        );
        expect(feedUrl('/api/calendar/feed/abc', '', 'http://localhost:5173')).toBe('http://localhost:5173/api/calendar/feed/abc');
        expect(webcalUrl('https://api.spendup.ch/api/calendar/feed/abc')).toBe('webcal://api.spendup.ch/api/calendar/feed/abc');
    });
});

describe('flux d’abonnement : réglages', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.feeds.mockResolvedValue({
            items: [feed, { ...feed, publicId: 'F0', name: 'Ancien', revokedAt: '2026-10-01T00:00:00Z' }]
        });
        api.sources.mockResolvedValue({ profile: 'equilibre', items: [source] });
    });

    it('liste les flux actifs, crée un flux et montre son adresse une fois', async () => {
        api.createFeed.mockResolvedValue({
            feed: { ...feed, publicId: 'F2', name: 'Bureau', showAmounts: false },
            token: 'tok',
            feedPath: '/api/calendar/feed/tok'
        });
        const wrapper = mountSettings();
        await flushPromises();
        expect(wrapper.findAll('[data-feed]').map((li) => li.attributes('data-feed'))).toEqual(['F1']);

        await wrapper.find('.cal-feeds__create .su-input').setValue(' Bureau ');
        await wrapper.find('.cal-feeds__create').trigger('submit');
        await flushPromises();
        expect(api.createFeed).toHaveBeenCalledWith({ name: 'Bureau', showAmounts: false });
        const url = wrapper.find('[data-test="feed-created"] input').element as HTMLInputElement;
        expect(url.value).toMatch(/\/api\/calendar\/feed\/tok$/);
        expect(wrapper.findAll('[data-feed]')).toHaveLength(2);

        await wrapper.find('[data-test="feed-created"] .su-btn--ghost').trigger('click');
        expect(wrapper.find('[data-test="feed-created"]').exists()).toBe(false);
    });

    it('révoque après confirmation et coche une source', async () => {
        api.revokeFeed.mockResolvedValue(undefined);
        api.updateSource.mockResolvedValue({ ...source, includeInFeed: true });
        const wrapper = mountSettings();
        await flushPromises();

        await wrapper.find('[data-feed="F1"] button').trigger('click');
        await wrapper.find('.modal .confirm').trigger('click');
        await flushPromises();
        expect(api.revokeFeed).toHaveBeenCalledWith('F1');
        expect(wrapper.findAll('[data-feed]')).toHaveLength(0);

        await wrapper.find('[data-source="recurringExpense"] .sw').setValue(true);
        await flushPromises();
        expect(api.updateSource).toHaveBeenCalledWith('recurringExpense', { includeInFeed: true });
        expect((wrapper.find('[data-source="recurringExpense"] .sw').element as HTMLInputElement).checked).toBe(true);
    });

    it('bloque la création à 10 flux actifs', async () => {
        api.feeds.mockResolvedValue({ items: Array.from({ length: 10 }, (_, i) => ({ ...feed, publicId: `F${i}` })) });
        const wrapper = mountSettings();
        await flushPromises();
        expect(wrapper.find('.cal-feeds__create button[type="submit"]').attributes('disabled')).toBeDefined();
        expect(wrapper.text()).toContain('calendarPage.settings.feeds.limit');
    });

    it('montre les flux révoqués à part et règle la fenêtre d’un flux actif', async () => {
        api.updateFeed.mockResolvedValue({ ...feed, pastDays: 30, futureDays: 358 });
        const wrapper = mountSettings();
        await flushPromises();
        const revoked = wrapper.find('[data-test="feeds-revoked"]');
        expect(revoked.text()).toContain('Ancien');
        await wrapper.find('[data-test="feed-past"]').setValue('30');
        await flushPromises();
        expect(api.updateFeed).toHaveBeenCalledWith('F1', { pastDays: 30 });
        expect((wrapper.find('[data-test="feed-past"]').element as HTMLSelectElement).value).toBe('30');
    });
});
