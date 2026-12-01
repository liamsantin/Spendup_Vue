import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { focusPageHeading, installRouteA11y, setPageTitle, syncTitleFromHeading } from '@/app/a11y/route-a11y';

const page = (title: string) => defineComponent({ render: () => h('h1', title) });
const Accounts = page('Comptes');
const Imports = page('Imports');

describe('route-a11y', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('compose le titre « page – Spend.Up »', () => {
        setPageTitle('  Comptes\n bancaires ');
        expect(document.title).toBe('Comptes bancaires – Spend.Up');
    });

    it('lit le titre et place le focus sur le h1 du contenu principal', () => {
        document.body.innerHTML = '<h1>Ailleurs</h1><main id="main-content"><h1>Transactions</h1></main>';
        syncTitleFromHeading();
        focusPageHeading();
        const heading = document.querySelector('#main-content h1');
        expect(document.title).toBe('Transactions – Spend.Up');
        expect(document.activeElement).toBe(heading);
        expect(heading?.getAttribute('tabindex')).toBe('-1');
    });

    it('déplace le focus en changeant de page, pas entre onglets d’une même page', async () => {
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/comptes', component: Accounts },
                { path: '/imports', component: Imports },
                { path: '/imports/modeles', component: Imports }
            ]
        });
        installRouteA11y(router);
        document.body.innerHTML = '<button id="trigger">x</button><main id="main-content"><h1>Page</h1></main>';
        const trigger = document.getElementById('trigger') as HTMLButtonElement;
        const heading = () => document.querySelector('#main-content h1');

        await router.push('/comptes');
        trigger.focus();
        await router.push('/imports');
        await Promise.resolve();
        expect(document.activeElement).toBe(heading());

        trigger.focus();
        await router.push('/imports/modeles');
        await Promise.resolve();
        expect(document.activeElement).toBe(trigger);
    });
});
