import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import de from '@/utils/locales/de.json';
import en from '@/utils/locales/en.json';
import fr from '@/utils/locales/fr.json';
import it_ from '@/utils/locales/it.json';

const accounts = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('@/features/accounts/api', () => ({ accountsApi: accounts }));
vi.mock('@/features/calendar/api', () => ({ calendarApi: { calendars: vi.fn().mockResolvedValue({ items: [] }) } }));
vi.mock('@/features/calendar/composables/useCalendarPreferences', () => ({
    useCalendarPreferences: () => ({ load: vi.fn().mockResolvedValue({}), save: vi.fn() })
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } }) }));

import CalendarSettingsForm from '@/features/calendar/components/settings/CalendarSettingsForm.vue';

describe('réglages du calendrier', () => {
    beforeEach(() => vi.clearAllMocks());

    it('propose ses comptes et ceux du foyer comme compte de référence, pas un compte prêté par un ami', async () => {
        accounts.list.mockResolvedValue({
            items: [
                { publicId: 'mine', name: 'Le mien', isActive: true, isOwned: true, isFamily: false },
                { publicId: 'joint', name: 'Commun', isActive: true, isOwned: false, isFamily: true },
                { publicId: 'lent', name: 'Prêté', isActive: true, isOwned: false, isFamily: false }
            ]
        });
        const wrapper = mount(CalendarSettingsForm, { global: { stubs: { AppSelect: true, AppSwitch: true, RouterLink: true } } });
        await flushPromises();
        const choices = wrapper.findAllComponents({ name: 'AppSelect' }).map((select) => {
            const { items } = select.props() as { items: { value: unknown }[] };
            return items.map((item) => item.value);
        });
        expect(choices).toContainEqual(['', 'mine', 'joint']);
    });

    /** Le résumé part à l'heure des rappels, un réglage des Préférences : le texte le nomme au lieu de citer une heure. */
    it.each([
        ['fr', fr],
        ['en', en],
        ['de', de],
        ['it', it_]
    ])('le texte du résumé renvoie au réglage de l’heure (%s)', (_language, locale) => {
        expect(locale.calendarPage.settings.digestHint).toContain(locale.userSettings.planning.reminderHour);
        expect(locale.calendarPage.settings.digestHint).toContain(locale.nav.items.preferences);
    });
});
