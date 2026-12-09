import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import { i18n } from '@/plugins/i18n';
import Footer from '@/components/frontpages/layout/Footer.vue';
import LegalLanguageNotice from '@/components/frontpages/legal/LegalLanguageNotice.vue';
import {
    PUBLIC_LOCALE_KEY,
    applyInitialPublicLocale,
    browserPublicLocale,
    initialPublicLocale,
    resetLandingI18nForTests,
    setPublicLocale
} from '@/components/frontpages/i18n/landing-i18n';
import fr from '@/components/frontpages/i18n/fr.json';
import en from '@/components/frontpages/i18n/en.json';
import de from '@/components/frontpages/i18n/de.json';
import itMessages from '@/components/frontpages/i18n/it.json';

const vuetify = createVuetify({ components });
const RouterLink = { props: ['to'], template: '<a :href="to"><slot /></a>' };

function mountWith(component: object) {
    return mount(component, { global: { plugins: [i18n, vuetify], stubs: { RouterLink } } });
}

/** Toutes les clés feuilles d'un fichier de textes, avec les paramètres `{x}` de chacune. */
function leaves(tree: object, prefix = ''): Record<string, string[]> {
    return Object.entries(tree).reduce<Record<string, string[]>>((acc, [key, value]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'object' && value) return { ...acc, ...leaves(value, path) };
        acc[path] = [...String(value).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
        return acc;
    }, {});
}

afterEach(async () => {
    resetLandingI18nForTests();
    i18n.global.locale.value = 'fr';
});

describe('site public en quatre langues', () => {
    it('donne les mêmes clés et les mêmes paramètres dans les quatre langues', () => {
        const reference = leaves(fr);
        expect(Object.keys(reference).length).toBeGreaterThan(400);
        for (const other of [en, de, itMessages]) expect(leaves(other)).toEqual(reference);
    });

    it('retient la langue du navigateur parmi DE, FR, IT et EN, sinon le français', () => {
        expect(browserPublicLocale(['de-CH', 'fr'])).toBe('de-CH');
        expect(browserPublicLocale(['it'])).toBe('it-CH');
        expect(browserPublicLocale(['es-ES', 'en-GB'])).toBe('en');
        expect(browserPublicLocale(['es-ES'])).toBeNull();
        vi.stubGlobal('navigator', { languages: ['rm-CH'], language: 'rm-CH' });
        expect(initialPublicLocale()).toBe('fr');
        localStorage.setItem(PUBLIC_LOCALE_KEY, 'it-CH');
        expect(initialPublicLocale()).toBe('it-CH');
    });

    it('change la langue depuis le pied de page et garde le choix', async () => {
        const footer = mountWith(Footer);
        const buttons = footer.findAll('[data-test="footer-languages"] button');
        expect(buttons.map((b) => b.text())).toEqual(['DE', 'FR', 'IT', 'EN']);
        expect(footer.text()).toContain('Toute votre vie financière');

        await buttons[0].trigger('click');
        await vi.waitFor(() => expect(i18n.global.locale.value).toBe('de-CH'));
        await flushPromises();
        expect(localStorage.getItem(PUBLIC_LOCALE_KEY)).toBe('de-CH');
        expect(footer.text()).toContain('Ihr ganzes Finanzleben');
        expect(footer.text()).toContain('Datenschutz');
        expect(buttons[0].attributes('aria-pressed')).toBe('true');
        // les textes de l'application restent chargés à côté de ceux du site
        expect(i18n.global.te('common.cancel', 'de-CH')).toBe(true);
    });

    it('applique la langue d’un visiteur à l’arrivée, pas celle d’une personne connectée', async () => {
        localStorage.setItem(PUBLIC_LOCALE_KEY, 'en');
        await applyInitialPublicLocale(true);
        expect(i18n.global.locale.value).toBe('fr');

        await applyInitialPublicLocale(false);
        expect(i18n.global.locale.value).toBe('en');
        expect(i18n.global.t('landing.nav.pricing')).toBe('Pricing');
    });

    it('annonce sur les pages légales que le texte n’existe qu’en français', async () => {
        const notice = mountWith(LegalLanguageNotice);
        expect(notice.find('[data-test="legal-language-notice"]').exists()).toBe(false);
        await setPublicLocale('it-CH', false);
        await flushPromises();
        expect(notice.text()).toContain('solo in francese');
    });
});
