/**
 * Chaque page publique se rend dans les quatre langues sans clé manquante : une clé absente s'afficherait telle quelle
 * (`landing.…`), et un texte resté en français trahirait une chaîne oubliée.
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import { i18n, type AppLocale } from '@/plugins/i18n';
import { crossHref } from '@/utils/helpers/app-target';
import { setPublicLocale, resetLandingI18nForTests } from '@/components/frontpages/i18n/landing-i18n';
import PublicHomePage from '@/views/front-pages/PublicHomePage.vue';
import FeaturesPage from '@/views/front-pages/FeaturesPage.vue';
import PricingPage from '@/views/front-pages/PricingPage.vue';
import AboutPage from '@/views/front-pages/AboutPage.vue';
import ContactPage from '@/views/front-pages/ContactPage.vue';
import DownloadPage from '@/views/front-pages/DownloadPage.vue';

const vuetify = createVuetify({ components });
const pages = { PublicHomePage, FeaturesPage, PricingPage, AboutPage, ContactPage, DownloadPage };

/** Une phrase française propre à chaque page, qui ne doit plus apparaître dans une autre langue. */
const frenchMarkers = ['Commencer gratuitement', 'Toute votre vie financière', 'Télécharger pour Windows'];

async function render(page: object) {
    setActivePinia(createPinia());
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<div />' } }] });
    await router.push('/');
    const wrapper = mount(page, {
        global: {
            plugins: [i18n, vuetify, router],
            directives: { reveal: {} },
            mocks: { $crossHref: crossHref },
            stubs: { HomeIntro: true, Teleport: true, AppTopBar: { template: '<div><slot /></div>' } }
        }
    });
    await flushPromises();
    return wrapper;
}

// jsdom n'a pas de ResizeObserver, dont le champ de message Vuetify a besoin
beforeEach(() => {
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            unobserve() {}
            disconnect() {}
        }
    );
});

afterEach(() => {
    resetLandingI18nForTests();
    i18n.global.locale.value = 'fr';
});

describe.each(['fr', 'en', 'de-CH', 'it-CH'] as AppLocale[])('pages publiques en %s', (locale) => {
    it.each(Object.entries(pages))('%s : aucune clé manquante', async (_, page) => {
        await setPublicLocale(locale, false);
        const text = (await render(page)).text();
        expect(text).not.toMatch(/landing\.[a-z]/i);
        expect(text.length).toBeGreaterThan(200);
        if (locale !== 'fr') for (const marker of frenchMarkers) expect(text).not.toContain(marker);
        // en anglais, aucun mot français courant ne doit rester
        if (locale === 'en') expect(text.match(/[^.]{0,30}\b(vos|votre|les|des|pour|avec|sans|une)\b[^.]{0,30}/gi)).toBeNull();
    });
});
