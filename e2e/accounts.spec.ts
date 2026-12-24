import { expect, openDemoPage, test } from './fixtures';

test('l’onglet Partage d’un compte se voit en entier', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/finances/comptes/ACCCOUR?tab=shares', 'Compte courant');
    const empty = page.getByText('Aucun partage pour l’instant.');
    await empty.scrollIntoViewIfNeeded();
    // `toBeVisible` laisse passer un contenu coupé par une zone sans hauteur, `ratio: 1` non.
    await expect(empty).toBeInViewport({ ratio: 1 });
    await checkA11y();
});
