import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, settle, snap, snapScrolled, test } from '../support/bench';

/**
 * Patrimoine › Dettes : passifs (`/demo/patrimoine/dettes/:publicId?`, hypothèque LIAHYPO, leasing LIALEAS),
 * prêts (`/dettes/prets/:publicId?`, LOANMAR) et dettes entre personnes (`/dettes/amis/:publicId?`, SHDMARC avec un
 * remboursement déclaré par marc) : listes, filtres, menus, modales, fiches.
 */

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

async function openShared(page: Page): Promise<void> {
    await openDemo(page, `${DEBTS}/amis/SHDMARC`, 'Dette : Restaurant');
    await expect(page.getByRole('region', { name: 'Échanges' })).toBeVisible();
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
        // Bug de l'application relevé tel quel (2026-12-17) : à 768 px, menu latéral ouvert, la ligne de la carte n'a pas la
        // place ; le bouton du nom (« marc ») tombe à 0 px de large et « À rembourser » chevauche la date. On attend donc la
        // carte, visible à toutes les largeurs.
        await expect(page.getByRole('article').filter({ has: page.getByRole('button', { name: 'marc', exact: true }) })).toBeVisible();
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

    test('passifs : suppression depuis une carte, filtre par type', async ({ page }) => {
        await openDemo(page, DEBTS, TITLE);
        const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Hypothèque Lausanne' }) });
        await card.getByRole('button', { name: 'Plus d’actions' }).click();
        const menu = page.locator('.liability-actions-menu');
        await expect(menu).toBeVisible();
        // le menu se referme au clic sur son entrée
        await menu.getByRole('button', { name: 'Supprimer', exact: true }).click();
        await expect(menu).toBeHidden();
        const confirm = page.getByRole('dialog', { name: 'Supprimer ce passif ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'dettes--suppression');
        await closeDialog(confirm);

        await page.getByRole('main').getByRole('button', { name: 'Filtres', exact: true }).click();
        const type = page.getByRole('combobox', { name: 'Type', exact: true });
        await snapList(page, type, 'Type', 'dettes--filtres--liste-type');
        await page.keyboard.press('Escape');
        await expect(type).toBeHidden();
    });

    test('passifs : recherche sans résultat', async ({ page }) => {
        await openDemo(page, `${DEBTS}?q=zzz`, TITLE);
        await expect(page.getByText('Aucun passif ne correspond à ces filtres.')).toBeVisible();
        await snap(page, 'dettes--recherche-vide');
    });

    test('passifs : listes et calendrier du formulaire', async ({ page }) => {
        await openDemo(page, DEBTS, TITLE);
        const dialog = await openDialog(page, 'Ajouter', 'Nouveau passif');
        await snapField(page, dialog, 'Actif financé', 'dettes--modale-creation--liste-actif');
        await snapField(page, dialog, 'Mensualité', 'dettes--modale-creation--liste-mensualite');
        await snapCalendar(page, dialog.getByRole('combobox', { name: /^Début/ }), 'dettes--modale-creation--calendrier');
        await closeDialog(dialog);
    });

    test('fiches introuvables', async ({ page }) => {
        for (const [path, message, name] of [
            [`${DEBTS}/LIAZZZZ`, 'Passif introuvable.', 'dettes--fiche-introuvable'],
            [`${DEBTS}/prets/LOANZZZ`, 'Prêt introuvable.', 'dettes-prets--fiche-introuvable'],
            [`${DEBTS}/amis/SHDZZZZ`, 'Dette introuvable.', 'dettes-amis--fiche-introuvable']
        ] as const) {
            await openDemo(page, path, TITLE);
            await expect(page.getByText(message, { exact: true })).toBeVisible();
            await snap(page, name);
        }
    });

    test('prêts : menu d’une carte, suppression et filtres', async ({ page }) => {
        await openDemo(page, `${DEBTS}/prets`, TITLE);
        await page.locator('[data-personal-loan-id="LOANMAR"]').getByRole('button', { name: 'Plus d’actions' }).click();
        const menu = page.locator('.loan-actions-menu');
        await expect(menu).toBeVisible();
        await snap(page, 'dettes-prets--carte-menu');
        await menu.getByRole('button', { name: 'Supprimer', exact: true }).click();
        await expect(menu).toBeHidden();
        const confirm = page.getByRole('dialog', { name: 'Supprimer ce prêt ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'dettes-prets--suppression');
        await closeDialog(confirm);

        await page.getByRole('main').getByRole('button', { name: 'Filtres', exact: true }).click();
        const direction = page.getByRole('combobox', { name: 'Sens', exact: true });
        await snapList(page, direction, 'Sens', 'dettes-prets--filtres--liste-sens');
        await page.keyboard.press('Escape');
        await expect(direction).toBeHidden();
    });

    test('prêts : listes et calendrier du formulaire', async ({ page }) => {
        await openDemo(page, `${DEBTS}/prets`, TITLE);
        const dialog = await openDialog(page, 'Ajouter', 'Nouveau prêt');
        await snapField(page, dialog, 'Sens', 'dettes-prets--modale-creation--liste-sens');
        await snapList(
            page,
            dialog.getByRole('button', { name: 'Contrepartie', exact: true }),
            'Contrepartie',
            'dettes-prets--modale-creation--liste-contrepartie',
            page.getByRole('option', { name: /^Marie Dubois/ })
        );
        await snapCalendar(page, dialog.getByRole('combobox', { name: /^Début/ }), 'dettes-prets--modale-creation--calendrier');
        await closeDialog(dialog);
    });

    test('entre personnes : menu d’une ligne, calendrier du remboursement', async ({ page }) => {
        await openDemo(page, `${DEBTS}/amis`, TITLE);
        await page.locator('[data-shared-debt-id="SHDMARC"]').getByRole('button', { name: 'Plus d’actions' }).click();
        const menu = page.locator('.shared-debt-menu');
        await expect(menu).toBeVisible();
        await snap(page, 'dettes-amis--menu-ligne');
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();

        await openShared(page);
        const repay = await openDialog(page, 'Rembourser', 'Enregistrer un remboursement');
        await snapCalendar(page, repay.getByRole('combobox', { name: /^Date/ }), 'dettes-amis--modale-remboursement--calendrier');
        await closeDialog(repay);
    });

    test('entre personnes : listes et calendrier du formulaire', async ({ page }) => {
        await openDemo(page, `${DEBTS}/amis`, TITLE);
        const dialog = await openDialog(page, 'Nouvelle dette', 'Nouvelle dette');
        await snapField(page, dialog, 'Débiteur', 'dettes-amis--modale-creation--liste-debiteur');
        await snapField(page, dialog, 'Dépense liée', 'dettes-amis--modale-creation--liste-depense');
        await snapCalendar(page, dialog.getByRole('combobox', { name: /^Échéance/ }), 'dettes-amis--modale-creation--calendrier');
        await closeDialog(dialog);
    });
});
