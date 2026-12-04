import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, watchEffect, type WatchStopHandle } from 'vue';
import { useDate } from 'vuetify';
import * as components from 'vuetify/components';
import vuetify, { applyVuetifyDateLocale } from '@/plugins/vuetify';
import { i18n } from '@/plugins/i18n';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import { resolveFormatLocale, setDisplayPreferences } from '@/features/user-settings/display-preferences';

/** Même liaison que le point d'entrée : langue de l'interface → locale de format des réglages → dates Vuetify. */
function bindDateLocale(): WatchStopHandle {
    return watchEffect(() => {
        const appLocale = i18n.global.locale.value;
        applyVuetifyDateLocale(appLocale, resolveFormatLocale(appLocale));
    });
}

/** Lit la locale de l'adaptateur de dates qu'un composant Vuetify (sélecteur de dates) obtient à sa création. */
function adapterLocale(): string {
    let locale = '';
    const Probe = defineComponent({
        setup() {
            locale = String(useDate().locale);
            return () => h('div');
        }
    });
    mount(Probe, { global: { plugins: [vuetify] } }).unmount();
    return locale;
}

/** Menu toujours ouvert : le sélecteur est rendu sans clic. */
const VMenuOpen = { template: '<div><slot name="activator" :props="{}" /><slot /></div>' };

let stop: WatchStopHandle | null = null;

afterEach(() => {
    stop?.();
    stop = null;
    setDisplayPreferences(null);
    i18n.global.locale.value = 'fr';
    vuetify.locale.current.value = 'fr';
    applyVuetifyDateLocale('fr', 'fr-CH');
    applyVuetifyDateLocale('en', 'en-US');
});

describe('locale des dates Vuetify alignée sur le réglage `locale`', () => {
    it('`applyVuetifyDateLocale` remplace la locale associée à la langue et celle de l’adaptateur global', () => {
        applyVuetifyDateLocale('fr', 'fr-BE');
        expect(vuetify.date.options.locale.fr).toBe('fr-BE');
        expect(vuetify.date.instance.locale).toBe('fr-BE');
    });

    it('le réglage change : la locale de format Vuetify suit (même langue, région conservée)', async () => {
        setDisplayPreferences({ locale: 'fr-CH' });
        stop = bindDateLocale();
        expect(vuetify.date.options.locale.fr).toBe('fr-CH');

        setDisplayPreferences({ locale: 'fr-BE' });
        await nextTick();
        expect(vuetify.date.options.locale.fr).toBe('fr-BE');
        expect(vuetify.date.instance.locale).toBe('fr-BE');
    });

    it('la langue de l’interface change : la locale de format suit la nouvelle langue', async () => {
        setDisplayPreferences({ locale: 'en-GB' });
        stop = bindDateLocale();
        i18n.global.locale.value = 'en';
        await nextTick();
        expect(vuetify.date.options.locale.en).toBe('en-GB');
        expect(vuetify.date.instance.locale).toBe('en-GB');
    });

    it('un sélecteur de dates créé après le changement utilise la locale des réglages', async () => {
        setDisplayPreferences({ locale: 'en-GB' });
        stop = bindDateLocale();
        i18n.global.locale.value = 'en';
        vuetify.locale.current.value = 'en';
        await nextTick();
        expect(adapterLocale()).toBe('en-GB');
    });

    it('AppDatePicker : l’en-tête du calendrier est formaté dans la région des réglages', async () => {
        setDisplayPreferences({ locale: 'en-GB' });
        stop = bindDateLocale();
        i18n.global.locale.value = 'en';
        vuetify.locale.current.value = 'en';
        await nextTick();

        const wrapper = mount(AppDatePicker, {
            props: { modelValue: '2026-01-05' },
            global: { plugins: [vuetify], components, stubs: { VMenu: VMenuOpen } }
        });
        await nextTick();
        const header = wrapper.get('.v-date-picker-header').text();
        const gb = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(2026, 0, 5));
        const us = new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(2026, 0, 5));
        expect(gb).not.toBe(us);
        expect(header).toContain(gb);
        wrapper.unmount();
    });
});
