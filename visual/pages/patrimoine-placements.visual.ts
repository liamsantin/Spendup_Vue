import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, scrollToStart, settle, snap, snapScrolled, test } from '../support/bench';

/**
 * Patrimoine › Placements (`/demo/patrimoine/placements/:accountPublicId?`) : compte titres ACCINV1 (NESN, CHSPI),
 * positions, journal des opérations et ses filtres, modales instrument, cours et opération.
 */

const LIST = '/patrimoine/placements';
const TITLE = 'Placements';

function modalBody(dialog: Locator): Locator {
    return dialog.locator('.app-modal-base__body').first();
}

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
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
                if (!el || el.closest('.v-overlay')) continue;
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

async function openPage(page: Page, path = LIST): Promise<void> {
    await openDemo(page, path, TITLE);
    await expect(page.getByRole('main').getByRole('button', { name: 'Mettre à jour le cours de NESN' })).toBeVisible();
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

async function openDialog(page: Page, button: string, title: string): Promise<Locator> {
    await page.getByRole('main').getByRole('button', { name: button, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    return dialog;
}

const OPERATION_MENU = '.operations-menu';

/** Ouvre le menu d’une opération et choisit une entrée (le menu se referme au clic sur l’entrée). */
async function chooseOperationAction(page: Page, item: string): Promise<void> {
    await page.getByRole('main').getByRole('button', { name: 'Actions sur l’opération NESN' }).click();
    const menu = page.locator(OPERATION_MENU);
    await expect(menu).toBeVisible();
    await menu.getByRole('button', { name: item, exact: true }).click();
    await expect(menu).toBeHidden();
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
    // Calendrier entièrement refermé : un second Échap envoyé trop tôt ne ferme pas toujours le filtre qui le contient.
    await expect(calendar).toBeHidden();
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
        await pageAtTop(page);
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
        await pageAtTop(page);
        await snapScrolled(page, 'placements--modale-operation-modification', { container: modalBody(edit) });
        await closeDialog(edit);

        await chooseOperationAction(page, 'Supprimer');
        const remove = page.getByRole('dialog', { name: 'Supprimer l’opération ?' });
        await expect(remove).toBeVisible();
        await pageAtTop(page);
        await snap(page, 'placements--suppression-operation');
        await closeDialog(remove);
    });

    test('instrument : devise, cours initial et sa date', async ({ page }) => {
        await openPage(page);
        const dialog = await openDialog(page, 'Nouvel instrument', 'Nouvel instrument');
        await snapList(
            page,
            dialog.getByRole('combobox', { name: 'Devise', exact: true }),
            'Devise',
            'placements--modale-instrument--liste-devise'
        );
        // la date du cours n’apparaît qu’une fois un cours initial saisi
        await dialog.getByRole('textbox', { name: 'Cours initial', exact: true }).fill('98.50');
        const date = dialog.getByRole('combobox', { name: /^Date du cours/ });
        await expect(date).toBeVisible();
        await snapCalendar(page, date, 'placements--modale-instrument--calendrier');
        await closeDialog(dialog);
    });

    test('calendriers : cours, opération, période', async ({ page }) => {
        await openPage(page);
        const price = await openDialog(page, 'Mettre à jour le cours de NESN', 'Cours de NESN');
        await snapCalendar(page, price.getByRole('combobox', { name: /^Date/ }), 'placements--modale-cours--calendrier');
        await closeDialog(price);

        await scrollToStart(page.getByRole('main').getByRole('button', { name: 'Nouvelle opération', exact: true }));
        const operation = await openDialog(page, 'Nouvelle opération', 'Nouvelle opération');
        await snapCalendar(page, operation.getByRole('combobox', { name: /^Date/ }), 'placements--modale-operation--calendrier');
        await closeDialog(operation);

        await page.getByRole('main').getByRole('button', { name: 'Période', exact: true }).click();
        await snapCalendar(page, page.getByRole('combobox', { name: 'Du', exact: true }), 'placements--filtre-periode--calendrier');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('combobox', { name: 'Du', exact: true })).toBeHidden();
    });
});
