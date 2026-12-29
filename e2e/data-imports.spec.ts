import { expect, openDemoPage, test } from './fixtures';

test('un classeur se relit, s’importe en une fois puis s’annule', async ({ page, checkA11y }) => {
    // Quatre étapes et autant d'audits axe : délai triplé, comme l'import d'un relevé.
    test.slow();
    await openDemoPage(page, '/finances/imports/donnees/nouveau', 'Importer des données');
    await checkA11y();
    await page.getByRole('button', { name: 'Utiliser le fichier d’exemple' }).click();
    await expect(page.getByText('mon-budget.xlsx').first()).toBeVisible();
    await page.getByRole('button', { name: 'Continuer' }).click();

    // La ligne illisible est signalée, les autres sont prêtes.
    await expect(page.getByText('« environ 40 » n’est pas un montant.')).toBeVisible();
    await checkA11y();
    await page.getByRole('button', { name: /^Importer \d+ éléments$/ }).click();

    // Chaque étape commence en haut de la page, même après une longue revue.
    await expect(page.getByRole('heading', { name: 'Import enregistré' })).toBeInViewport();
    await expect(page.getByText(/^\s*\d+ transactions? ajoutées?/).first()).toBeVisible();
    await checkA11y();

    await page.getByRole('link', { name: 'Voir les imports' }).click();
    const row = page.locator('.data-import-row').filter({ hasText: 'mon-budget.xlsx' });
    await expect(row).toBeVisible();
    await checkA11y();
    await row.getByRole('button', { name: 'Annuler' }).click();
    const confirm = page.getByRole('dialog', { name: 'Annuler cet import ?' });
    await confirm.getByRole('button', { name: 'Annuler cet import' }).click();
    await expect(confirm).toBeHidden();
    // Le bilan s'affiche en haut de l'onglet, au-dessus de la ligne annulée.
    await expect(page.getByText('Import annulé. Tout est revenu à l’état d’avant.')).toBeInViewport();
});

test('un fichier inconnu se règle à la main', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/finances/imports/donnees/nouveau', 'Importer des données');
    await page.locator('input[type="file"]').setInputFiles({
        name: 'mes-tags.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('Étiquette perso;Sorte\nCamping E2E;x\nJardin E2E;y\n', 'utf8')
    });
    await expect(page.getByText('mes-tags.csv').first()).toBeVisible();
    await page.getByRole('button', { name: 'Continuer' }).click();

    await page.getByRole('combobox', { name: 'Contenu' }).click();
    await page.getByRole('option', { name: 'Tags' }).click();
    await page.getByRole('combobox', { name: 'Destination de la colonne Étiquette perso' }).click();
    await page.getByRole('option', { name: 'Nom' }).click();
    await checkA11y();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByRole('button', { name: 'Importer 2 éléments' }).click();
    await expect(page.getByRole('heading', { name: 'Import enregistré' })).toBeVisible();
});
