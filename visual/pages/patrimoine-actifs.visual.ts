import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap as benchSnap, snapScrolled as benchSnapScrolled, test, type SnapOptions } from '../support/bench';

/**
 * Patrimoine › Actifs (`/demo/patrimoine/actifs/:publicId?`) : liste (filtres, types, cédés), formulaire, menu d’une
 * carte, fiches véhicule ASTCAR1 (six onglets et leurs modales) et épargne ASTP3A1, fiche introuvable.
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

const LIST = '/patrimoine/actifs';
const TITLE = 'Actifs';
const CAR = /Volkswagen Golf/;

function modalBody(dialog: Locator): Locator {
    return dialog.locator('.app-modal-base__body').first();
}

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
}

async function openList(page: Page, query = ''): Promise<void> {
    await openDemo(page, `${LIST}${query}`, TITLE);
}

async function openCar(page: Page): Promise<void> {
    await openDemo(page, `${LIST}/ASTCAR1`, CAR);
    await expect(page.getByRole('navigation', { name: 'Sections de l’actif' })).toBeVisible();
}

async function openTab(page: Page, tab: string): Promise<void> {
    const nav = page.getByRole('navigation', { name: 'Sections de l’actif' });
    await nav.getByRole('button', { name: tab, exact: true }).click();
}

async function openDialog(page: Page, trigger: Locator, title: string | RegExp): Promise<Locator> {
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    return dialog;
}

/** Menu d’actions ouvert (celui qui propose « Modifier »), distinct d’une modale ouverte par-dessus. */
function openMenu(page: Page): Locator {
    return page
        .locator('.v-overlay--active .v-overlay__content')
        .filter({ has: page.getByRole('button', { name: 'Modifier', exact: true }) });
}

