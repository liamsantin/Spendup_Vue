import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bestPollOption, initialPollDrafts, nextPollDraft, pollOptionsPayload } from '@/features/calendar/poll';
import type { CalendarPoll, CalendarPollOption } from '@/features/calendar/types';

const api = vi.hoisted(() => ({ poll: vi.fn(), savePoll: vi.fn(), votePoll: vi.fn(), closePoll: vi.fn(), deletePoll: vi.fn() }));
vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));

import CalendarEventPoll from '@/features/calendar/components/forms/CalendarEventPoll.vue';

function option(id: string, yes = 0, maybe = 0, myAnswer: CalendarPollOption['myAnswer'] = null): CalendarPollOption {
    return {
        publicId: id,
        startUtc: '2026-09-06T17:00:00Z',
        endUtc: '2026-09-06T20:00:00Z',
        startDate: null,
        endDate: null,
        yes,
        maybe,
        no: 0,
        myAnswer,
        votes: []
    };
}

describe('aides du sondage de dates', () => {
    it('part du jour du formulaire, ajoute le lendemain, refuse un créneau qui finit avant de commencer', () => {
        const drafts = initialPollDrafts('2026-09-05', '19:00', '22:00');
        expect(drafts.map((d) => d.date)).toEqual(['2026-09-05', '2026-09-06']);
        expect(nextPollDraft(drafts, drafts[0]!).date).toBe('2026-09-07');
        expect(pollOptionsPayload(drafts, true)).toEqual([
            { startDate: '2026-09-05', endDate: '2026-09-05' },
            { startDate: '2026-09-06', endDate: '2026-09-06' }
        ]);
        const timed = pollOptionsPayload(drafts, false, 'Europe/Zurich')!;
        expect(timed[0]).toEqual({ startUtc: '2026-09-05T17:00:00.000Z', endUtc: '2026-09-05T20:00:00.000Z' });
        expect(pollOptionsPayload([{ date: '2026-09-05', startTime: '20:00', endTime: '19:00' }], false)).toBeNull();
    });

    it('met en avant le créneau le plus demandé', () => {
        expect(bestPollOption([option('A', 1, 2), option('B', 2, 0), option('C')])).toBe('B');
        expect(bestPollOption([option('A'), option('B')])).toBeNull();
    });
});

describe('CalendarEventPoll', () => {
    const props = { eventPublicId: 'EVT', isFullDay: false, startDate: '2026-09-05', startTime: '19:00', endTime: '22:00' };
    const stubs = { AppAlert: { template: '<div class="alert"><slot /></div>' } };

    beforeEach(() => vi.clearAllMocks());

    it('l’organisateur propose des créneaux puis retient le meilleur', async () => {
        const empty: CalendarPoll = { isOrganizer: true, canVote: true, isFullDay: false, timezone: 'Europe/Zurich', options: [] };
        const opened: CalendarPoll = { ...empty, options: [option('A'), option('B', 2)] };
        api.poll.mockResolvedValue(empty);
        api.savePoll.mockResolvedValue(opened);
        api.closePoll.mockResolvedValue(empty);
        const wrapper = mount(CalendarEventPoll, { props, global: { stubs } });
        await flushPromises();

        await wrapper.find('[data-test="cal-poll-start"]').trigger('click');
        expect(wrapper.findAll('[data-test="cal-poll-draft"]')).toHaveLength(2);
        await wrapper.find('[data-test="cal-poll-add"]').trigger('click');
        expect(wrapper.findAll('[data-test="cal-poll-draft"]')).toHaveLength(3);
        await wrapper.find('[data-test="cal-poll-save"]').trigger('click');
        await flushPromises();
        expect(api.savePoll).toHaveBeenCalledWith(
            'EVT',
            expect.arrayContaining([expect.objectContaining({ startUtc: expect.any(String) })])
        );
        expect(wrapper.findAll('[data-test="cal-poll-option"]')).toHaveLength(2);
        expect(wrapper.findAll('.cal-poll__label')[1]!.classes()).toContain('is-best');

        await wrapper.findAll('[data-test="cal-poll-choose"]')[1]!.trigger('click');
        await flushPromises();
        expect(api.closePoll).toHaveBeenCalledWith('EVT', 'B');
        expect(wrapper.emitted('closed')).toHaveLength(1);
    });

    it('l’invité répond pour un créneau ; sans sondage ouvert il ne voit rien', async () => {
        const guestPoll: CalendarPoll = { isOrganizer: false, canVote: true, isFullDay: false, timezone: null, options: [option('A')] };
        api.poll.mockResolvedValue(guestPoll);
        api.votePoll.mockResolvedValue({ ...guestPoll, options: [option('A', 0, 1, 'peutEtre')] });
        const wrapper = mount(CalendarEventPoll, { props, global: { stubs } });
        await flushPromises();
        expect(wrapper.find('[data-test="cal-poll-choose"]').exists()).toBe(false);
        await wrapper.find('[data-test="cal-poll-vote-peutEtre"]').trigger('click');
        await flushPromises();
        expect(api.votePoll).toHaveBeenCalledWith('EVT', [{ optionPublicId: 'A', answer: 'peutEtre' }]);
        expect(wrapper.find('[data-test="cal-poll-vote-peutEtre"]').attributes('aria-pressed')).toBe('true');

        api.poll.mockResolvedValue({ ...guestPoll, options: [] });
        const none = mount(CalendarEventPoll, { props, global: { stubs } });
        await flushPromises();
        expect(none.find('.cal-poll').exists()).toBe(false);
    });
});
