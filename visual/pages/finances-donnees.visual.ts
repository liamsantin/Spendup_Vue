import type { Locator, Page } from '@playwright/test';
import { expect, menuAtRest, openDemo, settle, snap, snapScrolled, test } from '../support/bench';

/** Import de données par type (src/features/data-imports) : onglet « Données », les quatre étapes, modèles. */

const WIZARD = '/finances/imports/donnees/nouveau';

/** Fichier que l'application ne reconnaît pas : tout se règle à l'étape Colonnes. */
const UNKNOWN_FILE = {
    name: 'mes-comptes.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Compte;Banque perso;Type de compte;Montant\nPoste privé;PostFinance;perso;1200.50\nCaisse;;boîte;50.20\n', 'utf8')
};

async function openWizard(page: Page): Promise<Locator> {
    await openDemo(page, WIZARD, 'Importer des données');
    return page.getByRole('main');
}

/** Revue du fichier d'exemple de la démo. */
async function openSampleReview(page: Page): Promise<Locator> {
    const main = await openWizard(page);
    await main.getByRole('button', { name: 'Utiliser le fichier d’exemple' }).click();
    await expect(main.getByText('mon-budget.xlsx').first()).toBeVisible();
    await main.getByRole('button', { name: 'Continuer' }).click();
    await expect(main.getByRole('group', { name: 'État' })).toBeVisible();
    await settle(page);
    return main;
}

/** Étape Colonnes d'un fichier inconnu, contenu « Comptes » choisi. */
async function openUnknownColumns(page: Page): Promise<Locator> {
    const main = await openWizard(page);
    await main.locator('input[type="file"]').setInputFiles(UNKNOWN_FILE);
    await expect(main.getByText('mes-comptes.csv').first()).toBeVisible();
    await main.getByRole('button', { name: 'Continuer' }).click();
    const content = main.getByRole('combobox', { name: 'Contenu' });
    await expect(content).toBeVisible();
    if (!(await main.getByText('Colonne du fichier', { exact: true }).isVisible())) {
        await content.click();
        await page.getByRole('option', { name: 'Comptes', exact: true }).click();
    }
    await expect(main.getByText('Colonne du fichier', { exact: true })).toBeVisible();
    await settle(page);
    return main;
}

/** Importe le fichier d'exemple et attend le résultat. */
async function importSample(page: Page): Promise<Locator> {
    const main = await openSampleReview(page);
    await main.getByRole('button', { name: /^Importer \d+ éléments$/ }).click();
    await expect(main.getByRole('heading', { name: 'Import enregistré' })).toBeVisible();
    await settle(page);
    return main;
}

test.describe('Import de données', () => {
    test('onglet Données et choix d’un fichier à remplir @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/imports/donnees', 'Imports');
        const main = page.getByRole('main');
        await expect(main.getByText('Aucun import de données pour l’instant.')).toBeVisible();
        await snapScrolled(page, 'donnees');

        await main.getByRole('button', { name: 'Choisir un type' }).click();
        await expect(page.getByRole('button', { name: 'Moyens de paiement', exact: true })).toBeVisible();
        await menuAtRest(page);
        await snap(page, 'donnees--fichier-csv');
    });

    test('étape Fichier : vide, fichier refusé, fichier lu @breakpoints', async ({ page }) => {
        const main = await openWizard(page);
        await snapScrolled(page, 'donnees-fichier');

        await main.locator('input[type="file"]').setInputFiles({
            name: 'comptes.xls',
            mimeType: 'application/vnd.ms-excel',
            buffer: Buffer.from('ancien classeur')
        });
        await expect(main.getByRole('alert')).toBeVisible();
        await snapScrolled(page, 'donnees-fichier--refuse');

        await main.getByRole('button', { name: 'Utiliser le fichier d’exemple' }).click();
        await expect(main.getByText('mon-budget.xlsx').first()).toBeVisible();
        await snapScrolled(page, 'donnees-fichier--lu');
    });

    test('étape Colonnes : contenu, options, modèle @breakpoints', async ({ page }) => {
        const main = await openUnknownColumns(page);
        await snapScrolled(page, 'donnees-colonnes');

        await main.getByRole('button', { name: 'Options de lecture' }).click();
        await expect(main.getByRole('combobox', { name: 'Encodage' })).toBeVisible();
        await snapScrolled(page, 'donnees-colonnes--options');

        await main.getByRole('button', { name: 'Enregistrer comme modèle' }).click();
        const dialog = page.getByRole('dialog', { name: 'Enregistrer comme modèle' });
        await expect(dialog).toBeVisible();
        await snap(page, 'donnees-colonnes--modele');
    });

    test('étape Revue : tout, à corriger, actions et correction @breakpoints', async ({ page }) => {
        const main = await openSampleReview(page);
        await snapScrolled(page, 'donnees-revue');

        await main
            .getByRole('group', { name: 'État' })
            .getByRole('button', { name: /^À corriger/ })
            .click();
        const line = main.locator('.data-import-line').first();
        await expect(line).toContainText('n’est pas un montant');
        await page.mouse.move(0, 0);
        await snap(page, 'donnees-revue--a-corriger');

        await line.getByRole('button', { name: /^Actions pour/ }).click();
        const edit = page.getByRole('button', { name: 'Corriger la ligne' });
        await expect(edit).toBeVisible();
        await menuAtRest(page);
        await snap(page, 'donnees-revue--actions');
        await edit.click();
        await expect(page.locator('.app-dialog')).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'donnees-revue--correction');
    });

    test('étape Résultat, historique, annulation @breakpoints', async ({ page }) => {
        const main = await importSample(page);
        await snapScrolled(page, 'donnees-resultat');

        await main.getByRole('link', { name: 'Voir les imports' }).click();
        const row = main.locator('.data-import-row').first();
        await expect(row).toBeVisible();
        await row.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.mouse.move(0, 0);
        await snap(page, 'donnees--historique');

        await row.getByRole('button', { name: 'Annuler' }).click();
        const confirm = page.getByRole('dialog', { name: 'Annuler cet import ?' });
        await expect(confirm).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'donnees--annuler');
        await confirm.getByRole('button', { name: 'Annuler cet import' }).click();
        await expect(confirm).toBeHidden();
        await expect(page.getByText('Import annulé. Tout est revenu à l’état d’avant.')).toBeInViewport();
        await page.mouse.move(0, 0);
        await snap(page, 'donnees--annule');
    });

    test('modèles de données : liste et renommage', async ({ page }) => {
        const main = await openUnknownColumns(page);
        await main.getByRole('button', { name: 'Enregistrer comme modèle' }).click();
        const save = page.getByRole('dialog', { name: 'Enregistrer comme modèle' });
        await save.getByRole('textbox', { name: 'Nom' }).fill('Mes comptes');
        await save.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(save).toBeHidden();

        await main.getByRole('link', { name: 'Imports', exact: true }).click();
        await expect(page.getByRole('heading', { level: 1, name: 'Imports' })).toBeVisible();
        await page.getByRole('navigation', { name: 'Vue' }).getByRole('link', { name: 'Modèles' }).click();
        const template = main.locator('.data-templates__row').filter({ hasText: 'Mes comptes' });
        await expect(template).toBeVisible();
        await template.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.mouse.move(0, 0);
        await snap(page, 'donnees-modeles');

        await template.getByRole('button', { name: 'Renommer Mes comptes' }).click();
        await expect(page.locator('.app-dialog')).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'donnees-modeles--renommer');
    });
});
