import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap as benchSnap, snapScrolled as benchSnapScrolled, test, type SnapOptions } from '../support/bench';

/**
 * Gestion › Tags (`/demo/gestion/tags`, verrouillée dans la démo, ouverte par le banc) : liste, recherche sans
 * résultat, formulaire, suppression et envoi. La liste est servie par la démo ; aucune écriture n’est envoyée.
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

const PATH = '/gestion/tags';
const TITLE = 'Tags';

function row(page: Page, publicId: string): Locator {
    return page.locator(`[data-tag-id="${publicId}"]`);
}

async function openPage(page: Page, query = ''): Promise<void> {
    await openDemo(page, `${PATH}${query}`, TITLE);
}

function modalBody(dialog: Locator): Locator {
    return dialog.locator('.app-modal-base__body').first();
}

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
}

test.describe('Gestion — tags', () => {
    test('liste', async ({ page }) => {
        await openPage(page);
        await expect(row(page, 'TAGFOOD')).toBeVisible();
        await snapScrolled(page, 'tags');
    });

    test('recherche sans résultat', async ({ page }) => {
        await openPage(page, '?q=zzz');
        await expect(page.getByText('Aucun tag ne correspond à cette recherche.')).toBeVisible();
        await snap(page, 'tags--recherche-vide');
    });

    test('modale de création', async ({ page }) => {
        await openPage(page);
        await expect(row(page, 'TAGFOOD')).toBeVisible();
        await page.getByRole('main').getByRole('button', { name: 'Ajouter', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Nouveau tag' });
        await expect(dialog).toBeVisible();
        await snapScrolled(page, 'tags--modale-creation', { container: modalBody(dialog) });
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le nom du tag est obligatoire.')).toBeVisible();
        await snapScrolled(page, 'tags--modale-creation--erreurs', { container: modalBody(dialog) });
        await dialog.getByRole('button', { name: 'Couleur', exact: true }).click();
        const colorPanel = page.getByRole('dialog', { name: 'Couleur' });
        await expect(colorPanel).toBeVisible();
        await snap(page, 'tags--modale-creation--couleur');
        await colorPanel.getByRole('button', { name: 'Fermer' }).click();
        await expect(colorPanel).toBeHidden();
        await closeDialog(dialog);
    });

    test('modification, suppression et envoi', async ({ page }) => {
        await openPage(page);
        await expect(row(page, 'TAGFOOD')).toBeVisible();

        await row(page, 'TAGFOOD').getByRole('button', { name: 'Modifier' }).click();
        const edit = page.getByRole('dialog', { name: 'Modifier le tag' });
        await expect(edit).toBeVisible();
        await snapScrolled(page, 'tags--modale-modification', { container: modalBody(edit) });
        await closeDialog(edit);

        // tag utilisé : le message nomme les écritures concernées
        await row(page, 'TAGFOOD').getByRole('button', { name: 'Supprimer' }).click();
        const confirm = page.getByRole('dialog', { name: 'Supprimer ce tag ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'tags--suppression');
        await closeDialog(confirm);

        await row(page, 'TAGFOOD').getByRole('button', { name: 'Envoyer à…' }).click();
        const send = page.getByRole('dialog', { name: 'Envoyer des tags' });
        await expect(send).toBeVisible();
        await snapScrolled(page, 'tags--modale-envoi', { container: modalBody(send) });
        await closeDialog(send);
    });
});
