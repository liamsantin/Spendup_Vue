import { expect, openDemoPage, test } from './fixtures';

test('ajouter une dépense la fait apparaître dans les transactions', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/finances/transactions', 'Transactions');
    // En mobile, la barre du bas a aussi un bouton « Ajouter » : on vise celui de la page.
    await page.getByRole('main').getByRole('button', { name: 'Ajouter' }).click();

    const dialog = page.getByRole('dialog', { name: 'Nouvelle transaction' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('combobox', { name: 'Type' })).toHaveValue('Dépense');
    await checkA11y('[role="dialog"]');

    await dialog.getByRole('textbox', { name: 'Libellé' }).fill('Boulangerie E2E');
    await dialog.getByRole('textbox', { name: 'Montant' }).fill('7.20');
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText('Boulangerie E2E')).toBeVisible();
    await expect(page.getByText('−7.20 CHF').first()).toBeVisible();
    await checkA11y();
});
