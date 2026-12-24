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

test('un transfert vers un compte en euros propose le montant reçu au cours du jour', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/finances/transactions', 'Transactions');
    await page.getByRole('main').getByRole('button', { name: 'Ajouter' }).click();

    const dialog = page.getByRole('dialog', { name: 'Nouvelle transaction' });
    await dialog.getByRole('combobox', { name: 'Type' }).click();
    await page.getByRole('option', { name: 'Transfert' }).click();
    await dialog.getByRole('combobox', { name: 'Compte cible' }).click();
    await page.getByRole('option', { name: 'Compte en euros' }).click();
    await dialog.getByRole('textbox', { name: 'Libellé' }).fill('Change E2E');
    await dialog.getByRole('textbox', { name: 'Montant débité' }).fill('93');
    // Cours figé de la démo : 1 EUR = 0.93 CHF.
    await dialog.getByRole('button', { name: 'Reprendre' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Montant reçu' })).toHaveValue('100.00');
    await checkA11y('[role="dialog"]');
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText('Change E2E')).toBeVisible();
    await expect(page.getByText(/100\.00 EUR/).first()).toBeVisible();
    await checkA11y();
});
