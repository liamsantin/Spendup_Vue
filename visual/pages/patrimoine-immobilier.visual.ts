import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap as benchSnap, snapScrolled as benchSnapScrolled, test, type SnapOptions } from '../support/bench';

/**
 * Patrimoine › Immobilier (`/demo/patrimoine/immobilier/:publicId?`) : liste (actifs, cédés), formulaire d’un bien,
 * fiche ASTFLAT (sept onglets, leurs modales d’ajout, menu d’une ligne et suppression).
 *
 * Horloge figée du banc : un menu Vuetify ne se referme pas seul après un clic sur une entrée (rattrapé ici).
 */

/** perfect-scrollbar garde son rail visible 1 s après un défilement : chaque capture attend des rails au repos. */
async function railsAtRest(page: Page): Promise<void> {
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(page.locator('.ps--scrolling-x, .ps--scrolling-y')).toHaveCount(0);
}

async function snap(page: Page, name: string, options?: SnapOptions): Promise<void> {
    await railsAtRest(page);
    await benchSnap(page, name, options);
}

async function snapScrolled(page: Page, name: string, options?: SnapOptions & { container?: Locator }): Promise<void> {
    await railsAtRest(page);
    await benchSnapScrolled(page, name, options);
}

const LIST = '/patrimoine/immobilier';
const TITLE = 'Immobilier';
const FLAT = /Appartement Lausanne/;

function modalBody(dialog: Locator): Locator {
    return dialog.locator('.app-modal-base__body').first();
}

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
}

async function openFlat(page: Page): Promise<void> {
    await openDemo(page, `${LIST}/ASTFLAT`, FLAT);
    await expect(page.getByRole('navigation', { name: 'Sections du bien' })).toBeVisible();
}

async function openTab(page: Page, tab: RegExp): Promise<void> {
    await page.getByRole('navigation', { name: 'Sections du bien' }).getByRole('button', { name: tab }).click();
}

async function openDialog(page: Page, button: string, title: string | RegExp): Promise<Locator> {
    await page.getByRole('main').getByRole('button', { name: button, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    return dialog;
}

test.describe('Patrimoine — immobilier', () => {
    test('liste et biens cédés', async ({ page }) => {
        await openDemo(page, LIST, TITLE);
        await expect(page.getByRole('button', { name: /^Appartement Lausanne/ })).toBeVisible();
        await snapScrolled(page, 'immobilier');

        await page.getByRole('navigation', { name: 'État des biens' }).getByRole('button', { name: 'Cédés', exact: true }).click();
        await expect(page.getByText('Aucun bien cédé.')).toBeVisible();
        await snap(page, 'immobilier--cedes');
    });

    test('modale de création', async ({ page }) => {
        await openDemo(page, LIST, TITLE);
        const dialog = await openDialog(page, 'Ajouter un bien', 'Nouvel actif');
        await snapScrolled(page, 'immobilier--modale-creation', { container: modalBody(dialog) });
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le nom est obligatoire.')).toBeVisible();
        await snapScrolled(page, 'immobilier--modale-creation--erreurs', { container: modalBody(dialog) });

        await dialog.getByRole('combobox', { name: 'Type de bien', exact: true }).click();
        const kinds = page.getByRole('listbox', { name: 'Type de bien', exact: true });
        await expect(kinds).toBeVisible();
        await snap(page, 'immobilier--modale-creation--liste-type-bien');
        await page.keyboard.press('Escape');
        await expect(kinds).toBeHidden();
        await closeDialog(dialog);
    });

    test('fiche : informations, lots, charges, travaux', async ({ page }) => {
        await openFlat(page);
        await snapScrolled(page, 'immobilier--fiche');
        await openTab(page, /^Lots/);
        await expect(page.getByRole('button', { name: 'Ajouter un lot' })).toBeVisible();
        await snap(page, 'immobilier--fiche--lots');
        await openTab(page, /^Charges/);
        await expect(page.getByRole('button', { name: 'Ajouter une charge' })).toBeVisible();
        await snap(page, 'immobilier--fiche--charges');
        await openTab(page, /^Travaux/);
        await expect(page.getByRole('button', { name: 'Ajouter des travaux' })).toBeVisible();
        await snap(page, 'immobilier--fiche--travaux');
    });

    test('fiche : documents, baux, transactions', async ({ page }) => {
        await openFlat(page);
        await openTab(page, /^Documents/);
        await expect(page.getByText('Aucun document lié à ce bien.')).toBeVisible();
        await snap(page, 'immobilier--fiche--documents');
        await openTab(page, /^Baux/);
        await expect(page.getByText('Aucun bail pour ce bien.')).toBeVisible();
        await snap(page, 'immobilier--fiche--baux');
        await openTab(page, /^Transactions/);
        await expect(page.getByText('Aucune transaction liée à cet actif.')).toBeVisible();
        await snap(page, 'immobilier--fiche--transactions');
    });

    test('fiche : modification, nouveau lot, nouvelle charge', async ({ page }) => {
        await openFlat(page);
        const edit = await openDialog(page, 'Modifier', 'Appartement Lausanne');
        await snapScrolled(page, 'immobilier--modale-modification', { container: modalBody(edit) });
        await closeDialog(edit);

        await openTab(page, /^Lots/);
        const unit = await openDialog(page, 'Ajouter un lot', 'Nouveau lot');
        await snapScrolled(page, 'immobilier--modale-lot', { container: modalBody(unit) });
        await closeDialog(unit);

        await openTab(page, /^Charges/);
        const charge = await openDialog(page, 'Ajouter une charge', 'Nouvelle charge');
        await snapScrolled(page, 'immobilier--modale-charge', { container: modalBody(charge) });
        await closeDialog(charge);
    });

    test('fiche : nouveaux travaux, document, bail', async ({ page }) => {
        await openFlat(page);
        await openTab(page, /^Travaux/);
        const works = await openDialog(page, 'Ajouter des travaux', 'Nouveaux travaux');
        await snapScrolled(page, 'immobilier--modale-travaux', { container: modalBody(works) });
        await closeDialog(works);

        await openTab(page, /^Documents/);
        const document = await openDialog(page, 'Ajouter un document', 'Nouveau document');
        await snapScrolled(page, 'immobilier--modale-document', { container: modalBody(document) });
        await closeDialog(document);

        await openTab(page, /^Baux/);
        const rental = await openDialog(page, 'Ajouter un bail', 'Nouveau bail');
        await snapScrolled(page, 'immobilier--modale-bail', { container: modalBody(rental) });
        await closeDialog(rental);
    });

    test('fiche : menu d’un lot et suppression', async ({ page }) => {
        await openFlat(page);
        await openTab(page, /^Lots/);
        await page
            .getByRole('main')
            .getByRole('row', { name: /^Appartement/ })
            .getByRole('button', { name: 'Plus d’actions' })
            .click();
        // menu de la ligne (celui qui propose « Modifier »), distinct de la confirmation ouverte par-dessus
        const menu = page
            .locator('.v-overlay--active .v-overlay__content')
            .filter({ has: page.getByRole('button', { name: 'Modifier', exact: true }) });
        const remove = menu.getByRole('button', { name: 'Supprimer', exact: true });
        await expect(remove).toBeVisible();
        await snap(page, 'immobilier--menu-lot');
        await remove.click();
        // le menu reste ouvert après le clic (horloge figée) : refermé à la main
        await menu.evaluate((el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
        await expect(menu).toBeHidden();
        const confirm = page.getByRole('dialog', { name: 'Supprimer ce lot ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'immobilier--suppression-lot');
        await closeDialog(confirm);
    });
});
