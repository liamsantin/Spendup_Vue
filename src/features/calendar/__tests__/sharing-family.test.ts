import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    calendars: vi.fn(),
    shares: vi.fn(),
    shareWithFamily: vi.fn(),
    unshareFamily: vi.fn(),
    createCalendar: vi.fn(),
    updateMyShare: vi.fn()
}));

vi.mock('@/features/calendar/api', () => ({ calendarApi: api }));
vi.mock('@/features/friends', () => ({ listAllFriends: () => Promise.resolve([]) }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));

import CalendarSharingSettings from '@/features/calendar/components/settings/CalendarSharingSettings.vue';

const AppSelectStub = {
    props: ['modelValue', 'items'],
    emits: ['update:modelValue'],
    template: `<select class="pick" :value="modelValue" @change="$emit('update:modelValue', $event.target.value)">
        <option v-for="item in items" :key="item.value" :value="item.value">{{ item.value }}</option></select>`
};

const personal = {
    publicId: 'CAL',
    name: 'Personnel',
    description: null,
    calendarType: 'personnel',
    color: null,
    timezone: null,
    isOwner: true,
    permission: 'manage',
    isHidden: false
};
const fromFamily = { ...personal, publicId: 'CAL2', name: 'Agenda de Léa', isOwner: false, permission: 'read', viaFamily: true };

function mountSettings() {
    return mount(CalendarSharingSettings, {
        global: { stubs: { AppSelect: AppSelectStub, AppSwitch: true, RouterLink: { template: '<a><slot /></a>' } } }
    });
}

describe('partage des calendriers avec la famille', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.shares.mockResolvedValue({ items: [], family: null });
    });

    it('calendrier reçu au niveau « gestion » : partage possible sans le niveau gestion ni la famille, propriétaire affiché', async () => {
        const managed = { ...personal, publicId: 'MAN', name: 'Sorties', isOwner: false, permission: 'manage', ownerName: 'Léa' };
        api.calendars.mockResolvedValue({ items: [managed], familyName: 'Dupont' });
        const wrapper = mountSettings();
        await flushPromises();
        expect(api.shares).toHaveBeenCalledWith('MAN');
        expect(wrapper.find('[data-test="cal-sharing-managed-owner"]').text()).toContain('calendarPage.sharing.ownedBy');
        expect(wrapper.find('.cal-sharing__family').exists()).toBe(false);
        expect(wrapper.text()).toContain('Léa ·');
    });

    it('sans famille : ni partage famille ni calendriers Famille', async () => {
        api.calendars.mockResolvedValue({ items: [personal], familyName: null });
        const wrapper = mountSettings();
        await flushPromises();
        expect(wrapper.find('.cal-sharing__family').exists()).toBe(false);
        expect(wrapper.text()).not.toContain('calendarPage.sharing.familyCalendars');
        // renvoi vers la page du foyer (phase 3 de la roadmap Foyer)
        const noFamily = wrapper.find('[data-test="cal-no-family"]');
        expect(noFamily.text()).toContain('calendarPage.sharing.noFamily');
        expect(noFamily.html()).toContain('/app/foyer');
    });

    it('couleur propre au membre pour un calendrier reçu par la famille et un calendrier Famille', async () => {
        const familyCalendar = { ...personal, publicId: 'FAM', name: 'Maison', calendarType: 'famille', color: '#336699' };
        api.calendars.mockResolvedValue({ items: [personal, fromFamily, familyCalendar], familyName: 'Dupont' });
        api.updateMyShare.mockImplementation((id: string, payload: { color?: string }) =>
            Promise.resolve({ ...(id === 'FAM' ? familyCalendar : fromFamily), ...payload })
        );
        const wrapper = mountSettings();
        await flushPromises();

        const received = wrapper.find('[data-test="cal-sharing-color"]');
        await received.setValue('#112233');
        await received.trigger('change');
        await flushPromises();
        expect(api.updateMyShare).toHaveBeenCalledWith('CAL2', { color: '#112233' });

        const family = wrapper.find('[data-test="cal-family-color"]');
        await family.setValue('#445566');
        await family.trigger('change');
        await flushPromises();
        expect(api.updateMyShare).toHaveBeenCalledWith('FAM', { color: '#445566' });
        expect(wrapper.text()).toContain('calendarPage.sharing.familyOwnPrefs');
    });

    it('partage puis retire un calendrier, crée un calendrier Famille, reçu par la famille sans quitter', async () => {
        api.calendars.mockResolvedValue({ items: [personal, fromFamily], familyName: 'Dupont' });
        api.shareWithFamily.mockResolvedValue({ familyName: 'Dupont', permission: 'write' });
        api.createCalendar.mockResolvedValue({ ...personal, publicId: 'FAM', name: 'Maison', calendarType: 'famille' });
        const wrapper = mountSettings();
        await flushPromises();

        const select = wrapper.find('.cal-sharing__family select');
        expect((select.element as HTMLSelectElement).value).toBe('none');
        expect(wrapper.findAll('.cal-sharing__family option').map((o) => o.text())).not.toContain('manage');

        api.shares.mockResolvedValue({ items: [], family: { familyName: 'Dupont', permission: 'write' } });
        await select.setValue('write');
        await flushPromises();
        expect(api.shareWithFamily).toHaveBeenCalledWith('CAL', 'write');

        await wrapper.find('.cal-sharing__family select').setValue('none');
        await flushPromises();
        expect(api.unshareFamily).toHaveBeenCalledWith('CAL');

        // Reçu par la famille : couleur et masquage propres, mais pas de départ.
        expect(wrapper.text()).toContain('calendarPage.sharing.viaFamily');
        expect(wrapper.findAll('button').some((b) => b.text() === 'calendarPage.sharing.leave')).toBe(false);

        await wrapper.find('#cal-family-new').setValue('Maison');
        await wrapper.find('form.cal-sharing__create').trigger('submit');
        await flushPromises();
        expect(api.createCalendar).toHaveBeenCalledWith({ name: 'Maison', calendarType: 'famille' });
        expect(wrapper.text()).toContain('Maison');
        expect(wrapper.text()).not.toContain('calendarPage.sharing.familyEmpty');
    });
});
