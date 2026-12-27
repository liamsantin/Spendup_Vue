import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, settle, snap, snapScrolled, test } from '../support/bench';

/** Accueil guidé (src/features/onboarding), page Aide et glossaire (src/features/glossary), « ? » à côté d'un terme. */

const STEPS = ['region', 'account', 'categories', 'transactions', 'budget'] as const;

/** Va à une page sans recharger : la démo garde ses réglages en mémoire. */
async function goInApp(page: Page, path: string, heading: string): Promise<void> {
    await page.evaluate((target) => {
        window.history.pushState(null, '', target);
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    }, path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await settle(page);
}

/** Fiche du glossaire, par le début de son titre. */
function term(page: Page, name: RegExp): Locator {
    return page.getByRole('main').getByRole('button', { name }).first();
}

test.describe('Accueil guidé', () => {
    test('chaque étape ouverte @breakpoints', async ({ page }) => {
        for (const step of STEPS) {
            await openDemo(page, `/bienvenue?etape=${step}`, 'Bienvenue');
            await expect(page.getByRole('main').getByRole('button', { expanded: true })).toHaveCount(1);
            await snapScrolled(page, `accueil-guide--${step}`);
        }
    });

    test('fin du parcours', async ({ page }) => {
        await openDemo(page, '/bienvenue?etape=budget', 'Bienvenue');
        await page.getByRole('main').getByRole('button', { name: 'Continuer' }).click();
        await expect(page.getByRole('heading', { level: 2, name: 'C’est prêt' })).toBeVisible();
        await snapScrolled(page, 'accueil-guide--fin');
    });

    test('carte « Pour bien démarrer » du tableau de bord', async ({ page }) => {
        // Masquée d'avance dans la démo : remise depuis les préférences.
        await openDemo(page, '/parametres/preferences', 'Préférences');
        const main = page.getByRole('main');
        await main.getByRole('switch', { name: 'Pour bien démarrer' }).click();
        await main.getByRole('button', { name: 'Enregistrer' }).click();
        // Bouton bloqué puis sans anneau : réglages enregistrés, la page se quitte sans confirmation.
        await expect(main.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
        await expect(main.locator('.su-spin')).toHaveCount(0);
        await goInApp(page, '/demo', 'Tableau de bord');
        const card = main.locator('.getting-started');
        await card.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.mouse.move(0, 0);
        await snap(page, 'tableau-de-bord--pour-bien-demarrer');
    });
});

test.describe('Aide et glossaire', () => {
    test('page entière @breakpoints', async ({ page }) => {
        await openDemo(page, '/aide', 'Aide');
        await expect(page.getByRole('status').filter({ hasText: /^\s*\d+ termes\s*$/ })).toBeVisible();
        await snapScrolled(page, 'aide');
    });

    test('glossaire : fiche ouverte, recherche, aucun terme', async ({ page }) => {
        await openDemo(page, '/aide', 'Aide');
        const search = page.getByRole('searchbox', { name: 'Chercher un terme' });
        await search.fill('franchise');
        const entry = term(page, /^Franchise/);
        await entry.click();
        await expect(entry).toHaveAttribute('aria-expanded', 'true');
        await snapScrolled(page, 'aide--fiche');

        await search.fill('zzz');
        await expect(page.getByText('Aucun terme ne correspond.', { exact: true })).toBeVisible();
        await snap(page, 'aide--aucun-terme');
    });
});
