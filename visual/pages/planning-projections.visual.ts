import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap, snapScrolled, test } from '../support/bench';

/**
 * Zone « planning » : projections de solde. Démo : « Si mon contrat s’arrête » (PRJCTR1, solde repris des comptes)
 * et « Avec un nouveau loyer » (PRJLOY1, solde saisi).
 */

/**
 * Ouvre une page de la démo et masque les rails perfect-scrollbar : leur affichage dépend d'un minuteur d'une seconde
 * (classe `ps--scrolling-y`) et leur taille d'une géométrie recalculée au seul défilement, donc d'un passage à l'autre.
 */
async function openPage(page: Page, path: string, heading: string): Promise<void> {
    await openDemo(page, path, heading);
    await page.addStyleTag({ content: '.ps__rail-x, .ps__rail-y { visibility: hidden !important; }' });
}

/** Amène l'élément au milieu de la zone qui défile : même position à chaque passage, quel que soit l'état précédent. */
async function center(locator: Locator): Promise<void> {
    await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
}

const DETAIL = '/planning/projections/PRJCTR1';
const NAME = 'Si mon contrat s’arrête';

/* ── Aides communes aux scénarios « planning » ── */

/** Ouvre une liste déroulante `AppSelect` et attend ses options. */
async function openSelect(page: Page, combo: Locator): Promise<void> {
    await combo.click();
    await expect(combo).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('option').first()).toBeVisible();
}

/** Referme la liste ouverte (Échap) sans toucher à la modale. */
async function closeSelect(page: Page, combo: Locator): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(combo).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('listbox')).toBeHidden();
}

/**
 * Choisit une entrée d'un menu Vuetify et attend sa fermeture. Horloge figée du banc : Vue n'exécute que le premier
 * gestionnaire du clic, le menu resterait ouvert ; le clic est rejoué sur le contenu du menu (sans effet sinon).
 */
async function chooseInMenu(item: Locator): Promise<void> {
    const content = item.locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " v-overlay__content ")][1]');
    const handle = await content.elementHandle();
    await item.click();
    await handle?.evaluate((el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await expect(content).toBeHidden();
}

/** Capture d'une modale : écran visible, ou défilement de son corps quand il dépasse. */
async function snapModal(page: Page, dialog: Locator, name: string): Promise<void> {
    await expect(dialog).toBeVisible();
    const body = dialog.locator('.app-modal-base__body').first();
    const scrolls = (await body.count()) > 0 && (await body.evaluate((el) => el.scrollHeight > el.clientHeight + 1));
    if (scrolls) await snapScrolled(page, name, { container: body });
    else await snap(page, name);
}

/**
 * Ouvre le calendrier d'un champ date, capture les jours (et les années), puis le referme. Horloge figée du banc :
 * le clic sur le champ n'atteint pas l'activateur du menu, d'où le focus suivi d'un clic sur la racine du champ.
 */
async function snapCalendar(page: Page, field: Locator, name: string, years = false): Promise<void> {
    await center(field);
    await field.focus();
    await field.locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " v-input ")][1]').dispatchEvent('click');
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    const calendar = page.getByRole('dialog').filter({ has: page.locator('.v-date-picker') });
    await expect(calendar.getByRole('button', { name: /^Sélectionner un mois, / })).toBeVisible();
    await snap(page, `${name}--calendrier`);
    if (years) {
        await calendar.getByRole('button', { name: /^Sélectionner une année, \d{4}$/ }).click();
        await expect(calendar.locator('.v-date-picker-years')).toBeVisible();
        await snap(page, `${name}--calendrier-annees`);
    }
    await page.keyboard.press('Escape');
    await expect(calendar).toBeHidden();
    await expect(field).toHaveAttribute('aria-expanded', 'false');
}

/* ── fin des aides communes ── */

