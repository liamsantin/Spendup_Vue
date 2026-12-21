import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, settle, snap, snapScrolled, test } from '../support/bench';

/**
 * Gestion › Contrats (`/demo/gestion/contrats/:publicId?`) : liste (en cours, terminés), reprise des charges,
 * formulaire, fiche (menu, lettre, résiliation, envoi, suspension, suppression), fiches terminée et introuvable.
 * Démo : bail CTRBAIL (à résilier bientôt), LAMal CTRLAMA, mobile CTRSWC1, salle de sport CTRFIT1 (résiliée).
 */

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

/** Corps de modale qui contient le champ (défilement perfect-scrollbar). */
function scrollBody(trigger: Locator): Locator {
    return trigger.locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " app-modal-base__body ")][1]');
}

/**
 * Un champ hors de la zone visible de la modale (320 px) : le défilement fait par le clic varie d’un passage à
 * l’autre. On l’amène d’abord au milieu de la zone visible ; un champ déjà visible ne bouge pas. Renvoie la position
 * de défilement du corps, que l’ouverture de la liste peut changer (voir `snapList`).
 */
async function revealField(trigger: Locator): Promise<number> {
    return trigger.evaluate((el) => {
        const body = el.closest('.app-modal-base__body');
        if (!body) return 0;
        const field = el.getBoundingClientRect();
        const view = body.getBoundingClientRect();
        if (field.top < view.top || field.bottom > view.bottom) el.scrollIntoView({ block: 'center' });
        // position entière : un défilement fractionnaire décale d’un pixel la bordure du champ
        body.scrollTop = Math.round(body.scrollTop);
        return body.scrollTop;
    });
}

/**
 * Vuetify replace un menu après le chargement de ses options, parfois jamais : un événement resize lui fait
 * recalculer sa place, puis on attend que sa boîte reste immobile pendant dix images.
 */
async function overlayAtRest(list: Locator): Promise<void> {
    await list.evaluate(() => window.dispatchEvent(new Event('resize')));
    const steady = () =>
        list.evaluate(
            (el) =>
                new Promise<boolean>((resolve) => {
                    const box = el.closest('.v-overlay__content') ?? el;
                    const first = JSON.stringify(box.getBoundingClientRect());
                    let frames = 0;
                    const tick = () => {
                        if (JSON.stringify(box.getBoundingClientRect()) !== first) return resolve(false);
                        if (++frames >= 10) return resolve(true);
                        requestAnimationFrame(tick);
                    };
                    requestAnimationFrame(tick);
                })
        );
    await expect.poll(steady).toBe(true);
}

