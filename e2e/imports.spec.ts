import { expect, navigateInApp, openDemoPage, test } from './fixtures';

test('le relevé d’exemple s’analyse, signale le doublon et crée les transactions', async ({ page, checkA11y }) => {
    // Parcours le plus long (analyse, 4 audits axe) : délai triplé, il dépassait 30 s sur une machine chargée.
    test.slow();
    await openDemoPage(page, '/finances/imports', 'Imports');
    await page.getByRole('main').getByRole('button', { name: 'Importer un relevé' }).click();

    const dialog = page.getByRole('dialog', { name: 'Importer un relevé' });
    await dialog.getByRole('button', { name: 'Utiliser le relevé d’exemple →' }).click();
    await expect(dialog.getByText('releve-exemple.csv')).toBeVisible();
    await checkA11y('[role="dialog"]');
    await dialog.getByRole('button', { name: 'Analyser le fichier' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'releve-exemple.csv' })).toBeVisible();
    const lines = page.getByRole('navigation', { name: 'Lignes' });
    await expect(lines.getByRole('button', { name: 'Tout 11' })).toBeVisible();
    await expect(lines.getByRole('button', { name: 'À valider 1' })).toBeVisible();

    // Tableau en desktop, cartes en mobile : les deux sont dans la page, un seul est affiché.
    const duplicate = page.getByRole('main').locator('tr, article').filter({ hasText: 'Identique à la ligne 10', visible: true });
    await expect(duplicate).toContainText('À valider');
    await checkA11y();

    await duplicate.getByRole('button', { name: 'Ignorer' }).click();
    await expect(duplicate).toContainText('Ignorée');

    await page.getByRole('button', { name: 'Valider l’import' }).click();
    const confirm = page.getByRole('dialog', { name: 'Valider l’import' });
    await expect(confirm.getByText('10 transactions à créer')).toBeVisible();
    await checkA11y('[role="dialog"]');
    await confirm.getByRole('button', { name: 'Créer 10 transactions' }).click();
    await expect(confirm).toBeHidden();

    await navigateInApp(page, '/finances/transactions', 'Transactions');
    await expect(page.getByText('Librairie Payot')).toBeVisible();
    await expect(page.getByText('Café de la Gare')).toHaveCount(1);

    // L'historique reste cohérent après la navigation interne : retour à l'import validé.
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'releve-exemple.csv' })).toBeVisible();
});
