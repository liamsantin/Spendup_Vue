import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppLocaleProvider from '@/components/shared/locale-provider/AppLocaleProvider.vue';
import { i18n } from '@/plugins/i18n';
import { setDisplayPreferences } from '@/features/user-settings/display-preferences';

/** Menu toujours ouvert : le sélecteur est rendu sans clic. */
const MenuOpen = { template: '<div><slot name="activator" :props="{}" /><slot /></div>' };

function mountPicker(modelValue = '2026-01-05') {
    return mount(AppDatePicker, {
        props: { modelValue },
        global: { stubs: { AppMenu: MenuOpen } }
    });
}

afterEach(() => {
    setDisplayPreferences(null);
    i18n.global.locale.value = 'fr';
});

describe('AppDatePicker — accessibilité', () => {
    function mountWithActivator(open: boolean) {
        const activator = `{ 'aria-expanded': '${open}', 'aria-haspopup': 'menu', 'aria-controls': 'app-menu-1', 'aria-owns': 'app-menu-1' }`;
        return mount(AppDatePicker, {
            props: { modelValue: '2026-01-05', label: 'Début' },
            global: {
                stubs: {
                    AppMenu: {
                        props: ['modelValue'],
                        emits: ['update:modelValue'],
                        mounted(this: { $emit: (event: string, value: boolean) => void }) {
                            this.$emit('update:modelValue', open);
                        },
                        template: `<div><slot name="activator" :props="${activator.replace(/"/g, '&quot;')}" /><slot v-if="modelValue" /></div>`
                    }
                }
            }
        });
    }

    it('expose le champ comme combobox annonçant un calendrier fermé', async () => {
        const wrapper = mountWithActivator(false);
        await nextTick();
        const input = wrapper.find('input');
        expect(input.attributes('role')).toBe('combobox');
        expect(input.attributes('aria-haspopup')).toBe('dialog');
        expect(input.attributes('aria-expanded')).toBe('false');
        expect(input.attributes('aria-controls')).toBeUndefined();
        expect(input.attributes('aria-owns')).toBeUndefined();
        expect(wrapper.find('.kit-field').attributes('role')).toBeUndefined();
    });

    it('relie le champ au calendrier ouvert, présenté comme un dialogue nommé', async () => {
        const wrapper = mountWithActivator(true);
        await nextTick();
        const input = wrapper.find('input');
        expect(input.attributes('aria-expanded')).toBe('true');
        expect(input.attributes('aria-controls')).toBe('app-menu-1');
        expect(wrapper.find('[role="dialog"]').attributes('aria-label')).toBe('Début');
    });
});

describe('AppDatePicker et réglages régionaux', () => {
    it('passe le premier jour de semaine des réglages au calendrier (ISO 1 = lundi → 1)', () => {
        setDisplayPreferences({ firstDayOfWeek: 1 });
        const picker = mountPicker().findComponent({ name: 'AppCalendar' });
        expect(Number(picker.props('firstDayOfWeek'))).toBe(1);
    });

    it('convertit dimanche (ISO 7) en 0 pour le calendrier', () => {
        setDisplayPreferences({ firstDayOfWeek: 7 });
        const picker = mountPicker().findComponent({ name: 'AppCalendar' });
        expect(Number(picker.props('firstDayOfWeek'))).toBe(0);
    });

    it('affiche la date dans la locale complète des réglages, pas en `fr-FR`', async () => {
        setDisplayPreferences({ locale: 'de-CH' });
        i18n.global.locale.value = 'de-CH';
        const wrapper = mountPicker();
        await nextTick();
        expect((wrapper.find('input').element as HTMLInputElement).value).toBe(
            new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium' }).format(new Date(2026, 0, 5))
        );
    });

    it('formate l’en-tête du calendrier dans la région des réglages, et le suit quand elle change', async () => {
        const jour = (locale: string) =>
            new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(2026, 0, 5));
        expect(jour('en-GB')).not.toBe(jour('en-US'));
        setDisplayPreferences({ locale: 'en-GB' });
        const wrapper = mount(
            {
                components: { AppDatePicker, AppLocaleProvider },
                template: '<AppLocaleProvider locale="en"><AppDatePicker model-value="2026-01-05" /></AppLocaleProvider>'
            },
            { global: { stubs: { AppMenu: MenuOpen } } }
        );
        const header = () => wrapper.get('.app-calendar-header').text();
        expect(header()).toContain(jour('en-GB'));
        setDisplayPreferences({ locale: 'en-US' });
        await nextTick();
        expect(header()).toContain(jour('en-US'));
        // Réglages dans une autre langue : région par défaut de la langue affichée.
        setDisplayPreferences({ locale: 'fr-CH' });
        await nextTick();
        expect(header()).toContain(jour('en-US'));
    });
});
