import type { Page } from '@playwright/test';
import { expect, openDemoPage, test } from './fixtures';

/** Champ du header : en 320 px il est réduit à son icône, le toucher l'ouvre sur toute la barre. */
const headerSearch = (page: Page) => page.getByRole('combobox', { name: 'Rechercher ou lancer une action' });

test('la recherche du header mène à la page trouvée', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/', 'Tableau de bord');
    await headerSearch(page).click();
    await headerSearch(page).fill('amis');

    const result = page.getByRole('option', { name: /^Amis/ });
    await expect(result).toBeVisible();
    await checkA11y('header');
    await result.click();

    await expect(page).toHaveURL(/\/friends(\?|$)/);
});

test('Ctrl+K retrouve une transaction et ouvre sa fenêtre, au clavier', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/', 'Tableau de bord');
    await page.keyboard.press('Control+k');
    await expect(headerSearch(page)).toBeFocused();
    await page.keyboard.type('migros');

    const transactions = page.getByRole('group', { name: 'Transactions' });
    const first = transactions.getByRole('option').first();
    await expect(first).toBeVisible();
    await checkA11y('header');
    while ((await first.getAttribute('aria-selected')) !== 'true') await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await expect(page.getByRole('dialog', { name: 'Modifier la transaction' })).toBeVisible();
    await expect(page).toHaveURL(/\/transactions$/);
});

test('les boutons du header tiennent dans la largeur de l’écran', async ({ page }) => {
    await openDemoPage(page, '/', 'Tableau de bord');
    const viewport = page.viewportSize();
    const header = page.locator('header.bar');
    const controls = header.locator('button:visible, a:visible, input:visible');
    expect(await controls.count()).toBeGreaterThan(0);

    for (const box of await controls.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))) {
        expect(box.width).toBeGreaterThanOrEqual(24);
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(viewport?.width ?? 0);
    }
});
