import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ guestInvitation: vi.fn(), respondGuestInvitation: vi.fn(), voteGuestPoll: vi.fn() }));
const nav = vi.hoisted(() => ({ hash: '#token=TOK123', replace: vi.fn() }));

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('vue-router', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-router')>()),
    useRoute: () => ({ path: '/auth/calendar-invitation', hash: nav.hash, query: {} }),
    useRouter: () => ({ replace: nav.replace })
}));

import Page from '@/views/authentication/CalendarGuestInvitationPage.vue';

const invitation = {
    eventTitle: 'Apéro',
    organizerName: 'lea',
    isFullDay: false,
    startUtc: '2026-09-05T16:00:00Z',
    endUtc: '2026-09-05T18:00:00Z',
    startDate: null,
    endDate: null,
    timezone: 'Europe/Zurich',
    location: 'Lausanne',
    isRecurring: false,
    status: 'invite',
    isCanceled: false
};

const stubs = {
    AuthShell: { template: '<div><slot /></div>' },
    AppAlert: { template: '<div class="alert"><slot /></div>' }
};

describe('page de réponse d’un invité sans compte', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        nav.hash = '#token=TOK123';
    });

    it('lit l’invitation par le jeton du lien et enregistre la réponse', async () => {
        api.guestInvitation.mockResolvedValue(invitation);
        api.respondGuestInvitation.mockResolvedValue({ ...invitation, status: 'accepte' });
        const wrapper = mount(Page, { global: { stubs } });
        await flushPromises();

        expect(api.guestInvitation).toHaveBeenCalledWith('TOK123');
        expect(nav.replace).toHaveBeenCalled(); // jeton retiré de la barre d’adresse
        expect(wrapper.find('[data-test="guest-invitation"]').text()).toContain('Apéro');
        await wrapper.find('[data-test="guest-answer-accepte"]').trigger('click');
        await flushPromises();
        expect(api.respondGuestInvitation).toHaveBeenCalledWith('TOK123', 'accepte');
        expect(wrapper.find('[data-test="guest-answer-accepte"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.find('[data-test="guest-invitation-saved"]').exists()).toBe(true);
    });

    it('événement annulé : plus de réponse ; lien sans jeton : message', async () => {
        api.guestInvitation.mockResolvedValue({ ...invitation, isCanceled: true });
        const canceled = mount(Page, { global: { stubs } });
        await flushPromises();
        expect(canceled.find('[data-test="guest-invitation-canceled"]').exists()).toBe(true);
        expect(canceled.find('[data-test="guest-answer-accepte"]').exists()).toBe(false);

        nav.hash = '';
        const missing = mount(Page, { global: { stubs } });
        await flushPromises();
        expect(missing.find('.alert').text()).toBe('calendarGuestPage.missing');
    });

    it('répond au sondage de dates ouvert', async () => {
        const option = {
            publicId: 'O1',
            startUtc: '2026-09-12T16:00:00Z',
            endUtc: '2026-09-12T18:00:00Z',
            startDate: null,
            endDate: null,
            myAnswer: null
        };
        api.guestInvitation.mockResolvedValue({ ...invitation, pollOptions: [option] });
        api.voteGuestPoll.mockResolvedValue({ ...invitation, pollOptions: [{ ...option, myAnswer: 'peutEtre' }] });
        const wrapper = mount(Page, { global: { stubs } });
        await flushPromises();

        expect(wrapper.findAll('[data-test="guest-poll-option"]')).toHaveLength(1);
        await wrapper.find('[data-test="guest-poll-peutEtre"]').trigger('click');
        await flushPromises();
        expect(api.voteGuestPoll).toHaveBeenCalledWith('TOK123', [{ optionPublicId: 'O1', answer: 'peutEtre' }]);
        expect(wrapper.find('[data-test="guest-poll-peutEtre"]').attributes('aria-pressed')).toBe('true');
    });
});
