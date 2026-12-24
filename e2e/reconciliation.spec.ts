import { expect, openDemoPage, test } from './fixtures';

test('un relevé camt s’importe sans modèle, puis sa période se pointe et se verrouille', async ({ page, checkA11y }) => {
    // Import et pointage à la suite, 5 audits axe : même délai triplé que l'import CSV.
    test.slow();
    await openDemoPage(page, '/finances/imports', 'Imports');
    await page.getByRole('main').getByRole('button', { name: 'Importer un relevé' }).click();

    const upload = page.getByRole('dialog', { name: 'Importer un relevé' });
    await upload.getByRole('button', { name: 'ou le relevé camt d’exemple →' }).click();
    await expect(upload.getByText('releve-exemple.xml')).toBeVisible();
    // Le relevé dit de quel compte il vient, et se lit sans modèle.
    await expect(upload.getByRole('combobox', { name: 'Compte cible' })).toHaveValue('Compte du relevé, reconnu par son IBAN');
    await expect(upload.getByRole('combobox', { name: 'Modèle' })).toHaveCount(0);
    await checkA11y('[role="dialog"]');
    await upload.getByRole('button', { name: 'Analyser le fichier' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'releve-exemple.xml' })).toBeVisible();
    await expect(page.getByText(/^Clôture au /)).toBeVisible();
    await checkA11y();
    await page.getByRole('button', { name: 'Valider l’import' }).click();
    const confirm = page.getByRole('dialog', { name: 'Valider l’import' });
    await expect(confirm.getByText('Le solde correspond à votre relevé')).toBeVisible();
    await confirm.getByRole('button', { name: /réer \d+ transactions$/ }).click();
    await expect(page.getByText(/^Solde de clôture gardé dans les relevés de solde du compte/)).toBeVisible();

    // Les opérations du relevé sont pointées d'office : il reste à vérifier et à verrouiller la période.
    await page.getByRole('link', { name: 'Voir les relevés de solde' }).click();
    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Pointer les opérations →' }).first().click();
    const reconciliation = page.getByRole('dialog', { name: 'Pointage' });
    const lock = reconciliation.getByRole('button', { name: 'Verrouiller la période' });
    await expect(lock).toBeEnabled();
    await checkA11y('[role="dialog"]');

    // Une opération décochée : il reste un écart, la période ne se verrouille plus.
    await reconciliation.getByRole('list', { name: 'Opérations de la période' }).getByRole('checkbox').first().uncheck();
    await expect(lock).toBeDisabled();
    await reconciliation.getByRole('checkbox', { name: 'Tout pointer' }).check();
    await lock.click();
    await expect(reconciliation.getByText(/^Période vérifiée et verrouillée/)).toBeVisible();
    await checkA11y('[role="dialog"]');

    await page.keyboard.press('Escape');
    await expect(reconciliation).toBeHidden();
    await expect(main.getByRole('button', { name: 'Voir le pointage →' }).first()).toBeVisible();
    await checkA11y();
});
