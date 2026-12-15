import { expect, openDemoPage, test } from './fixtures';

test('créer un budget l’ajoute à la liste', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/planning/budgets', 'Budgets');
    const main = page.getByRole('main');
    await expect(main.getByRole('button', { name: 'Courses' })).toBeVisible();
    await checkA11y();

    await main.getByRole('button', { name: 'Ajouter' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouveau budget' });
    await expect(dialog).toBeVisible();
    await checkA11y('[role="dialog"]');

    await dialog.getByRole('textbox', { name: 'Nom *' }).fill('Loisirs E2E');
    await dialog.getByRole('spinbutton', { name: 'Montant limite *' }).fill('300');
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();

    await expect(dialog).toBeHidden();
    await expect(main.getByRole('button', { name: 'Loisirs E2E' })).toBeVisible();
    await expect(main.getByText('300.00 CHF', { exact: false }).first()).toBeVisible();
});
