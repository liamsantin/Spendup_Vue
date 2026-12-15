import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap as benchSnap, snapScrolled as benchSnapScrolled, test, type SnapOptions } from '../support/bench';

/**
 * Gestion › Catégories (`/demo/gestion/categories`) : arbre, formulaire (création, sous-catégorie, modification),
 * boutique, envoi d’un modèle et confirmations de suppression.
 * Tests courts : chaque instantané ARIA neuf attend le délai d’`expect` à la génération.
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

const PATH = '/gestion/categories';
const TITLE = 'Catégories';

function row(page: Page, publicId: string): Locator {
    return page.locator(`[data-category-id="${publicId}"]`);
}

async function openPage(page: Page): Promise<void> {
    await openDemo(page, PATH, TITLE);
    await expect(row(page, 'CATFOOD')).toBeVisible();
}

/** Ouvre une liste déroulante (`AppSelect`), la capture, puis la referme par Échap. */
async function snapSelect(page: Page, scope: Locator, label: string, name: string): Promise<void> {
    await scope.getByRole('combobox', { name: label, exact: true }).click();
    const list = page.getByRole('listbox', { name: label, exact: true });
    await expect(list).toBeVisible();
    await snap(page, name);
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
}

/** Corps défilant d’une modale `AppModalBase`. */
function modalBody(dialog: Locator): Locator {
    return dialog.locator('.app-modal-base__body').first();
}

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
}

async function openCreate(page: Page): Promise<Locator> {
    await page.getByRole('main').getByRole('button', { name: 'Ajouter', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouvelle catégorie' });
    await expect(dialog).toBeVisible();
    return dialog;
}

/** Ouvre la confirmation de suppression d’une catégorie, la capture puis l’annule. */
async function snapDelete(page: Page, publicId: string, title: string, name: string): Promise<void> {
    await row(page, publicId).getByRole('button', { name: 'Supprimer' }).click();
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    // la confirmation compte les liens avant d’activer ses boutons
    await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeEnabled();
    await snap(page, name);
    await closeDialog(dialog);
}

test.describe('Gestion — catégories', () => {
    test('arbre', async ({ page }) => {
        await openPage(page);
        await snapScrolled(page, 'categories');

        // un domaine replié, les autres restent dépliés
        await row(page, 'CATFOOD').getByRole('button', { name: 'Replier' }).click();
        await expect(row(page, 'CATFOOD').getByRole('button', { name: 'Déplier' })).toBeVisible();
        await snap(page, 'categories--groupe-replie');
    });

    test('modale de création', async ({ page }) => {
        await openPage(page);
        const dialog = await openCreate(page);
        await snapScrolled(page, 'categories--modale-creation', { container: modalBody(dialog) });
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le nom de la catégorie est obligatoire.')).toBeVisible();
        await snapScrolled(page, 'categories--modale-creation--erreurs', { container: modalBody(dialog) });
        await closeDialog(dialog);
    });

    test('modale de création — listes et couleur', async ({ page }) => {
        await openPage(page);
        const dialog = await openCreate(page);
        await snapSelect(page, dialog, 'Type', 'categories--modale-creation--liste-type');
        await snapSelect(page, dialog, 'Parent', 'categories--modale-creation--liste-parent');
        await snapSelect(page, dialog, 'Nature fiscale', 'categories--modale-creation--liste-nature-fiscale');
        await snapSelect(page, dialog, 'Type de dépense', 'categories--modale-creation--liste-type-depense');
        await dialog.getByRole('button', { name: 'Couleur', exact: true }).click();
        const colorPanel = page.getByRole('dialog', { name: 'Couleur' });
        await expect(colorPanel).toBeVisible();
        await snap(page, 'categories--modale-creation--couleur');
        await colorPanel.getByRole('button', { name: 'Fermer' }).click();
        await expect(colorPanel).toBeHidden();
    });

    test('sous-catégorie et modification', async ({ page }) => {
        await openPage(page);
        // sous-catégorie : parent prérempli
        await row(page, 'CATFOOD').getByRole('button', { name: 'Ajouter une sous-catégorie' }).click();
        const create = page.getByRole('dialog', { name: 'Nouvelle catégorie' });
        await expect(create).toBeVisible();
        await snapScrolled(page, 'categories--modale-sous-categorie', { container: modalBody(create) });
        await closeDialog(create);

        // modification d’une sous-catégorie remplie (nature fiscale, couleur, icône)
        await row(page, 'CATHINS').getByRole('button', { name: 'Modifier' }).click();
        const edit = page.getByRole('dialog', { name: 'Modifier la catégorie' });
        await expect(edit).toBeVisible();
        await snapScrolled(page, 'categories--modale-modification', { container: modalBody(edit) });
        await closeDialog(edit);
    });

    test('confirmations de suppression', async ({ page }) => {
        await openPage(page);
        await snapDelete(page, 'CATFOOD', 'Des sous-catégories existent', 'categories--suppression-avec-enfants');
        await snapDelete(page, 'CATGROC', 'Catégorie utilisée', 'categories--suppression-utilisee');
        await snapDelete(page, 'CATMRKT', 'Supprimer cette catégorie ?', 'categories--suppression');

        await page.getByRole('button', { name: 'Tout supprimer' }).click();
        const all = page.getByRole('dialog', { name: 'Supprimer toutes les catégories ?' });
        await expect(all).toBeVisible();
        await snap(page, 'categories--tout-supprimer');
        await closeDialog(all);
    });

    test('boutique', async ({ page }) => {
        await openPage(page);
        await page.getByRole('button', { name: 'Boutique' }).click();
        const shop = page.getByRole('dialog', { name: 'Boutique de catégories' });
        await expect(shop).toBeVisible();
        await snapScrolled(page, 'categories--boutique', { container: modalBody(shop) });

        // un domaine coché et déplié
        await shop.getByRole('checkbox', { name: 'Sélectionner Transport' }).check();
        await shop.locator('.category-plan-shop__accordion').filter({ hasText: 'Transport' }).getByRole('button').first().click();
        await expect(shop.getByText('Parking')).toBeVisible();
        await snap(page, 'categories--boutique--domaine-deplie');
        await closeDialog(shop);
    });

    test('envoi d’un modèle', async ({ page }) => {
        await openPage(page);
        await row(page, 'CATFOOD').getByRole('button', { name: 'Envoyer à…' }).click();
        const send = page.getByRole('dialog', { name: 'Envoyer un modèle de catégories' });
        await expect(send).toBeVisible();
        await snapScrolled(page, 'categories--modale-envoi', { container: modalBody(send) });
        await snapSelect(page, send, 'Destinataire', 'categories--modale-envoi--liste-destinataire');
        await closeDialog(send);
    });
});
