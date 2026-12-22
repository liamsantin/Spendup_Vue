import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import { i18n } from '@/plugins/i18n';
import { setDisplayPreferences } from '@/features/user-settings/display-preferences';

const vuetify = createVuetify({ components });

/** Menu toujours ouvert : le sélecteur est rendu sans clic. */
const MenuOpen = { template: '<div><slot name="activator" :props="{}" /><slot /></div>' };

function mountPicker(modelValue = '2026-01-05') {
    return mount(AppDatePicker, {
        props: { modelValue },
        global: { plugins: [vuetify], stubs: { AppMenu: MenuOpen } }
    });
}

afterEach(() => {
    setDisplayPreferences(null);
    i18n.global.locale.value = 'fr';
});

describe('AppDatePicker — accessibilité', () => {
    function mountWithActivator(open: boolean) {
        const activator = `{ 'aria-expanded': '${open}', 'aria-haspopup': 'menu', 'aria-controls': 'v-menu-1', 'aria-owns': 'v-menu-1' }`;
        return mount(AppDatePicker, {
            props: { modelValue: '2026-01-05', label: 'Début' },
            global: {
                plugins: [vuetify],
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
        expect(wrapper.find('.v-field').attributes('role')).toBeUndefined();
    });

    it('relie le champ au calendrier ouvert, présenté comme un dialogue nommé', async () => {
        const wrapper = mountWithActivator(true);
        await nextTick();
        const input = wrapper.find('input');
        expect(input.attributes('aria-expanded')).toBe('true');
        expect(input.attributes('aria-controls')).toBe('v-menu-1');
        expect(wrapper.find('[role="dialog"]').attributes('aria-label')).toBe('Début');
    });
});

describe('AppDatePicker et réglages régionaux', () => {
    it('passe le premier jour de semaine des réglages à Vuetify (ISO 1 = lundi → 1)', () => {
        setDisplayPreferences({ firstDayOfWeek: 1 });
        const picker = mountPicker().findComponent({ name: 'AppCalendar' });
        expect(Number(picker.props('firstDayOfWeek'))).toBe(1);
    });

    it('convertit dimanche (ISO 7) en 0 pour Vuetify', () => {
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
});
