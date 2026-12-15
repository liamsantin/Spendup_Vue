import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap as benchSnap, snapScrolled as benchSnapScrolled, test, type SnapOptions } from '../support/bench';

/**
 * Patrimoine › Placements (`/demo/patrimoine/placements/:accountPublicId?`) : compte titres ACCINV1 (NESN, CHSPI),
 * positions, journal des opérations et ses filtres, modales instrument, cours et opération.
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

const LIST = '/patrimoine/placements';
const TITLE = 'Placements';

function modalBody(dialog: Locator): Locator {
    return dialog.locator('.app-modal-base__body').first();
}

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
}

async function openPage(page: Page, path = LIST): Promise<void> {
    await openDemo(page, path, TITLE);
    await expect(page.getByRole('main').getByRole('button', { name: 'Mettre à jour le cours de NESN' })).toBeVisible();
}

/** Ouvre une liste déroulante, la capture, puis la referme par Échap. */
async function snapList(page: Page, trigger: Locator, label: string, name: string, ready?: Locator): Promise<void> {
    await trigger.click();
    const list = page.getByRole('listbox', { name: label, exact: true });
    await expect(list).toBeVisible();
    if (ready) await expect(ready).toBeVisible();
    await snap(page, name);
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
}

async function openDialog(page: Page, button: string, title: string): Promise<Locator> {
    await page.getByRole('main').getByRole('button', { name: button, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    return dialog;
}

const OPERATION_MENU = '.operations-menu';

/** Ouvre le menu d’une opération et choisit une entrée, puis referme le menu (horloge figée). */
async function chooseOperationAction(page: Page, item: string): Promise<void> {
    await page.getByRole('main').getByRole('button', { name: 'Actions sur l’opération NESN' }).click();
    const menu = page.locator(OPERATION_MENU);
    await expect(menu).toBeVisible();
    await menu.getByRole('button', { name: item, exact: true }).click();
    await menu.evaluate((el) => el.closest('.v-overlay__content')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await expect(menu).toBeHidden();
}

test.describe('Patrimoine — placements', () => {
    test('compte titres', async ({ page }) => {
        await openPage(page);
        await snapScrolled(page, 'placements');
    });

    test('compte choisi par son identifiant', async ({ page }) => {
        await openPage(page, `${LIST}/ACCINV1`);
        await snap(page, 'placements--compte');
    });

    test('instrument : création, modification et cours', async ({ page }) => {
        await openPage(page);
        const create = await openDialog(page, 'Nouvel instrument', 'Nouvel instrument');
        await snap(page, 'placements--modale-instrument');
        await create.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(create.getByText('Le symbole est obligatoire.')).toBeVisible();
        await snap(page, 'placements--modale-instrument--erreurs');
        await snapList(
            page,
            create.getByRole('combobox', { name: 'Type', exact: true }),
            'Type',
            'placements--modale-instrument--liste-type'
        );
        await closeDialog(create);

        const edit = await openDialog(page, 'Modifier l’instrument NESN', 'Modifier l’instrument');
        await snap(page, 'placements--modale-instrument-modification');
        await closeDialog(edit);

        const price = await openDialog(page, 'Mettre à jour le cours de NESN', 'Cours de NESN');
        await snap(page, 'placements--modale-cours');
        await closeDialog(price);
    });

    test('opération : création', async ({ page }) => {
        await openPage(page);
        const dialog = await openDialog(page, 'Nouvelle opération', 'Nouvelle opération');
        await snapScrolled(page, 'placements--modale-operation', { container: modalBody(dialog) });
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Choisissez un instrument.')).toBeVisible();
        await snapScrolled(page, 'placements--modale-operation--erreurs', { container: modalBody(dialog) });
        await snapList(
            page,
            dialog.getByRole('button', { name: 'Instrument', exact: true }),
            'Instrument',
            'placements--modale-operation--liste-instrument',
            page.getByRole('option', { name: /NESN/ })
        );
        await snapList(
            page,
            dialog.getByRole('combobox', { name: 'Type', exact: true }),
            'Type',
            'placements--modale-operation--liste-type'
        );
        await closeDialog(dialog);
    });

    test('journal : filtres', async ({ page }) => {
        await openPage(page);
        const main = page.getByRole('main');
        await snapList(
            page,
            main.getByRole('combobox', { name: 'Instrument', exact: true }),
            'Instrument',
            'placements--filtre-instrument'
        );
        await snapList(page, main.getByRole('combobox', { name: 'Type', exact: true }), 'Type', 'placements--filtre-type');

        await main.getByRole('button', { name: 'Période', exact: true }).click();
        const from = page.getByRole('combobox', { name: 'Du', exact: true });
        await expect(from).toBeVisible();
        await snap(page, 'placements--filtre-periode');
        await page.keyboard.press('Escape');
        await expect(from).toBeHidden();
    });

    test('journal : actions sur une opération', async ({ page }) => {
        await openPage(page);
        await page.getByRole('main').getByRole('button', { name: 'Actions sur l’opération NESN' }).click();
        await expect(page.locator(OPERATION_MENU)).toBeVisible();
        await snap(page, 'placements--menu-operation');
        await page.keyboard.press('Escape');
        await expect(page.locator(OPERATION_MENU)).toBeHidden();

        await chooseOperationAction(page, 'Modifier');
        const edit = page.getByRole('dialog', { name: 'Modifier l’opération' });
        await expect(edit).toBeVisible();
        await snapScrolled(page, 'placements--modale-operation-modification', { container: modalBody(edit) });
        await closeDialog(edit);

        await chooseOperationAction(page, 'Supprimer');
        const remove = page.getByRole('dialog', { name: 'Supprimer l’opération ?' });
        await expect(remove).toBeVisible();
        await snap(page, 'placements--suppression-operation');
        await closeDialog(remove);
    });
});
