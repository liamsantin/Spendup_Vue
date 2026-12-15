import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap as benchSnap, snapScrolled as benchSnapScrolled, test, type SnapOptions } from '../support/bench';

/**
 * Gestion › Contrats (`/demo/gestion/contrats/:publicId?`) : liste (en cours, terminés), reprise des charges,
 * formulaire, fiche (menu, lettre, résiliation, envoi, suspension, suppression), fiches terminée et introuvable.
 * Démo : bail CTRBAIL (à résilier bientôt), LAMal CTRLAMA, mobile CTRSWC1, salle de sport CTRFIT1 (résiliée).
 *
 * Horloge figée du banc : un menu Vuetify ne se referme pas seul après un clic sur une entrée, et un champ date ne
 * s'ouvre pas au clic (Vue écarte les gestionnaires suivants du même événement). Rattrapé ici pour photographier
 * l'état réel (voir le rapport, infra).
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

const LIST = '/gestion/contrats';
const TITLE = 'Contrats';

/** Racine Vuetify du champ (porte le gestionnaire d'ouverture du calendrier). */
const FIELD_ROOT = 'xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " v-input ")][1]';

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

async function openCreate(page: Page): Promise<Locator> {
    // sous 768 px, le libellé « Ajouter » est masqué et le bouton n'a plus de nom accessible (voir le rapport)
    await page.getByRole('main').locator('.app-board__primary').click();
    const dialog = page.getByRole('dialog', { name: 'Nouveau contrat' });
    await expect(dialog).toBeVisible();
    return dialog;
}

async function openDetail(page: Page, publicId: string, title: string): Promise<void> {
    await openDemo(page, `${LIST}/${publicId}`, title);
}

const MENU = '.contracts-page__menu';

