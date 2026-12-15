import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap, snapScrolled, test } from '../support/bench';

/** Zone « planning » : prévisions de l'année (périmètre, navigation par année, détail d'un mois). */

/**
 * Ouvre une page de la démo et masque les rails perfect-scrollbar : leur affichage dépend d'un minuteur d'une seconde
 * (classe `ps--scrolling-y`) et leur taille d'une géométrie recalculée au seul défilement, donc d'un passage à l'autre.
 */
async function openPage(page: Page, path: string, heading: string): Promise<void> {
    await openDemo(page, path, heading);
    await page.addStyleTag({ content: '.ps__rail-x, .ps__rail-y { visibility: hidden !important; }' });
}

/** Amène l'élément au milieu de la zone qui défile : même position à chaque passage, quel que soit l'état précédent. */
async function center(locator: Locator): Promise<void> {
    await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
}

test.describe('Planning — prévisions', () => {
    test('année en cours @breakpoints', async ({ page }) => {
        await openPage(page, '/planning/previsions', 'Prévisions');
        await expect(page.getByRole('main').getByRole('button', { name: 'Décembre' })).toBeVisible();
        await snapScrolled(page, 'previsions');
    });

    test('détail d’un mois et périmètre', async ({ page }) => {
        await openPage(page, '/planning/previsions', 'Prévisions');
        const main = page.getByRole('main');
        const month = main.getByRole('button', { name: 'Décembre' });
        await month.click();
        await expect(month).toHaveAttribute('aria-expanded', 'true');
        await expect(main.locator('.forecast__detail')).toBeVisible();
        await center(month);
        await snap(page, 'previsions--mois-ouvert');

        const scope = main.getByRole('group', { name: 'Périmètre' });
        await center(scope);
        await scope.getByRole('button', { name: 'Foyer' }).click();
        await expect(scope.getByRole('button', { name: 'Foyer' })).toHaveAttribute('aria-pressed', 'true');
        await expect(main.locator('.su-loading')).toHaveCount(0);
        await snapScrolled(page, 'previsions--foyer');
    });

    test('années précédente et suivante', async ({ page }) => {
        await openPage(page, '/planning/previsions', 'Prévisions');
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Année précédente' }).click();
        await expect(main.getByRole('heading', { name: '2025' })).toBeVisible();
        await expect(main.getByRole('button', { name: 'Année en cours' })).toBeVisible();
        await snapScrolled(page, 'previsions--annee-precedente');

        await main.getByRole('button', { name: 'Année en cours' }).click();
        await expect(main.getByRole('heading', { name: '2026' })).toBeVisible();
        await main.getByRole('button', { name: 'Année suivante' }).click();
        await expect(main.getByRole('heading', { name: '2027' })).toBeVisible();
        await snapScrolled(page, 'previsions--annee-suivante');
    });
});
