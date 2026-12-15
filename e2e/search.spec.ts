import { expect, openDemoPage, test } from './fixtures';

test('la recherche du header mène à la page trouvée', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/', 'Tableau de bord');
    // En 320 px le champ est réduit à son icône : le toucher l'ouvre sur toute la barre.
    const search = page.getByRole('searchbox', { name: 'Rechercher une page…' });
    await search.click();
    await search.fill('amis');

    const result = page.getByRole('button', { name: /^Amis/ });
    await expect(result).toBeVisible();
    await checkA11y('header');
    await result.click();

    await expect(page).toHaveURL(/\/friends(\?|$)/);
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
