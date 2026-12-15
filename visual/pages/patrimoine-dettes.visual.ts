import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap as benchSnap, snapScrolled as benchSnapScrolled, test, type SnapOptions } from '../support/bench';

/**
 * Patrimoine › Dettes : passifs (`/demo/patrimoine/dettes/:publicId?`, hypothèque LIAHYPO, leasing LIALEAS),
 * prêts (`/dettes/prets/:publicId?`, LOANMAR) et dettes entre personnes (`/dettes/amis/:publicId?`, SHDMARC avec un
 * remboursement déclaré par marc) : listes, filtres, menus, modales, fiches.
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

const DEBTS = '/patrimoine/dettes';
const TITLE = 'Dettes';

function modalBody(dialog: Locator): Locator {
    return dialog.locator('.app-modal-base__body').first();
}

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
}

async function openDialog(page: Page, button: string, title: string | RegExp): Promise<Locator> {
    await page.getByRole('main').getByRole('button', { name: button, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    return dialog;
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

async function openShared(page: Page): Promise<void> {
    await openDemo(page, `${DEBTS}/amis/SHDMARC`, 'Dette : Restaurant');
    await expect(page.getByRole('region', { name: 'Échanges' })).toBeVisible();
}

test.describe('Patrimoine — dettes', () => {
    test('passifs : liste, filtres et menu d’une carte', async ({ page }) => {
        await openDemo(page, DEBTS, TITLE);
        await expect(page.getByRole('heading', { name: 'Hypothèque Lausanne' })).toBeVisible();
        await snapScrolled(page, 'dettes');

        await page.getByRole('main').getByRole('button', { name: 'Filtres', exact: true }).click();
        const status = page.getByRole('combobox', { name: 'Statut', exact: true });
        await expect(status).toBeVisible();
        await snap(page, 'dettes--filtres');
        await snapList(page, status, 'Statut', 'dettes--filtres--liste-statut');
        await page.keyboard.press('Escape');
        await expect(status).toBeHidden();

        const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Hypothèque Lausanne' }) });
        await card.getByRole('button', { name: 'Plus d’actions' }).click();
        const update = page.locator('.v-overlay--active').getByRole('button', { name: 'Mettre à jour le restant' });
        await expect(update).toBeVisible();
        await snap(page, 'dettes--carte-menu');
        await page.keyboard.press('Escape');
        await expect(update).toBeHidden();
    });

    test('passifs : modale de création', async ({ page }) => {
        await openDemo(page, DEBTS, TITLE);
        const dialog = await openDialog(page, 'Ajouter', 'Nouveau passif');
        await snapScrolled(page, 'dettes--modale-creation', { container: modalBody(dialog) });
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le nom est obligatoire.')).toBeVisible();
        await snapScrolled(page, 'dettes--modale-creation--erreurs', { container: modalBody(dialog) });
        await snapList(page, dialog.getByRole('combobox', { name: 'Type', exact: true }), 'Type', 'dettes--modale-creation--liste-type');
        await snapList(
            page,
            dialog.getByRole('button', { name: 'Prêteur', exact: true }),
            'Prêteur',
            'dettes--modale-creation--liste-preteur',
            page.getByRole('option', { name: /^Régie du Lac/ })
        );
        await closeDialog(dialog);
    });

    test('passif : fiche et modales', async ({ page }) => {
        await openDemo(page, `${DEBTS}/LIAHYPO`, 'Dette : Hypothèque Lausanne');
        await snapScrolled(page, 'dettes--fiche');
        await page.getByRole('navigation', { name: 'Sections de la dette' }).getByRole('button', { name: 'Justificatifs' }).click();
        await expect(page.getByText('Aucun justificatif', { exact: false }).first()).toBeVisible();
        await snap(page, 'dettes--fiche--justificatifs');

        const remaining = await openDialog(page, 'Mettre à jour le restant', 'Hypothèque Lausanne');
        await expect(remaining.getByRole('spinbutton', { name: 'Restant dû *' })).toBeVisible();
        await snap(page, 'dettes--modale-restant');
        await closeDialog(remaining);

        const edit = await openDialog(page, 'Modifier', 'Hypothèque Lausanne');
        await expect(edit.getByRole('checkbox', { name: 'Annulé' })).toBeVisible();
        await snapScrolled(page, 'dettes--modale-modification', { container: modalBody(edit) });
        await closeDialog(edit);
    });

    test('prêts : liste, création et fiche', async ({ page }) => {
        await openDemo(page, `${DEBTS}/prets`, TITLE);
        await expect(page.getByRole('heading', { name: 'Marie Dubois' })).toBeVisible();
        await snapScrolled(page, 'dettes-prets');
        const create = await openDialog(page, 'Ajouter', 'Nouveau prêt');
        await snapScrolled(page, 'dettes-prets--modale-creation', { container: modalBody(create) });
        await closeDialog(create);

        await openDemo(page, `${DEBTS}/prets/LOANMAR`, 'Prêt : Avance vacances');
        await snapScrolled(page, 'dettes-prets--fiche');
        const edit = await openDialog(page, 'Modifier', 'Avance vacances');
        await snapScrolled(page, 'dettes-prets--modale-modification', { container: modalBody(edit) });
        await closeDialog(edit);
    });

    test('entre personnes : liste, point de vue débiteur, création', async ({ page }) => {
        await openDemo(page, `${DEBTS}/amis`, TITLE);
        await expect(page.getByRole('button', { name: 'marc', exact: true })).toBeVisible();
        await snapScrolled(page, 'dettes-amis');

        await page.getByRole('navigation', { name: 'Point de vue' }).getByRole('link', { name: 'Je suis débiteur' }).click();
        await expect(page.getByText('Vous ne devez rien pour l’instant.')).toBeVisible();
        await snap(page, 'dettes-amis--debiteur');

        const create = await openDialog(page, 'Nouvelle dette', 'Nouvelle dette');
        await snapScrolled(page, 'dettes-amis--modale-creation', { container: modalBody(create) });
        await closeDialog(create);
    });

    test('entre personnes : fiche, remboursement, annulation, suppression', async ({ page }) => {
        await openShared(page);
        await snapScrolled(page, 'dettes-amis--fiche');

        const repay = await openDialog(page, 'Rembourser', 'Enregistrer un remboursement');
        await snap(page, 'dettes-amis--modale-remboursement');
        await closeDialog(repay);

        const cancel = await openDialog(page, 'Annuler la dette', 'Annuler cette dette ?');
        await snap(page, 'dettes-amis--annulation');
        await closeDialog(cancel);

        const remove = await openDialog(page, 'Supprimer', 'Supprimer cette dette ?');
        await snap(page, 'dettes-amis--suppression');
        await closeDialog(remove);
    });

    test('entre personnes : modification et remboursement déclaré', async ({ page }) => {
        await openShared(page);
        const edit = await openDialog(page, 'Modifier', 'Modifier la dette');
        await snap(page, 'dettes-amis--modale-modification');
        await closeDialog(edit);

        const exchanges = page.getByRole('region', { name: 'Échanges' });
        await exchanges.getByRole('button', { name: 'Contester', exact: true }).click();
        await expect(exchanges.getByRole('button', { name: 'Contester', exact: true })).toBeHidden();
        await snap(page, 'dettes-amis--fiche--remboursement-conteste');

        await openShared(page);
        await exchanges.getByRole('button', { name: 'Confirmer', exact: true }).click();
        await expect(exchanges.getByRole('button', { name: 'Confirmer', exact: true })).toBeHidden();
        await snap(page, 'dettes-amis--fiche--remboursement-confirme');
    });
});
