import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarParticipantList } from '@/features/calendar/types';

const api = vi.hoisted(() => ({
    participants: vi.fn(),
    invite: vi.fn(),
    inviteEmail: vi.fn(),
    removeParticipant: vi.fn(),
    respond: vi.fn(),
    freeSlots: vi.fn()
}));

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
vi.mock('@/features/friends', () => ({
    listAllFriends: () =>
        Promise.resolve([
            {
                friendshipPublicId: 'f1',
                nickname: null,
                friendsSince: '',
                user: { publicId: 'U2', username: 'lea', firstName: 'Léa', name: 'Roth', profilePicture: null }
            },
            {
                friendshipPublicId: 'f2',
                nickname: 'Max',
                friendsSince: '',
                user: { publicId: 'U3', username: 'max', firstName: null, name: null, profilePicture: null }
            }
        ])
}));
vi.mock('@/features/auth/stores/auth-store', () => ({ useAuthStore: () => ({ user: { userPublicId: 'ME' } }) }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } }) }));
const rsvp = vi.hoisted(() => ({
    listener: null as null | ((p: { eventPublicId: string; userPublicId: string; status: string }) => void)
}));
vi.mock('@/features/notifications/stores/notifications-store', () => ({
    useNotificationsStore: () => ({
        subscribeToCalendarRsvpChanged: (listener: typeof rsvp.listener) => {
            rsvp.listener = listener;
            return () => {
                rsvp.listener = null;
            };
        }
    })
}));

import CalendarEventGuests from '@/features/calendar/components/forms/CalendarEventGuests.vue';

const AppSelectStub = {
    props: ['modelValue', 'items'],
    emits: ['update:modelValue'],
    template: `<select class="pick" :value="modelValue" @change="$emit('update:modelValue', $event.target.value)">
        <option v-for="item in items" :key="item.value" :value="item.value">{{ item.title }}</option></select>`
};

function listOf(items: CalendarParticipantList['items']): CalendarParticipantList {
    const count = (s: string) => items.filter((p) => p.status === s).length;
    return { items, accepted: count('accepte'), declined: count('refuse'), maybe: count('peutEtre'), pending: count('invite') };
}

const lea = { userPublicId: 'U2', displayName: 'Léa Roth', role: 'participant', status: 'invite', message: null, respondedAt: null };

function mountGuests(isOrganizer: boolean) {
    return mount(CalendarEventGuests, {
        props: { eventPublicId: 'EVT', isOrganizer },
        global: { stubs: { AppSelect: AppSelectStub, AppAlert: { template: '<div class="alert"><slot /></div>' } } }
    });
}

