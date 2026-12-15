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
    // Pas d'audit axe du calendrier ouvert : ses boutons mois/année (Vuetify) échouent à WCAG 2.5.3, suivi dans la roadmap.
    await startDate.click();
    await expect(startDate).toHaveAttribute('aria-expanded', 'false');

    await dialog.getByRole('textbox', { name: 'Nom *' }).fill('Loisirs E2E');
    await dialog.getByRole('spinbutton', { name: 'Montant limite *' }).fill('300');
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();

    await expect(dialog).toBeHidden();
    const card = main.locator('.budget-row').filter({ has: page.getByRole('button', { name: 'Loisirs E2E', exact: true }) });
    await expect(card).toHaveCount(1);
    await expect(card.locator('.budget-row__limit')).toHaveText('/ 300.00 CHF');
});
