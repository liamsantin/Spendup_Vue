import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarBudgetSplit, CalendarEventSavingsGoal } from '@/features/calendar/types';

const api = vi.hoisted(() => ({
    budgetSplit: vi.fn(),
    createSplitDebts: vi.fn(),
    setParticipantRole: vi.fn(),
    setSplitShare: vi.fn(),
    budgetReportPdf: vi.fn(),
    eventSavingsGoal: vi.fn(),
    createEventSavingsGoal: vi.fn(),
    linkEventSavingsGoal: vi.fn(),
    unlinkEventSavingsGoal: vi.fn()
}));
const goalsApi = vi.hoisted(() => ({ list: vi.fn() }));

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
vi.mock('@/features/savings-goals/api', () => ({ savingsGoalsApi: goalsApi }));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({
        t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key),
        locale: { value: 'fr' }
    })
}));

import CalendarEventGoal from '@/features/calendar/components/forms/CalendarEventGoal.vue';
import CalendarEventSplit from '@/features/calendar/components/forms/CalendarEventSplit.vue';

const AppSelectStub = {
    props: ['modelValue', 'items'],
    emits: ['update:modelValue'],
    template: `<select class="pick" :value="modelValue" @change="$emit('update:modelValue', $event.target.value)">
        <option v-for="item in items" :key="item.value" :value="item.value">{{ item.title }}</option></select>`
};
const stubs = { AppSelect: AppSelectStub, AppAlert: { template: '<div class="alert"><slot /></div>' } };

function person(userPublicId: string, displayName: string, role: string | null, paid: number, outstanding: number) {
    return { userPublicId, displayName, role, sharesCost: true, paid, share: 100, balance: paid - 100, outstanding };
}

const split: CalendarBudgetSplit = {
    currency: 'CHF',
    total: 300,
    people: [
        person('ME', 'Moi', 'organisateur', 300, 200),
        person('U2', 'Léa', 'participant', 0, -100),
        person('U3', 'Max', 'participant', 0, -100)
    ],
    transfers: [
        { fromUserPublicId: 'U2', fromName: 'Léa', toUserPublicId: 'ME', toName: 'Moi', amount: 100, canCreate: true, blockedReason: null },
        {
            fromUserPublicId: 'U3',
            fromName: 'Max',
            toUserPublicId: 'ME',
            toName: 'Moi',
            amount: 100,
            canCreate: false,
            blockedReason: 'notFriend'
        }
    ],
    debts: []
};