/** Ouvre une liste déroulante, la capture, puis la referme par Échap. */
async function snapList(page: Page, trigger: Locator, label: string, name: string, ready?: Locator): Promise<void> {
    const top = await revealField(trigger);
    await trigger.click();
    const list = page.getByRole('listbox', { name: label, exact: true });
    await expect(list).toBeVisible();
    if (ready) await expect(ready).toBeVisible();
    // À 320 px, AppSelect fait défiler l’option choisie en vue (`scrollIntoView`) avant que la liste soit placée :
    // selon le moment, le corps de la modale défile aussi (voir le rapport). On lui rend sa position d’avant le clic.
    const body = scrollBody(trigger);
    if ((await body.count()) > 0) {
        await body.evaluate((el, value) => {
            el.scrollTop = value;
        }, top);
    }
    await overlayAtRest(list);
    // la souris resterait sur le champ, survolé ou non selon la place prise par la liste
    await page.mouse.move(0, 0);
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

/** Choisit une action du menu « Plus d’actions » de la fiche (le menu se referme au clic sur l’entrée). */
async function chooseAction(page: Page, action: string): Promise<void> {
    await page.getByRole('main').getByRole('button', { name: 'Plus d’actions' }).click();
    await expect(page.locator(MENU)).toBeVisible();
    await page.locator(`[data-test="contract-action-${action}"]`).click();
    await expect(page.locator(MENU)).toBeHidden();
}

/** Ouvre le calendrier d’un champ date (clic), le capture, puis le referme par Échap. */
async function snapCalendar(page: Page, field: Locator, name: string): Promise<void> {
    // Modale finie d'ouvrir (2026-12-18) : plein écran sous 960 px, elle est animée depuis le bouton qui l'ouvre (translation
    // et échelle) ; un calendrier ouvert pendant l'animation garde la position qu'avait le champ à cet instant (2 à 3 px à 768 px).
    await settle(page);
    await field.click();
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    const calendar = page.locator(`[id="${await field.getAttribute('aria-controls')}"]`);
    await expect(calendar.getByRole('button', { name: /^Sélectionner un mois, / })).toBeVisible();
    await snap(page, name);
    await page.keyboard.press('Escape');
    await expect(field).toHaveAttribute('aria-expanded', 'false');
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

    test('modale de création — calendrier, charges et revenus liés', async ({ page }) => {
        await openList(page);
        const dialog = await openCreate(page);

        // champ date : focus puis clic sur la racine du champ, qui porte l’ouverture du calendrier (même état qu’un vrai clic)
        const start = dialog.getByRole('combobox', { name: 'Début *' });
        // Modale finie d'ouvrir, comme dans `snapCalendar` (2026-12-20) : sous 960 px elle est animée depuis le bouton qui
        // l'ouvre, et un calendrier ouvert pendant l'animation garde la position qu'avait le champ à cet instant.
        await settle(page);
        await start.focus();
        await start.locator(FIELD_ROOT).dispatchEvent('click');
        await expect(start).toHaveAttribute('aria-expanded', 'true');
        // le champ n’a pas de libellé Vuetify : le calendrier porte le texte indicatif
        const calendar = page.getByRole('dialog', { name: 'Sélectionner une date' });
        await expect(calendar.getByRole('button', { name: /^Sélectionner un mois, / })).toBeVisible();
        await snap(page, 'contrats--modale-creation--calendrier');
        await page.keyboard.press('Escape');
        await expect(calendar).toBeHidden();

        // sélection multiple Vuetify : ouverte au clavier (même liste qu’au clic)
        const expenses = dialog.getByRole('combobox', { name: 'Charges liées', exact: true });
        await expenses.scrollIntoViewIfNeeded();
        await expenses.focus();
        await page.keyboard.press('Enter');
        const menu = page.locator('.v-select__content');
        await expect(menu.getByRole('option').first()).toBeVisible();
        await snap(page, 'contrats--modale-creation--liste-charges');
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();

        // même sélection multiple pour « Revenus liés »
        const incomes = dialog.getByRole('combobox', { name: 'Revenus liés', exact: true });
        await incomes.scrollIntoViewIfNeeded();
        await incomes.focus();
        await page.keyboard.press('Enter');
        const incomesMenu = page.locator('.v-select__content').filter({ visible: true });
        await expect(incomesMenu.getByRole('option').first()).toBeVisible();
        await snap(page, 'contrats--modale-creation--liste-revenus');
        await page.keyboard.press('Escape');
        await expect(incomesMenu).toBeHidden();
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

        // menu d’un contrat suspendu : « Reprendre » remplace « Suspendre »
        await page.getByRole('main').getByRole('button', { name: 'Plus d’actions' }).click();
        await expect(page.locator('[data-test="contract-action-resume"]')).toBeVisible();
        await snap(page, 'contrats--fiche-suspendue--menu');
        await page.keyboard.press('Escape');
        await expect(page.locator(MENU)).toBeHidden();
    });

    test('fiches résiliée et introuvable', async ({ page }) => {
        await openDetail(page, 'CTRFIT1', 'Salle de sport');
        await snapScrolled(page, 'contrats--fiche-resiliee');

        await openDetail(page, 'CTRZZZZ', 'Contrat');
        await expect(page.getByText('Ce contrat n’existe plus ou ne vous est pas accessible.')).toBeVisible();
        await snap(page, 'contrats--fiche-introuvable');
    });

    test('fiche — calendriers de la résiliation et de la lettre', async ({ page }) => {
        await openDetail(page, 'CTRBAIL', 'Bail de l’appartement');
        await chooseAction(page, 'cancel');
        const cancel = page.getByRole('dialog', { name: 'Enregistrer une résiliation' });
        await expect(cancel).toBeVisible();
        await snapCalendar(page, cancel.getByRole('combobox', { name: 'Envoyée le', exact: true }), 'contrats--resiliation--calendrier');
        await closeDialog(cancel);

        await chooseAction(page, 'letter');
        const letter = page.getByRole('dialog', { name: 'Lettre de résiliation' });
        await expect(letter).toBeVisible();
        await snapCalendar(page, letter.getByRole('combobox', { name: 'Fin souhaitée', exact: true }), 'contrats--lettre--calendrier');
        await closeDialog(letter);
    });

    test('fiche — résiliation enregistrée et son annulation', async ({ page }) => {
        await openDetail(page, 'CTRBAIL', 'Bail de l’appartement');
        await chooseAction(page, 'cancel');
        const cancel = page.getByRole('dialog', { name: 'Enregistrer une résiliation' });
        await expect(cancel).toBeVisible();
        // « Envoyée le » est prérempli (aujourd’hui) et la fin effective déduite du contrat : enregistrée telle quelle
        await cancel.getByRole('button', { name: 'Enregistrer', exact: true }).click();
        await expect(cancel).toBeHidden();
        await expect(page.getByRole('main').getByText(/Résiliation envoyée le /)).toBeVisible();
        await snapScrolled(page, 'contrats--fiche-resiliation-enregistree');

        await page.getByRole('main').getByRole('button', { name: 'Plus d’actions' }).click();
        await expect(page.locator('[data-test="contract-action-uncancel"]')).toBeVisible();
        await snap(page, 'contrats--fiche-resiliation-enregistree--menu');
        await page.locator('[data-test="contract-action-uncancel"]').click();
        await expect(page.locator(MENU)).toBeHidden();
        const confirm = page.getByRole('dialog', { name: 'Annuler la résiliation ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'contrats--annulation-resiliation');
        await closeDialog(confirm);
    });
});
