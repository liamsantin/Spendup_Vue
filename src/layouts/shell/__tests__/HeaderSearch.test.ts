import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { i18n } from '@/plugins/i18n';
import { axeViolations } from '@/test/axe';
import { createTestPinia } from '@/test/pinia';

vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import { demoDb, resetDemoDb } from '@/features/demo/db';
import { searchApi } from '@/features/search/api';
import HeaderSearch from '../components/HeaderSearch.vue';

let wrapper: VueWrapper;
let push: ReturnType<typeof vi.fn>;

beforeEach(async () => {
    createTestPinia();
    resetDemoDb();
    Element.prototype.scrollIntoView = vi.fn();
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { template: '<div />' } }] });
    await router.push('/');
    push = vi.spyOn(router, 'push') as never;
    wrapper = mount(HeaderSearch, { attachTo: document.body, global: { plugins: [i18n, router] } });
});

afterEach(() => {
    wrapper.unmount();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

const input = () => wrapper.get<HTMLInputElement>('input');
const key = (name: string) => input().trigger('keydown', { key: name });
const titles = () => wrapper.findAll('[role=option] .su-menu-item__title').map((item) => item.text());
const active = () => wrapper.find('[aria-selected=true] .su-menu-item__title').text();

async function type(text: string) {
    await input().trigger('focus');
    await input().setValue(text);
    await vi.waitFor(() => expect(wrapper.text()).not.toContain('Recherche…'), { timeout: 4000 });
}

function shortcut(init: KeyboardEventInit = {}) {
    const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true, bubbles: true, ...init });
    window.dispatchEvent(event);
    return event;
}

describe('recherche du header', () => {
    it('Ctrl+K l’ouvre avec les actions courantes ; Échap rend le clavier où il était', async () => {
        const button = document.body.appendChild(document.createElement('button'));
        button.focus();
        expect(shortcut().defaultPrevented).toBe(true);
        await flushPromises();
        expect(document.activeElement).toBe(input().element);
        expect(titles()).toEqual(expect.arrayContaining(['Nouvelle transaction', 'Importer un relevé', 'Nouveau budget', 'Aide']));

        await key('Escape');
        expect(document.activeElement).toBe(button);
        expect(input().attributes('aria-expanded')).toBe('false');
    });

    it('Ctrl+K laisse le clavier à une fenêtre ouverte', () => {
        const dialog = document.body.appendChild(document.createElement('div'));
        dialog.className = 'app-overlay--active';
        dialog.setAttribute('aria-modal', 'true');
        expect(shortcut().defaultPrevented).toBe(false);
        expect(shortcut({ ctrlKey: false }).defaultPrevented).toBe(false);
    });

    it('une action se trouve par ses mots-clés et s’ouvre avec Entrée', async () => {
        await type('dépense');
        expect(active()).toBe('Nouvelle transaction');
        await key('Enter');
        expect(push).toHaveBeenCalledWith('/app/finances/transactions?create=1');
        expect(input().element.value).toBe('');
    });

    it('les flèches parcourent tous les groupes, en boucle', async () => {
        await type('compte');
        const all = titles();
        expect(active()).toBe(all[0]);
        await key('ArrowUp');
        expect(active()).toBe(all.at(-1));
        await key('ArrowDown');
        expect(active()).toBe(all[0]);
        expect(input().attributes('aria-activedescendant')).toBe(wrapper.get('[aria-selected=true]').attributes('id'));
    });

    it('un montant mène à la transaction ; « Voir toutes » à la liste filtrée', async () => {
        const tx = demoDb().transactions[0];
        Object.assign(tx, { label: 'Pain de seigle', amount: 7413.35, type: 'depense', currency: 'CHF' });
        await type('7413.35');
        expect(titles()).toEqual(['Pain de seigle']);
        expect(wrapper.get('.hsearch__amount').text()).toBe('−7’413.35 CHF');
        await wrapper.get('[role=option]').trigger('click');
        expect(push).toHaveBeenCalledWith(`/app/finances/transactions?transaction=${tx.publicId}`);
    });

    it('« Afficher plus » garde le panneau ouvert', async () => {
        const seed = demoDb().tags[0];
        demoDb().tags = Array.from({ length: 30 }, (_, i) => ({ ...seed, publicId: `T${i}`, name: `Zinc ${String(i).padStart(2, '0')}` }));
        await type('zinc');
        const more = () => wrapper.findAll('[role=option]').find((item) => item.text() === 'Afficher plus');
        await more()!.trigger('click');
        await vi.waitFor(() => expect(titles().filter((title) => title.startsWith('Zinc'))).toHaveLength(20));
        await more()!.trigger('click');
        await vi.waitFor(() => expect(titles().filter((title) => title.startsWith('Zinc'))).toHaveLength(30));
        expect(more()).toBeUndefined();
        expect(input().attributes('aria-expanded')).toBe('true');
    });

    it('panne de l’API : le message, et les actions restent', async () => {
        vi.spyOn(searchApi, 'search').mockRejectedValue(new Error('Hors ligne'));
        await type('budget');
        expect(wrapper.text()).toContain('Hors ligne');
        expect(titles()).toContain('Nouveau budget');
    });

    it('accessible (axe), avec des résultats', async () => {
        await type('compte');
        expect(await axeViolations(wrapper.element as Element)).toEqual([]);
    });
});
