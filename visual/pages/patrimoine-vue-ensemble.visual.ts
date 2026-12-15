import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap as benchSnap, snapScrolled as benchSnapScrolled, test, type SnapOptions } from '../support/bench';

/**
 * Patrimoine › Vue d’ensemble (`/demo/patrimoine`) : patrimoine net, chiffres clés, patrimoine du foyer, répartition,
 * dettes partagées, évolution et ses données en tableau, dernier snapshot.
 */

/** perfect-scrollbar garde son rail visible 1 s après un défilement : chaque capture attend des rails au repos. */
async function railsAtRest(page: Page): Promise<void> {
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(page.locator('.ps--scrolling-x, .ps--scrolling-y')).toHaveCount(0);
}

async function snap(page: Page, name: string, options?: SnapOptions): Promise<void> {
    await railsAtRest(page);
    await benchSnap(page, name, options);
}

async function snapScrolled(page: Page, name: string, options?: SnapOptions & { container?: Locator }): Promise<void> {
    await railsAtRest(page);
    await benchSnapScrolled(page, name, options);
}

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
