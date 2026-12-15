import { expect, navigateInApp, openDemoPage, test } from './fixtures';

test('changer de langue traduit l’interface et la garde d’une page à l’autre', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/parametres/preferences', 'Préférences');
    await checkA11y();

    const main = page.getByRole('main');
    await main.getByRole('combobox', { name: 'Langue' }).click();
    await page.getByRole('option', { name: /^Deutsch/ }).click();
    await main.getByRole('button', { name: 'Enregistrer' }).click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'de-CH');
    await expect(main.getByRole('combobox', { name: 'Sprache' })).toBeVisible();

    // La langue suit la navigation interne (pas de rechargement : la démo repartirait de zéro).
    await navigateInApp(page, '/', 'Dashboard');
    await expect(page.getByText('Ihre Konten, Ihre Ausgaben des Monats und was ansteht.')).toBeVisible();
    await checkA11y();
});
