import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, settle, snap, snapScrolled, test } from '../support/bench';

/**
 * Patrimoine › Actifs (`/demo/patrimoine/actifs/:publicId?`) : liste (filtres, types, cédés), formulaire, menu d’une
 * carte, fiches véhicule ASTCAR1 (six onglets et leurs modales) et épargne ASTP3A1, fiche introuvable.
 */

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
        .locator('.app-overlay--active .app-overlay__content')
        .filter({ has: page.getByRole('button', { name: 'Modifier', exact: true }) });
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
 * Un menu est replacé après le chargement de ses options, parfois jamais : un événement resize lui fait
 * recalculer sa place, puis on attend que sa boîte reste immobile pendant dix images.
 */
async function overlayAtRest(list: Locator): Promise<void> {
    await list.evaluate(() => window.dispatchEvent(new Event('resize')));
    const steady = () =>
        list.evaluate(
            (el) =>
                new Promise<boolean>((resolve) => {
                    const box = el.closest('.app-overlay__content') ?? el;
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

/** Liste déroulante d’un formulaire, désignée par son libellé. */
async function snapField(page: Page, dialog: Locator, label: string, name: string): Promise<void> {
    await snapList(page, dialog.getByRole('combobox', { name: label, exact: true }), label, name);
}

async function openCreate(page: Page): Promise<Locator> {
    return openDialog(page, page.getByRole('main').getByRole('button', { name: 'Ajouter', exact: true }), 'Nouvel actif');
}

/** Choisit le type d’actif du formulaire : ses champs propres apparaissent. */
async function chooseType(page: Page, dialog: Locator, type: string): Promise<void> {
    await dialog.getByRole('combobox', { name: 'Type', exact: true }).click();
    const types = page.getByRole('listbox', { name: 'Type', exact: true });
    await types.getByRole('option', { name: type, exact: true }).click();
    await expect(types).toBeHidden();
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
        // le menu se referme au clic sur son entrée
        await remove.click();
        await expect(menu).toBeHidden();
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

    test('recherche sans résultat', async ({ page }) => {
        await openList(page, '?q=zzz');
        await expect(page.getByText('Aucun actif ne correspond à votre recherche.')).toBeVisible();
        await snap(page, 'actifs--recherche-vide');
    });

    test('modale de création — devise, date et véhicule', async ({ page }) => {
        await openList(page);
        const dialog = await openCreate(page);
        await snapField(page, dialog, 'Devise', 'actifs--modale-creation--liste-devise');
        await snapCalendar(page, dialog.getByRole('combobox', { name: /^Date d’acquisition/ }), 'actifs--modale-creation--calendrier');
        await chooseType(page, dialog, 'Véhicule');
        await snapField(page, dialog, 'Type de véhicule', 'actifs--modale-creation--vehicule--liste-type');
        await snapField(page, dialog, 'Carburant', 'actifs--modale-creation--vehicule--liste-carburant');
        await closeDialog(dialog);
    });

    test('modale de création — crypto, objet de valeur, épargne, autre', async ({ page }) => {
        await openList(page);
        const dialog = await openCreate(page);
        await chooseType(page, dialog, 'Crypto');
        await expect(dialog.locator('#asset-crypto-symbol')).toBeVisible();
        await snapScrolled(page, 'actifs--modale-creation--crypto', { container: modalBody(dialog) });
        await chooseType(page, dialog, 'Objet de valeur');
        await expect(dialog.getByRole('combobox', { name: 'Type d’objet', exact: true })).toBeVisible();
        await snapScrolled(page, 'actifs--modale-creation--objet-valeur', { container: modalBody(dialog) });
        await snapField(page, dialog, 'Type d’objet', 'actifs--modale-creation--objet-valeur--liste-type');
        await chooseType(page, dialog, 'Épargne');
        await expect(dialog.getByRole('combobox', { name: 'Type d’épargne', exact: true })).toBeVisible();
        await snapScrolled(page, 'actifs--modale-creation--epargne', { container: modalBody(dialog) });
        await snapField(page, dialog, 'Type d’épargne', 'actifs--modale-creation--epargne--liste-type');
        await snapField(page, dialog, 'Compte lié', 'actifs--modale-creation--epargne--liste-compte');
        await snapCalendar(
            page,
            dialog.getByRole('combobox', { name: /^Date de libération/ }),
            'actifs--modale-creation--epargne--calendrier'
        );
        await chooseType(page, dialog, 'Autre');
        await expect(dialog.locator('#asset-other-type')).toBeVisible();
        await snapScrolled(page, 'actifs--modale-creation--autre', { container: modalBody(dialog) });
        await closeDialog(dialog);
    });

    test('fiche véhicule : listes et calendriers des ajouts', async ({ page }) => {
        await openCar(page);
        await openTab(page, 'Entretiens');
        const dialog = await openDialog(
            page,
            page.getByRole('main').getByRole('button', { name: 'Ajouter', exact: true }),
            'Nouvel entretien'
        );
        await snapField(page, dialog, 'Type', 'actifs--modale-entretien--liste-type');
        // garage : liste des tiers, chargée à l’ouverture
        await snapList(
            page,
            dialog.getByRole('button', { name: 'Garage', exact: true }),
            'Garage',
            'actifs--modale-entretien--liste-garage',
            page.getByRole('option', { name: /^Régie du Lac/ })
        );
        await snapCalendar(page, dialog.getByRole('combobox', { name: /^Date/ }).first(), 'actifs--modale-entretien--calendrier');
        await closeDialog(dialog);

        const main = page.getByRole('main');
        await openTab(page, 'Valorisations');
        const valuation = await openDialog(page, main.getByRole('button', { name: 'Ajouter', exact: true }), 'Nouvelle valorisation');
        await snapCalendar(page, valuation.getByRole('combobox', { name: /^Date/ }), 'actifs--modale-valorisation--calendrier');
        await closeDialog(valuation);

        await openTab(page, 'Relevés');
        const mileage = await openDialog(page, main.getByRole('button', { name: 'Ajouter', exact: true }), 'Nouveau relevé');
        await snapCalendar(page, mileage.getByRole('combobox', { name: /^Date/ }), 'actifs--modale-releve--calendrier');
        await closeDialog(mileage);
    });
});
