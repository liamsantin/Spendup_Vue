import { expect, openDemo, snap, snapScrolled, test } from '../support/bench';

/**
 * Patrimoine › Vue d’ensemble (`/demo/patrimoine`) : patrimoine net, chiffres clés, patrimoine du foyer, répartition,
 * dettes partagées, évolution et ses données en tableau, dernier snapshot.
 */

const PATH = '/patrimoine';
const TITLE = 'Patrimoine';

test.describe('Patrimoine — vue d’ensemble', () => {
    test('vue d’ensemble @breakpoints', async ({ page }) => {
        await openDemo(page, PATH, TITLE);
        await expect(page.getByRole('group', { name: 'Chiffres clés du patrimoine' })).toBeVisible();
        await snapScrolled(page, 'patrimoine');
    });

    test('données du graphique dépliées', async ({ page }) => {
        await openDemo(page, PATH, TITLE);
        await page.getByText('Voir les données du graphique', { exact: true }).click();
        const table = page.getByRole('table', { name: 'Courbe d’évolution du patrimoine net' });
        await expect(table).toBeVisible();
        await table.scrollIntoViewIfNeeded();
        await snap(page, 'patrimoine--donnees-graphique');
    });
});
