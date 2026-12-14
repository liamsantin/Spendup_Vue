import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/utils/errors/app-error';

const api = vi.hoisted(() => ({
    calendars: vi.fn(),
    preferences: vi.fn(),
    createEvent: vi.fn(),
    getEvent: vi.fn(),
    eventBudget: vi.fn(),
    budgetSuggestions: vi.fn(),
    setEventBudget: vi.fn()
}));

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
vi.mock('@/features/calendar/payload', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/calendar/payload')>()),
    buildCreateEventPayload: () => ({
        ok: true,
        payload: { calendarPublicId: 'CAL', title: 'Mariage', isFullDay: true, startDate: '2026-09-05' }
    })
}));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));

import BudgetSection from '@/features/calendar/components/forms/CalendarEventBudget.vue';
import FormModal from '@/features/calendar/components/modals/CalendarEventFormModal.vue';

const modalStubs = {
    AppModalBase: { template: '<div><slot /><slot name="footer" :close="() => {}" /></div>' },
    AppSelect: true,
    AppAlert: { template: '<div class="alert"><slot /></div>' },
    AppConfirmationModal: true,
    CalendarEventForm: true,
    CalendarEventGuests: true,
    CalendarEventPoll: true,
    CalendarEventBudget: true,
    CalendarEventScopeDialog: true,
    EntityAttachmentsPanel: { props: ['source', 'title'], template: '<div class="files-panel">{{ source.key }}</div>' }
};

async function openCreate() {
    const wrapper = mount(FormModal, { props: { modelValue: false, date: '2026-09-05' }, global: { stubs: modalStubs } });
    await wrapper.setProps({ modelValue: true });
    await flushPromises();
    return wrapper;
}

function saveButton(wrapper: Awaited<ReturnType<typeof openCreate>>) {
    return wrapper.findAll('button').find((b) => b.text() === 'common.save')!;
}

describe('budget à la création d’un événement', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.calendars.mockResolvedValue({ items: [{ publicId: 'CAL', name: 'Personnel', permission: 'manage', isHidden: false }] });
        api.preferences.mockResolvedValue({ defaultCalendarId: 'CAL' });
        api.createEvent.mockResolvedValue({ publicId: 'E1' });
    });

    it('sans budget saisi, crée l’événement seul', async () => {
        const wrapper = await openCreate();
        await saveButton(wrapper).trigger('click');
        await flushPromises();
        expect(api.createEvent).toHaveBeenCalledWith(expect.not.objectContaining({ budget: expect.anything() }));
    });

    it('envoie le budget avec l’événement, refuse un montant invalide', async () => {
        const wrapper = await openCreate();
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.budget.add')!
            .trigger('click');
        const input = wrapper.find('#cal-create-budget');
        await input.setValue('-3');
        await saveButton(wrapper).trigger('click');
        await flushPromises();
        expect(api.createEvent).not.toHaveBeenCalled();
        expect(wrapper.text()).toContain('calendarPage.form.errors.budgetInvalid');

        await input.setValue('1500,50');
        await input.trigger('keydown', { key: 'Enter' });
        await flushPromises();
        expect(api.createEvent).toHaveBeenCalledWith(
            expect.objectContaining({ title: 'Mariage', budget: { eventType: 'other', plannedBudget: 1500.5 } })
        );
    });
});

describe('fenêtre ouverte dès le montage (lien ?event= d’une notification)', () => {
    it('charge l’événement', async () => {
        vi.clearAllMocks();
        api.calendars.mockResolvedValue({ items: [] });
        api.getEvent.mockResolvedValue(null);
        mount(FormModal, { props: { modelValue: true, eventPublicId: 'E1', date: '2026-09-05' }, global: { stubs: modalStubs } });
        await flushPromises();
        expect(api.getEvent).toHaveBeenCalledWith('E1');
    });
});

describe('pièces jointes d’un événement', () => {
    it('affiche le panneau de la bibliothèque en modification seulement', async () => {
        vi.clearAllMocks();
        api.calendars.mockResolvedValue({ items: [{ publicId: 'CAL', name: 'Personnel', permission: 'manage', isHidden: false }] });
        api.preferences.mockResolvedValue({ defaultCalendarId: 'CAL' });
        api.getEvent.mockResolvedValue({
            publicId: 'E1',
            calendarPublicId: 'CAL',
            title: 'Concert',
            isFullDay: false,
            startUtc: '2026-09-05T18:00:00Z',
            endUtc: '2026-09-05T21:00:00Z',
            timezone: 'Europe/Zurich',
            rowVersion: 1,
            reminders: []
        });
        const edit = mount(FormModal, {
            props: { modelValue: true, eventPublicId: 'E1', date: '2026-09-05' },
            global: { stubs: modalStubs }
        });
        await flushPromises();
        expect(edit.find('.files-panel').text()).toBe('calendarEvent:E1');

        const create = await openCreate();
        expect(create.find('.files-panel').exists()).toBe(false);
    });
});

describe('budget prévu d’un événement existant', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.eventBudget.mockRejectedValue(new AppError('absent', 404));
    });

    it('Entrée dans « Budget prévu » enregistre', async () => {
        api.setEventBudget.mockResolvedValue({
            eventType: 'other',
            plannedBudget: 200,
            currency: 'CHF',
            spent: 0,
            remaining: 200,
            transactions: [],
            lines: []
        });
        api.budgetSuggestions.mockResolvedValue({ items: [] });
        const wrapper = mount(BudgetSection, {
            props: { eventPublicId: 'E1' },
            global: {
                stubs: {
                    AppSelect: true,
                    AppAlert: true,
                    CalendarEventBudgetLines: true,
                    CalendarEventSplit: true,
                    CalendarEventGoal: true
                }
            }
        });
        await flushPromises();
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'calendarPage.budget.add')!
            .trigger('click');
        const input = wrapper.find('#cal-budget-planned');
        await input.setValue('200');
        await input.trigger('keydown', { key: 'Enter' });
        await flushPromises();
        expect(api.setEventBudget).toHaveBeenCalledWith('E1', expect.objectContaining({ plannedBudget: 200 }));
    });
});