describe('CalendarEventSplit', () => {
    beforeEach(() => vi.clearAllMocks());

    it('change un rôle, crée les dettes possibles et signale celles qui ne le sont pas', async () => {
        api.budgetSplit.mockResolvedValue(split);
        api.setParticipantRole.mockResolvedValue({});
        api.createSplitDebts.mockResolvedValue({
            ...split,
            debts: [
                {
                    publicId: 'D1',
                    debtorUserPublicId: 'U2',
                    creditorUserPublicId: 'ME',
                    amount: 100,
                    repaidAmount: 0,
                    currency: 'CHF',
                    status: 'ouverte'
                }
            ]
        });
        const wrapper = mount(CalendarEventSplit, { props: { eventPublicId: 'EVT', title: 'Week-end ski' }, global: { stubs } });
        await flushPromises();

        // L'organisateur n'a pas de sélecteur de rôle : seuls les deux invités en ont un.
        expect(wrapper.findAll('select.pick')).toHaveLength(2);
        expect(wrapper.text()).toContain('calendarPage.split.blocked.notFriend');

        await wrapper.findAll('select.pick')[0]!.setValue('observateur');
        await flushPromises();
        expect(api.setParticipantRole).toHaveBeenCalledWith('EVT', 'U2', 'observateur');

        await wrapper.find('#cal-split-due').setValue('2026-12-31');
        await wrapper
            .findAll('button')
            .find((b) => b.text().startsWith('calendarPage.split.createDebts'))!
            .trigger('click');
        await flushPromises();
        expect(api.createSplitDebts).toHaveBeenCalledWith('EVT', '2026-12-31');
        expect(wrapper.text()).toContain('calendarPage.split.debtLine');
    });

    it('fixe une part en pourcentage ou montant, revient à la part égale et signale un dépassement', async () => {
        api.budgetSplit.mockResolvedValue(split);
        api.setSplitShare.mockResolvedValue({
            ...split,
            sharesExceedTotal: true,
            people: split.people.map((p) => (p.userPublicId === 'U2' ? { ...p, sharePercent: 50 } : p))
        });
        const wrapper = mount(CalendarEventSplit, { props: { eventPublicId: 'EVT', title: 'Week-end ski' }, global: { stubs } });
        await flushPromises();

        // L'organisateur n'a pas de part réglable.
        expect(wrapper.findAll('select.cal-split__mode')).toHaveLength(2);
        expect(wrapper.find('input.cal-split__value').exists()).toBe(false);

        // Choisir « pourcentage » attend la valeur avant d'enregistrer.
        await wrapper.findAll('select.cal-split__mode')[0]!.setValue('percent');
        expect(api.setSplitShare).not.toHaveBeenCalled();
        await wrapper.find('input.cal-split__value').setValue('50');
        await flushPromises();
        expect(api.setSplitShare).toHaveBeenCalledWith('EVT', 'U2', { percent: 50 });
        expect(wrapper.text()).toContain('calendarPage.split.exceeded');
        expect((wrapper.find('input.cal-split__value').element as HTMLInputElement).value).toBe('50');

        await wrapper.findAll('select.cal-split__mode')[1]!.setValue('fixed');
        await wrapper.findAll('input.cal-split__value')[1]!.setValue('30');
        await flushPromises();
        expect(api.setSplitShare).toHaveBeenLastCalledWith('EVT', 'U3', { fixedAmount: 30 });

        await wrapper.findAll('select.cal-split__mode')[0]!.setValue('equal');
        await flushPromises();
        expect(api.setSplitShare).toHaveBeenLastCalledWith('EVT', 'U2', {});
    });

    it('n’affiche pas le partage pour une seule personne', async () => {
        api.budgetSplit.mockResolvedValue({ ...split, people: [split.people[0]!], transfers: [] });
        const wrapper = mount(CalendarEventSplit, { props: { eventPublicId: 'EVT', title: 'Solo' }, global: { stubs } });
        await flushPromises();
        expect(wrapper.text()).toContain('calendarPage.split.alone');
        expect(wrapper.find('select.pick').exists()).toBe(false);
    });
});

describe('CalendarEventGoal', () => {
    beforeEach(() => vi.clearAllMocks());

    const proposal: CalendarEventSavingsGoal = {
        goal: null,
        currency: 'CHF',
        suggestedTarget: 1200,
        suggestedTargetDate: '2027-02-27',
        monthsLeft: 3,
        monthlyNeeded: 400
    };

    it('crée l’objectif proposé et ne propose à lier que les objectifs actifs de même devise', async () => {
        api.eventSavingsGoal.mockResolvedValue(proposal);
        goalsApi.list.mockResolvedValue({
            items: [
                { publicId: 'G1', name: 'Vacances', currency: 'CHF', status: 'active' },
                { publicId: 'G2', name: 'Voyage', currency: 'EUR', status: 'active' }
            ]
        });
        api.createEventSavingsGoal.mockResolvedValue({
            ...proposal,
            goal: { publicId: 'G9', name: 'Ski', currentAmount: 0, targetAmount: 1200, percentReached: 0, targetDate: '2027-02-27' }
        });
        const wrapper = mount(CalendarEventGoal, { props: { eventPublicId: 'EVT' }, global: { stubs } });
        await flushPromises();

        expect(wrapper.findAll('select.pick option').map((o) => o.text())).toEqual(['Vacances']);
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.goal.create')!
            .trigger('click');
        await flushPromises();
        expect(api.createEventSavingsGoal).toHaveBeenCalledWith('EVT');
        expect(wrapper.text()).toContain('Ski');
        expect(wrapper.text()).toContain('calendarPage.goal.unlink');
    });

    it('ne propose plus de création une fois l’événement commencé', async () => {
        api.eventSavingsGoal.mockResolvedValue({ ...proposal, suggestedTargetDate: null, monthsLeft: null, monthlyNeeded: null });
        goalsApi.list.mockResolvedValue({ items: [] });
        const wrapper = mount(CalendarEventGoal, { props: { eventPublicId: 'EVT' }, global: { stubs } });
        await flushPromises();
        expect(wrapper.text()).toContain('calendarPage.goal.started');
        expect(wrapper.text()).not.toContain('calendarPage.goal.create');
    });
});
