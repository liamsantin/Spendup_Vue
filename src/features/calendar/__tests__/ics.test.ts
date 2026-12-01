import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    calendars: vi.fn(),
    exportCalendarIcs: vi.fn(),
    importIcs: vi.fn()
}));
const saveBlob = vi.hoisted(() => vi.fn());

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
vi.mock('@/features/calendar/feeds', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/calendar/feeds')>()),
    saveBlob
}));
vi.mock('vue-i18n', () => ({
    useI18n: () => ({ t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key) })
}));

import { icsFileName } from '@/features/calendar/feeds';
import CalendarIcsSettings from '@/features/calendar/components/settings/CalendarIcsSettings.vue';

const base = { description: null, color: null, timezone: null, isHidden: false };
const calendars = [
    { ...base, publicId: 'MINE', name: 'Personnel', calendarType: 'personnel', isOwner: true, permission: 'manage' },
    { ...base, publicId: 'FAM', name: 'Famille', calendarType: 'famille', isOwner: false, permission: 'write' },
    { ...base, publicId: 'FRIEND', name: 'Agenda de Paul', calendarType: 'personnel', isOwner: false, permission: 'write' }
];

const SelectStub = {
    props: ['modelValue', 'items'],
    emits: ['update:modelValue'],
    template: `<select class="pick" :value="modelValue" @change="$emit('update:modelValue', $event.target.value)">
        <option v-for="item in items" :key="item.value" :value="item.value">{{ item.title }}</option></select>`
};

function mountSettings() {
    return mount(CalendarIcsSettings, { global: { stubs: { AppSelect: SelectStub } } });
}

async function chooseFile(wrapper: ReturnType<typeof mountSettings>, content: string) {
    const input = wrapper.find('input[type="file"]');
    const file = new File([content], 'agenda.ics', { type: 'text/calendar' });
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
}

describe('export / import .ics', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.calendars.mockResolvedValue({ items: calendars });
    });

    it('nom de fichier sûr', () => {
        expect(icsFileName('  Vacances été 2026 ! ')).toBe('Vacances-été-2026.ics');
        expect(icsFileName('***', 'evenement')).toBe('evenement.ics');
    });

    it('propose ses calendriers et ceux de la famille, pas ceux d’un ami, et télécharge', async () => {
        const blob = new Blob(['BEGIN:VCALENDAR']);
        api.exportCalendarIcs.mockResolvedValue(blob);
        const wrapper = mountSettings();
        await flushPromises();

        const options = wrapper.findAll('[data-test="ics-export"] option').map((o) => o.attributes('value'));
        expect(options).toEqual(['MINE', 'FAM']);

        await wrapper.find('[data-test="ics-export"] .pick').setValue('FAM');
        await wrapper.find('[data-test="ics-export"] button').trigger('click');
        await flushPromises();
        expect(api.exportCalendarIcs).toHaveBeenCalledWith('FAM');
        expect(saveBlob).toHaveBeenCalledWith(blob, 'Famille.ics');
    });

    it('importe le fichier choisi et affiche le bilan', async () => {
        api.importIcs.mockResolvedValue({ created: 3, skipped: 1, errors: ['Événement sans date'] });
        const wrapper = mountSettings();
        await flushPromises();

        const submit = wrapper.find('[data-test="ics-import"] button[type="submit"]');
        expect(submit.attributes('disabled')).toBeDefined();
        await chooseFile(wrapper, 'BEGIN:VCALENDAR\nEND:VCALENDAR');
        await wrapper.find('[data-test="ics-import"]').trigger('submit');
        await flushPromises();

        expect(api.importIcs).toHaveBeenCalledWith('MINE', 'BEGIN:VCALENDAR\nEND:VCALENDAR');
        const result = wrapper.find('[data-test="ics-result"]').text();
        expect(result).toContain('calendarPage.settings.ics.created {"n":3}');
        expect(result).toContain('calendarPage.settings.ics.skipped {"n":1}');
        expect(result).toContain('Événement sans date');
    });

    it('refuse un fichier vide sans appeler l’API', async () => {
        const wrapper = mountSettings();
        await flushPromises();
        await chooseFile(wrapper, '   ');
        await wrapper.find('[data-test="ics-import"]').trigger('submit');
        await flushPromises();
        expect(api.importIcs).not.toHaveBeenCalled();
        expect(wrapper.find('[role="alert"]').text()).toBe('calendarPage.settings.ics.tooBig');
    });
});