describe('CalendarEventGuests', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('invite un ami pas encore invité, puis le retire', async () => {
        api.participants.mockResolvedValueOnce(listOf([lea])).mockResolvedValueOnce(listOf([lea]));
        api.invite.mockResolvedValue(listOf([lea, { ...lea, userPublicId: 'U3', displayName: 'Max' }]));
        api.removeParticipant.mockResolvedValue(undefined);
        const wrapper = mountGuests(true);
        await flushPromises();

        // Léa est déjà invitée : seul Max est proposé.
        expect(wrapper.findAll('select.pick option').map((o) => o.text())).toEqual(['Max']);
        await wrapper.find('select.pick').setValue('U3');
        await wrapper.find('#cal-guests-message').setValue('  À samedi  ');
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.guests.invite')!
            .trigger('click');
        await flushPromises();
        expect(api.invite).toHaveBeenCalledWith('EVT', 'U3', '  À samedi  ');
        expect(wrapper.text()).toContain('Max');

        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.guests.remove')!
            .trigger('click');
        await flushPromises();
        expect(api.removeParticipant).toHaveBeenCalledWith('EVT', 'U2');
    });

    it('invite une personne sans compte par e-mail et la retire par son adresse', async () => {
        const guest = {
            userPublicId: null,
            displayName: null,
            email: 'ami@example.com',
            role: 'participant',
            status: 'invite',
            message: null,
            respondedAt: null
        };
        api.participants.mockResolvedValueOnce(listOf([])).mockResolvedValueOnce(listOf([]));
        api.inviteEmail.mockResolvedValue(listOf([guest]));
        api.removeParticipant.mockResolvedValue(undefined);
        const wrapper = mountGuests(true);
        await flushPromises();

        const button = wrapper.find('[data-test="cal-guests-email-invite"]');
        await wrapper.find('[data-test="cal-guests-email"]').setValue('pas-une-adresse');
        expect(button.attributes('disabled')).toBeDefined();
        await wrapper.find('[data-test="cal-guests-email"]').setValue('ami@example.com');
        await button.trigger('click');
        await flushPromises();
        expect(api.inviteEmail).toHaveBeenCalledWith('EVT', 'ami@example.com', '');
        expect(wrapper.find('.cal-guests__name').text()).toContain('ami@example.com');
        expect(wrapper.find('[data-test="cal-guests-email-badge"]').exists()).toBe(true);

        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.guests.remove')!
            .trigger('click');
        await flushPromises();
        expect(api.removeParticipant).toHaveBeenCalledWith('EVT', 'ami@example.com');
    });

    it('recharge la liste quand une réponse arrive en direct pour cet événement seulement', async () => {
        api.participants.mockResolvedValue(listOf([lea]));
        const wrapper = mountGuests(true);
        await flushPromises();
        const calls = api.participants.mock.calls.length;
        rsvp.listener?.({ eventPublicId: 'AUTRE', userPublicId: 'U2', status: 'accepte' });
        await flushPromises();
        expect(api.participants.mock.calls.length).toBe(calls);
        rsvp.listener?.({ eventPublicId: 'EVT', userPublicId: 'U2', status: 'accepte' });
        await flushPromises();
        expect(api.participants.mock.calls.length).toBe(calls + 1);
        wrapper.unmount();
        expect(rsvp.listener).toBeNull();
    });

    it('propose un créneau commun avec les invités et le remonte au formulaire', async () => {
        api.participants.mockResolvedValue(listOf([lea]));
        api.freeSlots.mockResolvedValue({
            slots: [{ startUtc: '2026-07-21T08:00:00Z', endUtc: '2026-07-21T09:00:00Z' }],
            consideredParticipants: [],
            notShared: ['U2']
        });
        const wrapper = mount(CalendarEventGuests, {
            props: { eventPublicId: 'EVT', isOrganizer: true, durationMinutes: 60, startDate: '2026-07-20' },
            global: { stubs: { AppSelect: AppSelectStub, AppAlert: { template: '<div class="alert"><slot /></div>' } } }
        });
        await flushPromises();
        await wrapper.find('[data-test="cal-guests-full-day-busy"]').setValue(true);
        await wrapper.find('[data-test="cal-guests-find-slots"]').trigger('click');
        await flushPromises();
        expect(api.freeSlots).toHaveBeenCalledWith(
            expect.objectContaining({ participantPublicIds: ['U2'], durationMinutes: 60, fullDayBusy: true })
        );
        expect(wrapper.find('[data-test="cal-guests-not-shared"]').text()).toContain('calendarPage.guests.slots.notShared');
        await wrapper.find('[data-test="cal-guests-slot"]').trigger('click');
        expect(wrapper.emitted('pickSlot')?.[0]).toEqual([{ startUtc: '2026-07-21T08:00:00Z', endUtc: '2026-07-21T09:00:00Z' }]);
    });

    it('laisse l’invité répondre et signale la réponse', async () => {
        api.participants.mockResolvedValue(listOf([{ ...lea, userPublicId: 'ME', displayName: 'Moi' }]));
        api.respond.mockResolvedValue(listOf([{ ...lea, userPublicId: 'ME', displayName: 'Moi', status: 'peutEtre' }]));
        const wrapper = mountGuests(false);
        await flushPromises();

        expect(wrapper.find('select.pick').exists()).toBe(false);
        expect(wrapper.text()).not.toContain('calendarPage.guests.remove');
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.guests.answer.peutEtre')!
            .trigger('click');
        await flushPromises();
        expect(api.respond).toHaveBeenCalledWith('EVT', 'peutEtre');
        expect(wrapper.emitted('responded')).toHaveLength(1);
        expect(wrapper.find('[aria-pressed="true"]').text()).toBe('calendarPage.guests.answer.peutEtre');
    });

    it('calendrier reçu en lecture sans invitation : aucune réponse proposée', async () => {
        api.participants.mockResolvedValue(listOf([lea]));
        const wrapper = mountGuests(false);
        await flushPromises();
        expect(wrapper.find('.cal-guests__rsvp').exists()).toBe(false);
        expect(wrapper.text()).toContain('Léa Roth');
    });
});