/** Choisit une action du menu « Plus d’actions » de la fiche, puis referme le menu (horloge figée). */
async function chooseAction(page: Page, action: string): Promise<void> {
    await page.getByRole('main').getByRole('button', { name: 'Plus d’actions' }).click();
    await expect(page.locator(MENU)).toBeVisible();
    await page.locator(`[data-test="contract-action-${action}"]`).click();
    await page.locator(MENU).evaluate((menu) => {
        menu.closest('.v-overlay__content')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await expect(page.locator(MENU)).toBeHidden();
}

test.describe('Gestion — contrats', () => {
    test('liste et filtre par type', async ({ page }) => {
        await openList(page);
        await expect(page.getByRole('button', { name: 'Bail de l’appartement' })).toBeVisible();
        await snapScrolled(page, 'contrats');

        await page.getByRole('main').getByRole('button', { name: 'Type · Tous' }).click();
        const list = page.getByRole('listbox', { name: 'Type', exact: true });
        await expect(list).toBeVisible();
        await snap(page, 'contrats--filtre-type');
        await page.keyboard.press('Escape');
        await expect(list).toBeHidden();
    });

    test('terminés et recherche sans résultat', async ({ page }) => {
        await openList(page, '?tab=termines');
        await expect(page.getByRole('button', { name: 'Salle de sport' })).toBeVisible();
        await snap(page, 'contrats--termines');

        await openList(page, '?q=zzz');
        await expect(page.getByText('Aucun contrat ne correspond à ces filtres.')).toBeVisible();
        await snap(page, 'contrats--recherche-vide');
    });

    test('reprise des charges', async ({ page }) => {
        await openList(page);
        await page.getByRole('main').getByRole('button', { name: 'Les reprendre →' }).click();
        const dialog = page.getByRole('dialog', { name: 'Reprendre mes charges' });
        await expect(dialog).toBeVisible();
        await snap(page, 'contrats--reprise');
        await dialog.getByRole('checkbox', { name: 'Tout cocher' }).check();
        await expect(dialog.getByRole('button', { name: 'Créer 3 contrats' })).toBeEnabled();
        await snap(page, 'contrats--reprise--tout-coche');
        await closeDialog(dialog);
    });

    test('modale de création @breakpoints', async ({ page }) => {
        await openList(page);
        const dialog = await openCreate(page);
        await snapScrolled(page, 'contrats--modale-creation', { container: modalBody(dialog) });
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le nom du contrat est obligatoire.')).toBeVisible();
        await snapScrolled(page, 'contrats--modale-creation--erreurs', { container: modalBody(dialog) });
        await closeDialog(dialog);
    });

    test('modale de création — listes', async ({ page }) => {
        await openList(page);
        const dialog = await openCreate(page);
        await snapList(page, dialog.getByRole('combobox', { name: 'Type', exact: true }), 'Type', 'contrats--modale-creation--liste-type');
        await snapList(
            page,
            dialog.getByRole('button', { name: 'Fournisseur', exact: true }),
            'Fournisseur',
            'contrats--modale-creation--liste-fournisseur',
            page.getByRole('option', { name: /^Régie du Lac/ })
        );
        await snapList(
            page,
            dialog.getByRole('combobox', { name: 'Unité du préavis', exact: true }),
            'Unité du préavis',
            'contrats--modale-creation--liste-unite'
        );
        await snapList(
            page,
            dialog.getByRole('combobox', { name: 'Résiliable', exact: true }),
            'Résiliable',
            'contrats--modale-creation--liste-terme'
        );
        await closeDialog(dialog);
    });

    test('modale de création — calendrier et charges liées', async ({ page }) => {
        await openList(page);
        const dialog = await openCreate(page);

        // champ date : focus + clic sur la racine du champ (horloge figée)
        const start = dialog.getByRole('combobox', { name: 'Début *' });
        await start.focus();
        await start.locator(FIELD_ROOT).dispatchEvent('click');
        await expect(start).toHaveAttribute('aria-expanded', 'true');
        // le champ n’a pas de libellé Vuetify : le calendrier porte le texte indicatif
        const calendar = page.getByRole('dialog', { name: 'Sélectionner une date' });
        await expect(calendar.getByRole('button', { name: /^Sélectionner un mois, / })).toBeVisible();
        await snap(page, 'contrats--modale-creation--calendrier');
        await page.keyboard.press('Escape');
        await expect(calendar).toBeHidden();

        // sélection multiple Vuetify : ouverte au clavier (le clic n'arrive pas au champ, horloge figée)
        const expenses = dialog.getByRole('combobox', { name: 'Charges liées', exact: true });
        await expenses.scrollIntoViewIfNeeded();
        await expenses.focus();
        await page.keyboard.press('Enter');
        const menu = page.locator('.v-select__content');
        await expect(menu.getByRole('option').first()).toBeVisible();
        await snap(page, 'contrats--modale-creation--liste-charges');
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await closeDialog(dialog);
    });

    test('fiche et menu d’actions', async ({ page }) => {
        await openDetail(page, 'CTRBAIL', 'Bail de l’appartement');
        await snapScrolled(page, 'contrats--fiche');
        await page.getByRole('main').getByRole('button', { name: 'Plus d’actions' }).click();
        await expect(page.locator(MENU)).toBeVisible();
        await snap(page, 'contrats--fiche--menu');
        await page.keyboard.press('Escape');
        await expect(page.locator(MENU)).toBeHidden();
    });

    test('fiche — lettre de résiliation', async ({ page }) => {
        await openDetail(page, 'CTRBAIL', 'Bail de l’appartement');
        await chooseAction(page, 'letter');
        const dialog = page.getByRole('dialog', { name: 'Lettre de résiliation' });
        await expect(dialog).toBeVisible();
        await snapScrolled(page, 'contrats--lettre', { container: modalBody(dialog) });
        await snapList(
            page,
            dialog.getByRole('combobox', { name: 'Langue de la lettre', exact: true }),
            'Langue de la lettre',
            'contrats--lettre--liste-langue'
        );
        await dialog.getByRole('button', { name: 'Afficher la lettre' }).click();
        const letter = page.locator('[data-test="contract-letter-print"]');
        await expect(letter.getByText('Résiliation du contrat « Bail de l’appartement »')).toBeVisible();
        await snap(page, 'contrats--lettre--apercu');
        await letter.locator('[data-test="contract-letter-print-close"]').click();
        await expect(letter).toBeHidden();
    });

    test('fiche — résiliation, envoi et suppression', async ({ page }) => {
        await openDetail(page, 'CTRBAIL', 'Bail de l’appartement');

        await chooseAction(page, 'cancel');
        const cancel = page.getByRole('dialog', { name: 'Enregistrer une résiliation' });
        await expect(cancel).toBeVisible();
        await snap(page, 'contrats--resiliation');
        await closeDialog(cancel);

        await chooseAction(page, 'send');
        const send = page.getByRole('dialog', { name: 'Envoyer un modèle de contrat' });
        await expect(send).toBeVisible();
        await snap(page, 'contrats--envoi');
        await closeDialog(send);

        await chooseAction(page, 'delete');
        const remove = page.getByRole('dialog', { name: 'Supprimer ce contrat ?' });
        await expect(remove).toBeVisible();
        await snap(page, 'contrats--suppression');
        await closeDialog(remove);
    });

    test('fiche — modification et suspension', async ({ page }) => {
        await openDetail(page, 'CTRBAIL', 'Bail de l’appartement');
        await page.getByRole('main').getByRole('button', { name: 'Modifier', exact: true }).click();
        // la modale de modification porte le nom du contrat
        const edit = page.getByRole('dialog', { name: 'Bail de l’appartement' });
        await expect(edit).toBeVisible();
        await snapScrolled(page, 'contrats--modale-modification', { container: modalBody(edit) });
        await closeDialog(edit);

        await chooseAction(page, 'suspend');
        await expect(page.getByRole('main').getByText('Suspendu', { exact: true }).first()).toBeVisible();
        await snap(page, 'contrats--fiche-suspendue');
    });

    test('fiches résiliée et introuvable', async ({ page }) => {
        await openDetail(page, 'CTRFIT1', 'Salle de sport');
        await snapScrolled(page, 'contrats--fiche-resiliee');

        await openDetail(page, 'CTRZZZZ', 'Contrat');
        await expect(page.getByText('Ce contrat n’existe plus ou ne vous est pas accessible.')).toBeVisible();
        await snap(page, 'contrats--fiche-introuvable');
    });
});
