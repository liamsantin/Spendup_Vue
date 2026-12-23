import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, settle, snap, snapScrolled, test } from '../support/bench';

/**
 * Patrimoine › Immobilier (`/demo/patrimoine/immobilier/:publicId?`) : liste (actifs, cédés), formulaire d’un bien,
 * fiche ASTFLAT (sept onglets, leurs modales d’ajout, menu d’une ligne et suppression).
 */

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

/**
 * Après une modale refermée, le clic suivant fait parfois défiler la page d’une quantité variable d’un passage à
 * l’autre : tout conteneur hors modale est ramené en haut avant la capture, et la souris est écartée.
 */
async function pageAtTop(page: Page): Promise<void> {
    const reset = () =>
        page.evaluate(() => {
            let moved = 0;
            for (const el of [document.scrollingElement, ...Array.from(document.querySelectorAll('*'))]) {
                if (!el || el.closest('.app-overlay')) continue;
                if (el.scrollTop > 0 || el.scrollLeft > 0) {
                    moved += 1;
                    el.scrollTop = 0;
                    el.scrollLeft = 0;
                }
            }
            return moved;
        });
    await expect.poll(reset).toBe(0);
    await page.mouse.move(0, 0);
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
    // Pendant la transition d’ouverture (échelle), la surcouche retire la transformation par calcul (`nullifyTransforms`) :
    // un activateur à x,5 px (filtre des baux à 1280 px, 819,5) donne alors 819 ou 820 selon l’instant (mesuré : 2
    // passages sur 5 à 819). On attend la fin de la transition pour que le nouveau calcul parte d’une boîte exacte.
    await list.evaluate((el) =>
        Promise.all(
            (el.closest('.app-overlay__content') ?? el)
                .getAnimations({ subtree: true })
                .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
                .map((animation) => animation.finished.catch(() => undefined))
        )
    );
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

/** Liste déroulante d’un formulaire (`AppSelect`), désignée par son libellé. */
async function snapField(page: Page, dialog: Locator, label: string, name: string): Promise<void> {
    await snapList(page, dialog.getByRole('combobox', { name: label, exact: true }), label, name);
}

/** Liste des tiers d’un formulaire (`TierPicker`, bouton) : attend les tiers, chargés à l’ouverture. */
async function snapTier(page: Page, dialog: Locator, label: string, name: string): Promise<void> {
    const ready = page.getByRole('listbox', { name: label, exact: true }).getByRole('option', { name: /^Régie du Lac/ });
    await snapList(page, dialog.getByRole('button', { name: label, exact: true }), label, name, ready);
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

/** Modale d’ajout d’un onglet de la fiche. */
async function openAdd(page: Page, tab: RegExp, button: string, title: string): Promise<Locator> {
    await openFlat(page);
    await openTab(page, tab);
    return openDialog(page, button, title);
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
            .locator('.app-overlay--active .app-overlay__content')
            .filter({ has: page.getByRole('button', { name: 'Modifier', exact: true }) });
        const remove = menu.getByRole('button', { name: 'Supprimer', exact: true });
        await expect(remove).toBeVisible();
        await snap(page, 'immobilier--menu-lot');
        // le menu se referme au clic sur son entrée
        await remove.click();
        await expect(menu).toBeHidden();
        const confirm = page.getByRole('dialog', { name: 'Supprimer ce lot ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'immobilier--suppression-lot');
        await closeDialog(confirm);
    });

    test('fiche introuvable, recherche sans résultat', async ({ page }) => {
        await openDemo(page, `${LIST}/ASTZZZZ`, TITLE);
        await expect(page.getByText('Bien introuvable.')).toBeVisible();
        await snap(page, 'immobilier--fiche-introuvable');

        await openDemo(page, `${LIST}?q=zzz`, TITLE);
        await expect(page.getByText('Aucun bien ne correspond à cette recherche.')).toBeVisible();
        await snap(page, 'immobilier--recherche-vide');
    });

    test('nouvelle charge et nouveau lot : listes et calendrier', async ({ page }) => {
        const dialog = await openAdd(page, /^Charges/, 'Ajouter une charge', 'Nouvelle charge');
        await snapField(page, dialog, 'Type de charge', 'immobilier--modale-charge--liste-type');
        await snapField(page, dialog, 'Périodicité', 'immobilier--modale-charge--liste-periodicite');
        await snapField(page, dialog, 'Lot', 'immobilier--modale-charge--liste-lot');
        await snapTier(page, dialog, 'Fournisseur', 'immobilier--modale-charge--liste-fournisseur');
        await snapCalendar(page, dialog.getByRole('combobox', { name: /^Début/ }), 'immobilier--modale-charge--calendrier');
        await closeDialog(dialog);

        await openTab(page, /^Lots/);
        const unit = await openDialog(page, 'Ajouter un lot', 'Nouveau lot');
        await snapField(page, unit, 'Type de lot', 'immobilier--modale-lot--liste-type');
        await closeDialog(unit);
    });

    test('nouveau document : listes et calendrier', async ({ page }) => {
        const dialog = await openAdd(page, /^Documents/, 'Ajouter un document', 'Nouveau document');
        await snapField(page, dialog, 'Fichier', 'immobilier--modale-document--liste-fichier');
        await snapField(page, dialog, 'Type de document', 'immobilier--modale-document--liste-type');
        await snapCalendar(page, dialog.getByRole('combobox', { name: /^Date du document/ }), 'immobilier--modale-document--calendrier');
        await closeDialog(dialog);
    });

    test('nouveaux travaux : listes et calendrier', async ({ page }) => {
        const dialog = await openAdd(page, /^Travaux/, 'Ajouter des travaux', 'Nouveaux travaux');
        await snapField(page, dialog, 'Type de travaux', 'immobilier--modale-travaux--liste-type');
        await snapTier(page, dialog, 'Prestataire', 'immobilier--modale-travaux--liste-prestataire');
        await snapCalendar(page, dialog.getByRole('combobox', { name: /^Date/ }).first(), 'immobilier--modale-travaux--calendrier');
        await closeDialog(dialog);
    });

    test('nouveau bail : listes, calendrier et filtre des baux', async ({ page }) => {
        const dialog = await openAdd(page, /^Baux/, 'Ajouter un bail', 'Nouveau bail');
        await snapTier(page, dialog, 'Locataire', 'immobilier--modale-bail--liste-locataire');
        await snapField(page, dialog, 'Revenu récurrent', 'immobilier--modale-bail--liste-revenu');
        // « Statut » n’existe qu’en modification (voir les baux remplis)
        await snapCalendar(page, dialog.getByRole('combobox', { name: /^Début/ }), 'immobilier--modale-bail--calendrier');
        await closeDialog(dialog);

        const main = page.getByRole('main');
        await snapField(page, main, 'Statut', 'immobilier--fiche--baux--filtre-statut');
        await main.getByRole('combobox', { name: 'Statut', exact: true }).click();
        const statuses = page.getByRole('listbox', { name: 'Statut', exact: true });
        await statuses.getByRole('option', { name: 'Actif', exact: true }).click();
        await expect(statuses).toBeHidden();
        await expect(main.getByText('Aucun bail avec ce statut.')).toBeVisible();
        await snap(page, 'immobilier--fiche--baux--filtre-vide');
    });
});

/** Documents et baux : toujours vides dans la démo ; remplis par le jeu de données du banc (`routes/gestion-patrimoine.ts`). */
test.describe('Patrimoine — immobilier : documents et baux remplis', () => {
    test.use({ benchData: ['gestion-patrimoine-immobilier'] });

    /** Menu d’une ligne (celui qui propose « Modifier »), distinct d’une modale ouverte par-dessus. */
    function rowMenu(page: Page): Locator {
        return page
            .locator('.app-overlay--active .app-overlay__content')
            .filter({ has: page.getByRole('button', { name: 'Modifier', exact: true }) });
    }

    test('documents : liste, menu d’une ligne et retrait', async ({ page }) => {
        await openFlat(page);
        await openTab(page, /^Documents/);
        const main = page.getByRole('main');
        await expect(main.getByRole('button', { name: 'Ouvrir Plan du 3e étage' })).toBeVisible();
        await snap(page, 'immobilier--fiche--documents-remplis');

        // les lignes de ce tableau n’ont pas de nom accessible : repérées par leur bouton d’ouverture
        await main
            .getByRole('row')
            .filter({ has: page.getByRole('button', { name: 'Ouvrir Acte de vente', exact: true }) })
            .getByRole('button', { name: 'Plus d’actions' })
            .click();
        const menu = rowMenu(page);
        const unlink = menu.getByRole('button', { name: 'Délier', exact: true });
        await expect(unlink).toBeVisible();
        await snap(page, 'immobilier--menu-document');
        // le menu se referme au clic sur son entrée
        await unlink.click();
        await expect(menu).toBeHidden();
        const confirm = page.getByRole('dialog', { name: 'Délier ce document ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'immobilier--retrait-document');
        await closeDialog(confirm);
    });

    test('baux : liste, modification et filtre par statut', async ({ page }) => {
        await openFlat(page);
        await openTab(page, /^Baux/);
        const main = page.getByRole('main');
        const suspended = main.getByRole('row', { name: /^Croix-Rouge vaudoise/ });
        await expect(suspended).toBeVisible();
        await snap(page, 'immobilier--fiche--baux-remplis');

        await suspended.getByRole('button', { name: 'Plus d’actions' }).click();
        const menu = rowMenu(page);
        await menu.getByRole('button', { name: 'Modifier', exact: true }).click();
        await expect(menu).toBeHidden();
        const edit = page.getByRole('dialog', { name: 'Modifier le bail' });
        // locataire : nom du tiers, chargé à l’ouverture
        await expect(edit.getByRole('button', { name: 'Locataire', exact: true })).toContainText('Croix-Rouge vaudoise');
        await snapScrolled(page, 'immobilier--modale-bail-modification', { container: modalBody(edit) });
        await snapField(page, edit, 'Statut', 'immobilier--modale-bail-modification--liste-statut');
        await closeDialog(edit);

        // filtre « Terminé » : liste rechargée avec ce statut
        await main.getByRole('combobox', { name: 'Statut', exact: true }).click();
        const statuses = page.getByRole('listbox', { name: 'Statut', exact: true });
        await statuses.getByRole('option', { name: 'Terminé', exact: true }).click();
        await expect(statuses).toBeHidden();
        await expect(suspended).toBeHidden();
        await expect(main.getByRole('row', { name: /^Marie Dubois/ })).toBeVisible();
        await pageAtTop(page);
        await snap(page, 'immobilier--fiche--baux--termines');
    });
});
