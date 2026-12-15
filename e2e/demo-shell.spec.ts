import { expect, openDemoPage, test } from './fixtures';

test.describe('Démo — accueil et Mon mois', () => {
    test('le tableau de bord s’ouvre en session démo, sans envoi', async ({ page, checkA11y }) => {
        await openDemoPage(page, '/', 'Tableau de bord');
        await expect(page.getByText('Démo — rien n’est enregistré sur nos serveurs.')).toBeVisible();
        await expect(page.getByRole('heading', { level: 2, name: 'Dernières transactions' })).toBeVisible();
        await checkA11y();
    });

    test('Mon mois se parcourt d’un mois à l’autre', async ({ page, checkA11y }) => {
        await openDemoPage(page, '/', 'Tableau de bord');
        await page.getByRole('link', { name: 'Voir le détail du mois →' }).click();
        await expect(page.getByRole('heading', { level: 1, name: 'Mon mois' })).toBeVisible();

        const monthHeading = page.getByRole('navigation', { name: 'Mon mois' }).getByRole('heading', { level: 2 });
        const current = (await monthHeading.textContent())?.trim();
        await page.getByRole('button', { name: 'Mois précédent' }).click();
        await expect(monthHeading).not.toHaveText(current ?? '');
        await page.getByRole('button', { name: 'Mois suivant' }).click();
        await expect(monthHeading).toHaveText(current ?? '');

        await expect(page.getByRole('region', { name: 'Reste à dépenser' })).toBeVisible();
        await checkA11y();
    });
});
