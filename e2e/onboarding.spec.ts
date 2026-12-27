import { expect, openDemoPage, test } from './fixtures';

test('l’aide explique un terme et mène à l’accueil guidé', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/aide', 'Aide');
    await page.getByRole('searchbox', { name: 'Chercher un terme' }).fill('franchise');
    await expect(page.getByText(/^[1-9]\d* termes?$/)).toBeVisible();

    const entry = page.getByRole('button', { name: /^Franchise/ }).first();
    await entry.click();
    await expect(entry).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('link', { name: /OFSP|ch\.ch/ }).first()).toHaveAttribute('href', /^https:\/\//);
    await checkA11y();

    await page.getByRole('link', { name: 'Ouvrir l’accueil guidé' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Bienvenue' })).toBeVisible();
});

test('l’accueil guidé suit les données et ouvre la fenêtre de chaque étape', async ({ page, checkA11y }) => {
    await openDemoPage(page, '/bienvenue?etape=budget', 'Bienvenue');
    const step = page.getByRole('button', { name: /Premier budget/ });
    await expect(step).toHaveAttribute('aria-expanded', 'true');
    await expect(step).toContainText('Fait');
    await checkA11y();

    await page.getByRole('button', { name: 'Créer un budget' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouveau budget' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Fermer' }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole('link', { name: 'Importer mes données' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Importer des données' })).toBeVisible();
});
