import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap, snapScrolled, test } from '../support/bench';

/**
 * Gestion › Règles (`/demo/gestion/regles`, verrouillée dans la démo, ouverte par le banc).
 * La démo part sans règle : état vide, puis règles créées par le formulaire (écritures gardées par la démo).
 * L’application aux transactions existantes est simulée par le banc (`routes/gestion-patrimoine.ts`).
 */

const PATH = '/gestion/regles';
const TITLE = 'Règles';

async function openPage(page: Page, query = ''): Promise<void> {
    await openDemo(page, `${PATH}${query}`, TITLE);
}

type RouterHost = Element & { __vue_app__?: { config: { globalProperties: { $router?: { push(to: string): Promise<unknown> } } } } };

/** Navigation interne (sans rechargement) par le routeur de l’application. */
async function routerPush(page: Page, to: string): Promise<void> {
    await page.evaluate(async (target) => {
        const router = (document.querySelector('#app') as RouterHost | null)?.__vue_app__?.config.globalProperties.$router;
        if (!router) throw new Error('Routeur de l’application introuvable.');
        await router.push(target);
    }, to);
}

function modalBody(dialog: Locator): Locator {
    return dialog.locator('.app-modal-base__body').first();
}

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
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
    await page.getByRole('main').getByRole('button', { name: 'Ajouter', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouvelle règle' });
    await expect(dialog).toBeVisible();
    return dialog;
}

async function choose(page: Page, dialog: Locator, label: string, option: string): Promise<void> {
    await dialog.getByRole('combobox', { name: label, exact: true }).click();
    await page.getByRole('listbox', { name: label, exact: true }).getByRole('option', { name: option, exact: true }).click();
    await expect(page.getByRole('listbox', { name: label, exact: true })).toBeHidden();
}

/** Deux règles : une active avec priorité, une désactivée avec sens et bornes de montant. */
async function createRules(page: Page): Promise<void> {
    let dialog = await openCreate(page);
    await dialog.getByLabel(/^Le libellé contient/).fill('MIGROS');
    await choose(page, dialog, 'Catégorie', '↳ Supermarché');
    await dialog.getByLabel(/^Nom de la règle/).fill('Courses Migros');
    await dialog.getByLabel(/^Priorité/).fill('10');
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.rule-row')).toHaveCount(1);

    dialog = await openCreate(page);
    await dialog.getByLabel(/^Le libellé contient/).fill('Régie du Lac');
    await choose(page, dialog, 'Sur', 'Dépenses');
    await dialog.getByLabel(/^Montant minimal/).fill('1000');
    await dialog.getByLabel(/^Montant maximal/).fill('2500');
    await choose(page, dialog, 'Catégorie', '↳ Loyer');
    await dialog.getByLabel(/^Nom de la règle/).fill('Loyer');
    await dialog.getByRole('checkbox', { name: 'Règle active' }).uncheck();
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.rule-row')).toHaveCount(2);
}

test.describe('Gestion — règles', () => {
    test('liste vide', async ({ page }) => {
        await openPage(page);
        await expect(page.getByText('Aucune règle pour l’instant.', { exact: false })).toBeVisible();
        await snap(page, 'regles--vide');
    });

    test('recherche sans résultat', async ({ page }) => {
        await openPage(page, '?q=zzz');
        await expect(page.getByText('Aucune règle ne correspond à cette recherche.')).toBeVisible();
        await snap(page, 'regles--recherche-vide');
    });

    test('modale de création', async ({ page }) => {
        await openPage(page);
        const dialog = await openCreate(page);
        await snapScrolled(page, 'regles--modale-creation', { container: modalBody(dialog) });
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le nom est obligatoire.')).toBeVisible();
        await snapScrolled(page, 'regles--modale-creation--erreurs', { container: modalBody(dialog) });
        await closeDialog(dialog);
    });

    test('modale de création — listes', async ({ page }) => {
        await openPage(page);
        const dialog = await openCreate(page);
        await snapList(page, dialog.getByRole('combobox', { name: 'Sur', exact: true }), 'Sur', 'regles--modale-creation--liste-sens');
        await snapList(
            page,
            dialog.getByRole('combobox', { name: 'Catégorie', exact: true }),
            'Catégorie',
            'regles--modale-creation--liste-categorie'
        );
        await snapList(
            page,
            dialog.getByRole('button', { name: 'Tier', exact: true }),
            'Tier',
            'regles--modale-creation--liste-tier',
            page.getByRole('option', { name: /^Régie du Lac/ })
        );
        await snapList(
            page,
            dialog.getByRole('combobox', { name: 'Nature fiscale', exact: true }),
            'Nature fiscale',
            'regles--modale-creation--liste-nature-fiscale'
        );
        await closeDialog(dialog);
    });

    test('liste remplie, modification et suppression', async ({ page }) => {
        await openPage(page);
        await createRules(page);
        await snapScrolled(page, 'regles--liste');

        const migros = page.locator('.rule-row').filter({ hasText: 'Courses Migros' });
        await migros.getByRole('button', { name: 'Modifier' }).click();
        const edit = page.getByRole('dialog', { name: 'Modifier la règle' });
        await expect(edit).toBeVisible();
        await snapScrolled(page, 'regles--modale-modification', { container: modalBody(edit) });
        await closeDialog(edit);

        await migros.getByRole('button', { name: 'Supprimer' }).click();
        const confirm = page.getByRole('dialog', { name: 'Supprimer cette règle ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'regles--suppression');
        await closeDialog(confirm);

        await migros.getByRole('button', { name: 'Envoyer à…' }).click();
        const send = page.getByRole('dialog', { name: 'Envoyer des règles de catégorisation' });
        await expect(send).toBeVisible();
        await snapScrolled(page, 'regles--modale-envoi', { container: modalBody(send) });
        await closeDialog(send);
    });

    test('application aux transactions existantes', async ({ page }) => {
        await openPage(page);
        await createRules(page);
        // « Appliquer » reste désactivé après la création et ne s’active qu’une fois la page remontée (voir le rapport) :
        // aller-retour interne par le routeur, un rechargement viderait la démo
        await routerPush(page, '/demo/gestion/tags');
        await expect(page.getByRole('heading', { level: 1, name: 'Tags' })).toBeVisible();
        await routerPush(page, `/demo${PATH}`);
        await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
        await expect(page.locator('.rule-row')).toHaveCount(2);

        const apply = page.getByRole('main').getByRole('button', { name: 'Appliquer', exact: true });
        await expect(apply).toBeEnabled();
        await apply.click();
        const dialog = page.getByRole('dialog', { name: 'Appliquer les règles aux transactions existantes' });
        await expect(dialog.getByText('6 transactions reconnues. 3 à modifier.')).toBeVisible();
        await snapScrolled(page, 'regles--application', { container: modalBody(dialog) });
        await closeDialog(dialog);
    });

    test('application d’une seule règle', async ({ page }) => {
        await openPage(page);
        await createRules(page);
        const migros = page.locator('.rule-row').filter({ hasText: 'Courses Migros' });
        await migros.getByRole('button', { name: 'Appliquer aux transactions existantes' }).click();
        const dialog = page.getByRole('dialog', { name: 'Appliquer « Courses Migros »' });
        await expect(dialog.getByText('6 transactions reconnues. 3 à modifier.')).toBeVisible();
        await snap(page, 'regles--application-une-regle');

        // le repas rangé en Sorties n’est remplacé que sur demande
        await dialog.getByRole('checkbox', { name: /^Remplacer aussi/ }).check();
        await expect(dialog.getByText('6 transactions reconnues. 4 à modifier.')).toBeVisible();
        await snap(page, 'regles--application-une-regle--remplacer');

        await dialog.getByRole('button', { name: 'Modifier 4 transactions' }).click();
        await expect(dialog.getByText('4 transactions modifiées.')).toBeVisible();
        await snap(page, 'regles--application-une-regle--terminee');
    });
});
