import { expect, openDemoPage, test } from './fixtures';

test('la recherche du header mène à la page trouvée', async ({ page, checkA11y }, testInfo) => {
    // Le champ de recherche est masqué sous 600 px (aucune recherche en mobile) : chantier 2.3.
    test.skip(testInfo.project.name === 'mobile-320', 'recherche absente en mobile');
    await openDemoPage(page, '/', 'Tableau de bord');
    const search = page.getByRole('searchbox', { name: 'Rechercher une page…' });
    await search.fill('amis');

    const result = page.getByRole('button', { name: /^Amis/ });
    await expect(result).toBeVisible();
    await checkA11y('header');
    await result.click();

    await expect(page).toHaveURL(/\/friends(\?|$)/);
});
