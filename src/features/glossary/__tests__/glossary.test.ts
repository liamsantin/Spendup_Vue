import fs from 'node:fs';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import GlossaryList from '@/features/glossary/components/GlossaryList.vue';
import GlossaryTip from '@/features/glossary/components/GlossaryTip.vue';
import { GLOSSARY } from '@/features/glossary/data/catalogue';
import de from '@/features/glossary/data/de';
import en from '@/features/glossary/data/en';
import fr from '@/features/glossary/data/fr';
import it_ from '@/features/glossary/data/it';
import { findGlossaryTerms, glossaryEntry, glossarySourceUrl, searchGlossary } from '@/features/glossary/glossary';
import * as placements from '@/features/glossary/placements';
import { GLOSSARY_TOPICS, type GlossaryTexts } from '@/features/glossary/types';
import { i18n, setI18nLocale } from '@/plugins/i18n';
import { appSourceFiles } from '@/test/app-source';
import { axeViolations } from '@/test/axe';
import { flatDialogs } from '@/test/flat-dialogs';
import localeDe from '@/utils/locales/de.json';
import localeEn from '@/utils/locales/en.json';
import localeFr from '@/utils/locales/fr.json';
import localeIt from '@/utils/locales/it.json';

const LANGUAGES: [string, GlossaryTexts, { glossary: { organizations: Record<string, string> } }][] = [
    ['fr', fr, localeFr],
    ['en', en, localeEn],
    ['de', de, localeDe],
    ['it', it_, localeIt]
];
const IDS = GLOSSARY.map((entry) => entry.id);

/** Sites officiels, ou de l'organisme qui fixe la norme (SIX pour les paiements, FINMA pour les banques). */
const OFFICIAL_HOSTS = /(^|\.)(admin\.ch|ch\.ch|ahv-iv\.ch|six-group\.com|ebill\.ch|finma\.ch|snb\.ch)$/;

