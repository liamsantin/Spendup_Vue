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

    // Le champ de date est une combobox qui annonce l'ouverture du calendrier et le désigne.
    const startDate = dialog.getByRole('combobox', { name: 'Début' });
    await expect(startDate).toHaveAttribute('aria-expanded', 'false');
    await startDate.click();
    await expect(startDate).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('dialog', { name: 'Début' })).toBeVisible();
    await expect(startDate).toHaveAttribute('aria-controls', /.+/);
    // Les boutons mois et année reprennent le texte affiché dans leur nom (WCAG 2.5.3).
    const calendar = page.getByRole('dialog', { name: 'Début' });
    await expect(calendar.getByRole('button', { name: /^Sélectionner un mois, \S+/ })).toBeVisible();
    await checkA11y('.v-date-picker');
    await calendar.getByRole('button', { name: 'Mois suivant' }).click();
    await calendar.getByRole('button', { name: /^Sélectionner une année, \d{4}$/ }).click();
    await expect(calendar.getByRole('button', { name: 'Mois suivant' })).toBeDisabled();
    await calendar.getByRole('button', { name: /^Sélectionner une année, \d{4}$/ }).click();
    // Échap ferme le calendrier seul (en 320 px il recouvre le champ après la vue des années).
    await page.keyboard.press('Escape');
    await expect(startDate).toHaveAttribute('aria-expanded', 'false');
    await expect(calendar).toBeHidden();
    await expect(dialog).toBeVisible();

    await dialog.getByRole('textbox', { name: 'Nom *' }).fill('Loisirs E2E');
    await dialog.getByRole('spinbutton', { name: 'Montant limite *' }).fill('300');
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();

    await expect(dialog).toBeHidden();
    const card = main.locator('.budget-row').filter({ has: page.getByRole('button', { name: 'Loisirs E2E', exact: true }) });
    await expect(card).toHaveCount(1);
    await expect(card.locator('.budget-row__limit')).toHaveText('/ 300.00 CHF');
});