async function openCreate(page: Page): Promise<Locator> {
    await openPage(page, '/planning/projections', 'Projections');
    await page.getByRole('main').getByRole('button', { name: 'Nouvelle projection' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouvelle projection' });
    await expect(dialog).toBeVisible();
    return dialog;
}

async function openDetail(page: Page): Promise<void> {
    await openPage(page, DETAIL, NAME);
    await expect(page.getByRole('main').locator('.pj-chart')).toBeVisible();
}

/** Mise en page étroite : la fiche est coupée en deux parties (Résultat / Lignes) affichées une à la fois. */
async function showPart(page: Page, part: 'Résultat' | 'Lignes'): Promise<void> {
    const button = page
        .getByRole('main')
        .getByRole('navigation', { name: 'Parties de la projection' })
        .getByRole('button', { name: part, exact: true });
    if (!(await button.isVisible())) return;
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
}

test.describe('Planning — projections', () => {
    test('liste', async ({ page }) => {
        await openPage(page, '/planning/projections', 'Projections');
        await expect(page.getByRole('main').getByRole('button', { name: 'Avec un nouveau loyer' })).toBeVisible();
        await snapScrolled(page, 'projections');
    });

    test('création : étape 1 et erreurs', async ({ page }) => {
        const dialog = await openCreate(page);
        await snapModal(page, dialog, 'projections--creation');
        await dialog.getByRole('button', { name: 'Suivant' }).click();
        await expect(dialog.locator('.v-messages__message, [role="alert"]').first()).toBeVisible();
        await snapModal(page, dialog, 'projections--creation--erreurs');
    });

    test('création : devise et calendrier', async ({ page }) => {
        const dialog = await openCreate(page);
        const currency = dialog.locator('#pj-create-currency');
        await center(currency);
        await openSelect(page, currency);
        await snap(page, 'projections--creation--devise');
        await closeSelect(page, currency);
        // Le champ date n'a pas de nom accessible (aria-label non transmis au champ) : repéré par son rôle de déclencheur.
        await snapCalendar(page, dialog.locator('input[aria-haspopup="dialog"]'), 'projections--creation--depart', true);
    });

    test('création : étape 2 et projection créée', async ({ page }) => {
        const dialog = await openCreate(page);
        await dialog.getByRole('textbox', { name: /^Nom/ }).fill('Congé sabbatique');
        await dialog.getByRole('button', { name: 'Suivant' }).click();
        await expect(dialog.getByText('Étape 2 sur 2 : solde de départ')).toBeVisible();
        await snapModal(page, dialog, 'projections--creation--etape-2');
        await dialog.getByRole('button', { name: 'Créer la projection' }).click();
        await expect(dialog).toBeHidden();
        await expect(page.getByRole('heading', { level: 1, name: 'Congé sabbatique' })).toBeVisible();
        await snapScrolled(page, 'projections--creee');
    });

    test('fiche @breakpoints', async ({ page }) => {
        await openDetail(page);
        const main = page.getByRole('main');
        await snapScrolled(page, 'projection-fiche');
        // Onglets Résultat / Lignes : affichés seulement en mise en page étroite.
        const lines = main.getByRole('navigation', { name: 'Parties de la projection' }).getByRole('button', { name: 'Lignes' });
        if (await lines.isVisible()) {
            await lines.click();
            await expect(lines).toHaveAttribute('aria-pressed', 'true');
            await snapScrolled(page, 'projection-fiche--lignes');
        }
    });

    test('fiche : menu, suppression et modification', async ({ page }) => {
        await openDetail(page);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Plus d’actions' }).click();
        const menu = page.locator('.v-overlay__content .su-menu');
        await expect(menu.getByRole('button', { name: 'Dupliquer' })).toBeVisible();
        await snap(page, 'projection-fiche--menu');
        await chooseInMenu(menu.getByRole('button', { name: 'Supprimer', exact: true }));
        const confirm = page.getByRole('dialog', { name: 'Supprimer la projection ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'projection-fiche--suppression');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();

        await main.getByRole('button', { name: 'Modifier', exact: true }).click();
        const edit = page.getByRole('dialog', { name: 'Modifier la projection' });
        await snapModal(page, edit, 'projection-fiche--modification');
    });

    test('fiche : nouvelle ligne', async ({ page }) => {
        await openDetail(page);
        await showPart(page, 'Lignes');
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Ajouter une ligne' }).click();
        const add = page.getByRole('dialog', { name: 'Nouvelle ligne' });
        await snapModal(page, add, 'projection-fiche--ligne');
        await add.getByRole('button', { name: 'Ajouter une ligne' }).click();
        await expect(add.locator('.v-messages__message, [role="alert"]').first()).toBeVisible();
        await snapModal(page, add, 'projection-fiche--ligne--erreurs');
        const recurrence = add.locator('#pj-line-recurrence');
        await openSelect(page, recurrence);
        await snap(page, 'projection-fiche--ligne--frequence');
        await closeSelect(page, recurrence);
    });

    test('fiche : suppression et désactivation d’une ligne', async ({ page }) => {
        await openDetail(page);
        await showPart(page, 'Lignes');
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Supprimer 13e salaire' }).click();
        const confirm = page.getByRole('dialog', { name: 'Supprimer la ligne ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'projection-fiche--ligne-suppression');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();

        const toggle = main.getByLabel('13e salaire comptée dans la projection');
        await toggle.uncheck();
        await expect(main.getByText('désactivée', { exact: true })).toBeVisible();
        await center(toggle);
        await snap(page, 'projection-fiche--ligne-desactivee');
    });

    test('fiche : import, solde de départ, graphique et mois', async ({ page }) => {
        await openDetail(page);
        await showPart(page, 'Lignes');
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Importer depuis mes récurrences' }).click();
        const imported = page.getByRole('dialog', { name: 'Importer depuis mes récurrences' });
        await snapModal(page, imported, 'projection-fiche--import');
        await imported.getByRole('button', { name: 'Fermer' }).click();
        await expect(imported).toBeHidden();
        await showPart(page, 'Résultat');

        await main.locator('[data-test="capture-open"]').click();
        const capture = page.getByRole('dialog', { name: 'Reprendre le solde actuel' });
        await snapModal(page, capture, 'projection-fiche--solde');
        await capture.getByRole('button', { name: 'Fermer' }).click();
        await expect(capture).toBeHidden();

        const chart = main.locator('.pj-chart svg').first();
        await center(chart);
        await chart.hover();
        await expect(main.locator('.pj-chart__tip')).toBeVisible();
        await snap(page, 'projection-fiche--graphique-survol');
        await page.mouse.move(0, 0);
        await expect(main.locator('.pj-chart__tip')).toBeHidden();

        const month = main.locator('.pj-table button[aria-expanded]').first();
        await center(month);
        await month.click();
        await expect(month).toHaveAttribute('aria-expanded', 'true');
        await snap(page, 'projection-fiche--mois-ouvert');
    });

    test('fiche introuvable', async ({ page }) => {
        await openPage(page, '/planning/projections/PRJNONE', 'Projection');
        await expect(page.getByRole('main').getByText('Cette projection n’existe pas ou plus.')).toBeVisible();
        await snap(page, 'projection-fiche--introuvable');
    });
});