describe('catalogue', () => {
    it('chaque fiche a un thème, une page officielle relue et des voisins qui existent', () => {
        expect(new Set(IDS).size).toBe(IDS.length);
        for (const { id, topic, related, source } of GLOSSARY) {
            expect(GLOSSARY_TOPICS, id).toContain(topic);
            expect(
                related.filter((other) => other === id || !IDS.includes(other)),
                id
            ).toEqual([]);
            expect(source.verifiedAt, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            for (const url of Object.values(source.urls)) {
                expect(new URL(url).protocol, url).toBe('https:');
                expect(new URL(url).hostname, url).toMatch(OFFICIAL_HOSTS);
            }
        }
    });

    it.each(LANGUAGES)('%s : mêmes fiches, dans le même ordre, sans texte vide ni trop long', (language, texts, locale) => {
        expect(Object.keys(texts)).toEqual(IDS);
        for (const [id, { name, aliases, short, long }] of Object.entries(texts)) {
            for (const text of [name, short, long, ...aliases]) expect(text.trim(), id).not.toBe('');
            expect(short.length, id).toBeLessThanOrEqual(160);
            expect(long.length, id).toBeLessThanOrEqual(600);
            if (language === 'de') expect(`${name}${short}${long}`, id).not.toContain('ß');
        }
        for (const { source } of GLOSSARY) expect(locale.glossary.organizations[source.organization], source.organization).toBeTruthy();
    });

    it('chaque « ? » de l’application mène à une fiche', () => {
        const placed = [
            ...appSourceFiles(/\.vue$/).flatMap((file) =>
                [...fs.readFileSync(file, 'utf8').matchAll(/\sterm="([^"]+)"/g)].map((match) => match[1])
            ),
            ...Object.values(placements).flatMap((terms) => (typeof terms === 'function' ? [] : (Object.values(terms) as string[])))
        ];
        expect(placed.length).toBeGreaterThan(30);
        expect(placed.filter((term) => !glossaryEntry(term))).toEqual([]);
    });

    it('sans page dans la langue demandée, la source s’ouvre en français', () => {
        const entry = GLOSSARY.find(({ source }) => !source.urls.en)!;
        expect(glossarySourceUrl(entry, 'en')).toEqual({ url: entry.source.urls.fr, inFrench: true });
        expect(glossarySourceUrl(entry, 'fr').inFrench).toBe(false);
    });
});

describe('recherche', () => {
    const names = (query: string) => searchGlossary(fr, query).map(({ id }) => id);

    it('trouve par le nom, un sigle, sans accents, et avec l’apostrophe du clavier', () => {
        expect(names('BVG')).toEqual(['lpp']);
        expect(names('prevoyance professionnelle')).toContain('lpp');
        expect(names("d'impôt")).toEqual(names('d’impôt'));
        expect(names('zzz')).toEqual([]);
        expect(names('')).toEqual(IDS);
    });

    it('le sigle exact passe en tête, puis les termes qui commencent par la recherche', () => {
        expect(names('franchise')[0]).toBe('franchise');
        expect(names('ai')[0]).toBe('ai');
    });

    it('la recherche globale ne propose que les termes dont le nom correspond', async () => {
        const found = await findGlossaryTerms('franchise', 'fr', 5);
        expect(found.map(({ id }) => id)).toEqual(['franchise']);
        expect(await findGlossaryTerms('Rente', 'fr', 2)).toHaveLength(2);
    });
});

describe('à l’écran', () => {
    let wrapper: VueWrapper | null = null;

    async function render(component: Parameters<typeof mount>[0], props: Record<string, unknown>) {
        const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] });
        wrapper = mount(component, {
            props,
            attachTo: document.body,
            global: { plugins: [i18n, router], stubs: { ...flatDialogs, AppTooltip: true } }
        }) as VueWrapper;
        await flushPromises();
        await vi.waitFor(() => expect(wrapper!.find('button').exists()).toBe(true));
        return wrapper;
    }

    beforeEach(async () => {
        vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
        await setI18nLocale('fr');
    });

    afterEach(() => {
        wrapper?.unmount();
        wrapper = null;
        vi.unstubAllGlobals();
    });

    it('« ? » : sa définition courte, puis la fiche et ses voisines sans quitter la page', async () => {
        const tip = await render(GlossaryTip, { term: 'franchise' });
        const help = tip.get('button');
        expect(help.attributes('aria-label')).toBe(`Franchise : ${fr.franchise.short}`);

        await help.trigger('click');
        const dialog = tip.get('[data-test="dialog"]');
        expect(dialog.get('h2').text()).toBe('Franchise');
        expect(dialog.text()).toContain(fr.franchise.long);
        expect(dialog.get('a').attributes()).toMatchObject({ target: '_blank', rel: 'noopener noreferrer' });

        await dialog
            .findAll('button')
            .find((item) => item.text() === 'Quote-part')!
            .trigger('click');
        expect(tip.get('[data-test="dialog"] h2').text()).toBe('Quote-part');
        expect(await axeViolations(tip.element)).toEqual([]);
    });

    it('sans terme, rien ne s’affiche', async () => {
        wrapper = mount(GlossaryTip, { props: { term: null }, global: { plugins: [i18n] } }) as VueWrapper;
        await flushPromises();
        expect(wrapper.find('button').exists()).toBe(false);
    });

    it('page : une fiche demandée par l’adresse est dépliée, la recherche réduit la liste', async () => {
        const list = await render(GlossaryList, { term: 'iban' });
        await flushPromises();
        const opened = list.findAll('[aria-expanded="true"]');
        expect(opened).toHaveLength(1);
        expect(opened[0].text()).toContain('IBAN');
        expect(list.get('[role=status]').text()).toBe(`${IDS.length} termes`);

        await list.get('input').setValue('quote');
        expect(list.get('[role=status]').text()).toMatch(/^\d+ termes?$/);
        expect(list.text()).toContain('Quote-part');
        expect(list.text()).not.toContain('SARON');
        await list.get('input').setValue('zzz');
        expect(list.get('[role=status]').text()).toBe('Aucun terme ne correspond.');
        expect(await axeViolations(list.element)).toEqual([]);
    });
});