/** Referme un menu Vuetify resté ouvert après le clic sur une entrée (horloge figée). */
async function closeMenu(menu: Locator): Promise<void> {
    await menu.evaluate((el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await expect(menu).toBeHidden();
}

/** Ouvre une liste déroulante, la capture, puis la referme par Échap. */
async function snapList(page: Page, trigger: Locator, label: string, name: string): Promise<void> {
    await trigger.click();
    const list = page.getByRole('listbox', { name: label, exact: true });
    await expect(list).toBeVisible();
    await snap(page, name);
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
}

test.describe('Patrimoine — actifs', () => {
    test('liste @breakpoints', async ({ page }) => {
        await openList(page);
        await expect(page.getByRole('heading', { name: 'Volkswagen Golf' })).toBeVisible();
        await snapScrolled(page, 'actifs');
    });

    test('filtre d’état, cédés et type vide', async ({ page }) => {
        await openList(page);
        await page.getByRole('main').getByRole('button', { name: 'Filtrer', exact: true }).click();
        const state = page.getByRole('combobox', { name: 'État', exact: true });
        await expect(state).toBeVisible();
        await snap(page, 'actifs--filtre');
        await snapList(page, state, 'État', 'actifs--filtre--liste-etat');
        await page.keyboard.press('Escape');
        await expect(state).toBeHidden();

        await openList(page, '?state=sold');
        await expect(page.getByText('Aucun actif cédé.')).toBeVisible();
        await snap(page, 'actifs--cedes');

        await openList(page, '?type=crypto');
        await expect(page.getByText('Aucun actif de ce type.')).toBeVisible();
        await snap(page, 'actifs--type-vide');
    });

    test('modale de création', async ({ page }) => {
        await openList(page);
        const dialog = await openDialog(page, page.getByRole('main').getByRole('button', { name: 'Ajouter', exact: true }), 'Nouvel actif');
        await snapScrolled(page, 'actifs--modale-creation', { container: modalBody(dialog) });
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Choisissez un type d’actif.')).toBeVisible();
        await snapScrolled(page, 'actifs--modale-creation--erreurs', { container: modalBody(dialog) });
        await snapList(page, dialog.getByRole('combobox', { name: 'Type', exact: true }), 'Type', 'actifs--modale-creation--liste-type');

        // champs propres au type choisi
        await dialog.getByRole('combobox', { name: 'Type', exact: true }).click();
        const types = page.getByRole('listbox', { name: 'Type', exact: true });
        await types.getByRole('option', { name: 'Véhicule', exact: true }).click();
        await expect(types).toBeHidden();
        await expect(dialog.getByRole('textbox', { name: 'Marque *' })).toBeVisible();
        await snapScrolled(page, 'actifs--modale-creation--vehicule', { container: modalBody(dialog) });
        await closeDialog(dialog);
    });

    test('carte : menu et suppression', async ({ page }) => {
        await openList(page);
        const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Volkswagen Golf' }) });
        await card.getByRole('button', { name: 'Plus d’actions' }).click();
        const menu = openMenu(page);
        const remove = menu.getByRole('button', { name: 'Supprimer', exact: true });
        await expect(remove).toBeVisible();
        await snap(page, 'actifs--carte-menu');
        await remove.click();
        await closeMenu(menu);
        const confirm = page.getByRole('dialog', { name: 'Supprimer l’actif ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'actifs--suppression');
        await closeDialog(confirm);
    });

    test('fiche véhicule : informations, valorisations, relevés', async ({ page }) => {
        await openCar(page);
        await snapScrolled(page, 'actifs--fiche-vehicule');
        await openTab(page, 'Valorisations');
        await expect(page.getByRole('columnheader', { name: 'Valeur' })).toBeVisible();
        await snap(page, 'actifs--fiche-vehicule--valorisations');
        await openTab(page, 'Relevés');
        await expect(page.getByRole('columnheader', { name: 'Kilométrage' })).toBeVisible();
        await snap(page, 'actifs--fiche-vehicule--releves');
    });

    test('fiche véhicule : entretiens, transactions, justificatifs', async ({ page }) => {
        await openCar(page);
        await openTab(page, 'Entretiens');
        await expect(page.getByRole('columnheader', { name: 'Garage' })).toBeVisible();
        await snap(page, 'actifs--fiche-vehicule--entretiens');
        await openTab(page, 'Transactions');
        await expect(page.getByText('Aucune transaction liée à cet actif.')).toBeVisible();
        await snap(page, 'actifs--fiche-vehicule--transactions');
        await openTab(page, 'Justificatifs');
        await expect(page.getByRole('heading', { name: 'Sur l’actif' })).toBeVisible();
        await snap(page, 'actifs--fiche-vehicule--justificatifs');
    });

    test('fiche véhicule : modification et ajouts', async ({ page }) => {
        await openCar(page);
        const main = page.getByRole('main');
        const edit = await openDialog(page, main.getByRole('button', { name: 'Modifier', exact: true }), 'Volkswagen Golf');
        await snapScrolled(page, 'actifs--modale-modification', { container: modalBody(edit) });
        await closeDialog(edit);

        await openTab(page, 'Valorisations');
        const valuation = await openDialog(page, main.getByRole('button', { name: 'Ajouter', exact: true }), 'Nouvelle valorisation');
        await snap(page, 'actifs--modale-valorisation');
        await closeDialog(valuation);

        await openTab(page, 'Relevés');
        const mileage = await openDialog(page, main.getByRole('button', { name: 'Ajouter', exact: true }), 'Nouveau relevé');
        await snap(page, 'actifs--modale-releve');
        await closeDialog(mileage);

        await openTab(page, 'Entretiens');
        const maintenance = await openDialog(page, main.getByRole('button', { name: 'Ajouter', exact: true }), 'Nouvel entretien');
        await snapScrolled(page, 'actifs--modale-entretien', { container: modalBody(maintenance) });
        await closeDialog(maintenance);
    });

    test('fiche véhicule : lier des transactions', async ({ page }) => {
        await openCar(page);
        await openTab(page, 'Transactions');
        const link = await openDialog(
            page,
            page.getByRole('main').getByRole('button', { name: 'Lier', exact: true }),
            /^Lier des transactions/
        );
        await snap(page, 'actifs--modale-lier-transactions');
        await closeDialog(link);
    });

    test('fiches épargne et introuvable', async ({ page }) => {
        await openDemo(page, `${LIST}/ASTP3A1`, /Pilier 3a Raiffeisen/);
        await snapScrolled(page, 'actifs--fiche-epargne');

        await openDemo(page, `${LIST}/ASTFLAT`, TITLE);
        await expect(page.getByText('Actif introuvable.')).toBeVisible();
        await snap(page, 'actifs--fiche-introuvable');
    });
});
