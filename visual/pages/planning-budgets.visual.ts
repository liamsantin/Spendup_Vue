import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, settle, snap, snapScrolled, test, untilStill } from '../support/bench';

/** Zone « planning » : budgets (liste, fiche, modales). Démo : « Courses » (BDGFOOD) et « Sorties » (BDGFUN1). */

const RAIL_HIDDEN = '.su-body--ps > .ps__rail-y, .app-modal-base__body > .ps__rail-y { visibility: hidden !important; }';

/**
 * Ouvre une page de la démo et masque le rail perfect-scrollbar du corps de page et du corps des modales. Ce rail
 * n'apparaît qu'au survol (souris restée sur la page après un clic) et sa taille vient d'une géométrie recalculée à des
 * instants qui dépendent du minutage (AppPageBodyScroll saute une mise à jour pendant la précédente ; AppModalBase ne
 * recalcule qu'à l'ouverture et au défilement) : elle varie d'un passage à l'autre. Les rails toujours visibles (listes
 * AppSelect) restent comparés.
 */
async function openPage(page: Page, path: string, heading: string): Promise<void> {
    await openDemo(page, path, heading);
    await page.addStyleTag({ content: RAIL_HIDDEN });
}

/** Amène l'élément au milieu de la zone qui défile : même position à chaque passage, quel que soit l'état précédent. */
async function center(locator: Locator): Promise<void> {
    await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
}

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

/** Choisit une entrée d'un menu et attend sa fermeture : le clic referme le menu, comme dans l'application. */
async function chooseInMenu(item: Locator): Promise<void> {
    const content = item.locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " app-overlay__content ")][1]');
    await item.click();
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
 * Ouvre le calendrier d'un champ date, capture les jours (et les années), puis le referme. Ouverture par le focus suivi
 * d'un clic sur la racine du champ (activateur du menu) : la souris ne survole pas le champ.
 */
async function snapCalendar(page: Page, field: Locator, name: string, years = false): Promise<void> {
    await center(field);
    // Modale finie d'ouvrir (2026-12-18) : plein écran sous 960 px, elle est animée depuis le bouton qui l'ouvre (translation
    // et échelle) ; un calendrier ouvert pendant l'animation garde la position qu'avait le champ à cet instant (2 à 3 px à 768 px).
    await settle(page);
    await field.focus();
    await field
        .locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " kit-input ")][1]')
        .dispatchEvent('click');
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    const calendar = page.getByRole('dialog').filter({ has: page.locator('.app-calendar') });
    await expect(calendar.getByRole('button', { name: /^Sélectionner un mois, / })).toBeVisible();
    await snap(page, `${name}--calendrier`);
    if (years) {
        await calendar.getByRole('button', { name: /^Sélectionner une année, \d{4}$/ }).click();
        await expect(calendar.locator('.kit-calendar-years')).toBeVisible();
        await snap(page, `${name}--calendrier-annees`);
    }
    await page.keyboard.press('Escape');
    await expect(calendar).toBeHidden();
    await expect(field).toHaveAttribute('aria-expanded', 'false');
}

/* ── fin des aides communes ── */

function budgetRow(page: Page, name: string): Locator {
    return page
        .getByRole('main')
        .locator('.budget-row')
        .filter({ has: page.getByRole('button', { name, exact: true }) });
}

async function openList(page: Page): Promise<void> {
    await openPage(page, '/planning/budgets', 'Budgets');
    await expect(page.getByRole('main').getByRole('button', { name: 'Courses', exact: true })).toBeVisible();
}

async function openCreate(page: Page): Promise<Locator> {
    await openList(page);
    await page.getByRole('main').getByRole('button', { name: 'Ajouter' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouveau budget' });
    await expect(dialog).toBeVisible();
    return dialog;
}

async function openRowMenu(page: Page, name: string): Promise<Locator> {
    await budgetRow(page, name).getByRole('button', { name: 'Plus d’actions' }).click();
    const menu = page.locator('.budget-actions-menu');
    await expect(menu).toBeVisible();
    return menu;
}

test.describe('Planning — budgets', () => {
    test('liste @breakpoints', async ({ page }) => {
        await openList(page);
        await snapScrolled(page, 'budgets');
    });

    test('onglet vide et recherche sans résultat', async ({ page }) => {
        await openList(page);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'En pause', exact: true }).click();
        await expect(main.getByText('Aucun budget en pause.')).toBeVisible();
        await snap(page, 'budgets--onglet-en-pause--vide');
        await main.getByRole('button', { name: 'Tous', exact: true }).click();
        await expect(main.getByRole('button', { name: 'Sorties', exact: true })).toBeVisible();

        // Le champ reste dans la barre à toutes les largeurs (le bouton « Rechercher » mobile est toujours masqué).
        await main.getByRole('searchbox', { name: 'Rechercher un budget' }).fill('Vacances');
        await expect(main.getByText('Aucun budget ne correspond à ces filtres.')).toBeVisible();
        await snap(page, 'budgets--recherche--vide');
    });

    test('filtres', async ({ page }) => {
        await openList(page);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Filtrer' }).click();
        const filters = page.locator('.app-dropdown-filter');
        await expect(filters).toBeVisible();
        const periode = filters.getByRole('combobox', { name: 'Période' });
        await openSelect(page, periode);
        await snap(page, 'budgets--filtres--periode');
        await page.getByRole('option', { name: 'Hebdomadaire', exact: true }).click();
        await expect(periode).toHaveAttribute('aria-expanded', 'false');
        await snap(page, 'budgets--filtres');
        const categorie = filters.getByRole('combobox', { name: 'Catégorie' });
        await openSelect(page, categorie);
        await snap(page, 'budgets--filtres--categorie');
        await closeSelect(page, categorie);
        await page.keyboard.press('Escape');
        await expect(filters).toBeHidden();
        await expect(main.getByText('Aucun budget ne correspond à ces filtres.')).toBeVisible();
        await snap(page, 'budgets--filtre-applique--vide');
    });

    test('ligne : menu et suppression', async ({ page }) => {
        await openList(page);
        const menu = await openRowMenu(page, 'Sorties');
        await snap(page, 'budgets--menu-ligne');
        await chooseInMenu(menu.getByRole('button', { name: 'Supprimer', exact: true }));
        const confirm = page.getByRole('dialog', { name: 'Supprimer ce budget ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'budgets--suppression');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();
    });

    test('ligne : pause', async ({ page }) => {
        await openList(page);
        const menu = await openRowMenu(page, 'Sorties');
        await chooseInMenu(menu.getByRole('button', { name: 'Mettre en pause', exact: true }));
        await expect(budgetRow(page, 'Sorties')).toHaveClass(/is-paused/);
        await snapScrolled(page, 'budgets--ligne-en-pause');
        const paused = await openRowMenu(page, 'Sorties');
        await expect(paused.getByRole('button', { name: 'Réactiver', exact: true })).toBeVisible();
        await snap(page, 'budgets--menu-ligne--en-pause');
    });

    test('ligne : modification', async ({ page }) => {
        await openList(page);
        const menu = await openRowMenu(page, 'Sorties');
        await chooseInMenu(menu.getByRole('button', { name: 'Modifier', exact: true }));
        const edit = page.getByRole('dialog', { name: 'Modifier le budget' });
        await snapModal(page, edit, 'budgets--modification');
        // Plafond 200 → 50 : la ligne et la synthèse suivent.
        await edit.getByRole('spinbutton', { name: 'Montant limite *' }).fill('50');
        await edit.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(edit).toBeHidden();
        await expect(page.getByRole('main').locator('.budgets-overview')).toContainText('550.00 CHF');
        await expect(budgetRow(page, 'Sorties')).toContainText('50.00 CHF');
        await snapScrolled(page, 'budgets--apres-modification');
    });

    test('création : vide et erreurs @breakpoints', async ({ page }) => {
        const dialog = await openCreate(page);
        await snapModal(page, dialog, 'budgets--creation');
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.locator('.kit-messages__message').first()).toBeVisible();
        await snapModal(page, dialog, 'budgets--creation--erreurs');
    });

    test('création : enregistrement', async ({ page }) => {
        const dialog = await openCreate(page);
        await dialog.getByRole('textbox', { name: 'Nom *' }).fill('Loisirs');
        await dialog.getByRole('spinbutton', { name: 'Montant limite *' }).fill('300');
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog).toBeHidden();
        await expect(page.getByRole('main').getByRole('button', { name: 'Loisirs', exact: true })).toBeVisible();
        await snapScrolled(page, 'budgets--apres-creation');
    });

    for (const [title, combos] of [
        [
            'création : période et report',
            [
                ['Période', 'periode'],
                ['Report', 'report']
            ]
        ],
        [
            'création : catégorie et devise',
            [
                ['Catégorie', 'categorie'],
                ['Devise', 'devise']
            ]
        ]
    ] as const) {
        test(title, async ({ page }) => {
            const dialog = await openCreate(page);
            for (const [label, name] of combos) {
                const combo = dialog.getByRole('combobox', { name: label, exact: true });
                // Modale finie d'entrer, liste précédente finie de se fermer, champ immobile (2026-12-20 et 21) : cliqué
                // pendant l'animation, le champ défile d'une quantité variable (à 320 px, « Période » en haut de la modale
                // ou au milieu ; voir `untilStill`).
                await settle(page);
                await center(combo);
                await untilStill(combo);
                await openSelect(page, combo);
                await snap(page, `budgets--creation--${name}`);
                await closeSelect(page, combo);
            }
        });
    }

    test('création : calendrier', async ({ page }) => {
        const dialog = await openCreate(page);
        await snapCalendar(page, dialog.getByRole('combobox', { name: 'Début' }), 'budgets--creation--debut', true);
    });

    test('création : budget du foyer', async ({ page }) => {
        const dialog = await openCreate(page);
        const share = dialog.locator('.family-share-switch input[type="checkbox"]');
        await share.check();
        await expect(share).toBeChecked();
        await snapModal(page, dialog, 'budgets--creation--foyer');
    });

    test('création : nouvelle catégorie', async ({ page }) => {
        const dialog = await openCreate(page);
        // Catégorie absente : le bouton de création reprend le nom saisi, modale de catégorie par-dessus.
        const categorie = dialog.getByRole('combobox', { name: 'Catégorie', exact: true });
        await center(categorie);
        await openSelect(page, categorie);
        await categorie.fill('Jardin');
        const create = page.locator('.app-select__create');
        await expect(page.getByRole('option')).toHaveCount(0);
        await expect(create).toHaveText('Créer « Jardin »');
        await snap(page, 'budgets--creation--categorie-a-creer');
        await create.click();
        const category = page.getByRole('dialog', { name: 'Nouvelle catégorie' });
        await snapModal(page, category, 'budgets--creation--nouvelle-categorie');
    });

    test('envoi des budgets', async ({ page }) => {
        await openList(page);
        await page.getByRole('main').getByRole('button', { name: 'Envoyer à…' }).click();
        const dialog = page.getByRole('dialog', { name: 'Envoyer un modèle de budget' });
        await expect(dialog.getByText('Courses', { exact: true })).toBeVisible();
        await snapModal(page, dialog, 'budgets--envoi');
        const recipient = dialog.getByRole('combobox', { name: 'Destinataire' });
        await center(recipient);
        await openSelect(page, recipient);
        await snap(page, 'budgets--envoi--destinataire');
        await closeSelect(page, recipient);
    });

    test('fiche : informations', async ({ page }) => {
        await openPage(page, '/planning/budgets/BDGFOOD', 'Courses');
        await expect(page.getByRole('main').getByText('Période en cours')).toBeVisible();
        await snapScrolled(page, 'budget-fiche');
    });

    test('fiche : transactions', async ({ page }) => {
        await openPage(page, '/planning/budgets/BDGFOOD?tab=transactions', 'Courses');
        await expect(page.getByRole('main').getByRole('button', { name: 'Lier', exact: true })).toBeVisible();
        await snapScrolled(page, 'budget-fiche--transactions');
    });

    test('fiche : liaison de transactions', async ({ page }) => {
        await openPage(page, '/planning/budgets/BDGFOOD?tab=transactions', 'Courses');
        await page.getByRole('main').getByRole('button', { name: 'Lier', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Ajouter des transactions' });
        const row = dialog.locator('.budget-link-tx__row').first();
        await expect(row).toBeVisible();
        await snapModal(page, dialog, 'budget-fiche--liaison');
        await row.click();
        await expect(row).toHaveClass(/is-selected/);
        await snapModal(page, dialog, 'budget-fiche--liaison--selection');
    });

    test('fiche : transactions, sélection, déliaison et ajout', async ({ page }) => {
        await openPage(page, '/planning/budgets/BDGFOOD?tab=transactions', 'Courses');
        const main = page.getByRole('main');
        const select = main.getByRole('checkbox', { name: /^Sélectionner / }).first();
        await select.check();
        await expect(select).toBeChecked();
        await snap(page, 'budget-fiche--transactions--selection');

        await main.getByRole('button', { name: 'Délier', exact: true }).click();
        const confirm = page.getByRole('dialog', { name: /^Délier 1 transaction/ });
        await expect(confirm).toBeVisible();
        await snap(page, 'budget-fiche--transactions--deliaison');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();

        await main.getByRole('button', { name: 'Ajouter', exact: true }).click();
        const create = page.getByRole('dialog', { name: 'Nouvelle transaction' });
        await snapModal(page, create, 'budget-fiche--transactions--ajout');
    });

    test('liste vide', async ({ page }) => {
        await openList(page);
        for (const name of ['Sorties', 'Courses']) {
            const menu = await openRowMenu(page, name);
            await chooseInMenu(menu.getByRole('button', { name: 'Supprimer', exact: true }));
            const confirm = page.getByRole('dialog', { name: 'Supprimer ce budget ?' });
            await confirm.getByRole('button', { name: 'Supprimer', exact: true }).click();
            await expect(confirm).toBeHidden();
            await expect(budgetRow(page, name)).toHaveCount(0);
        }
        await expect(page.getByRole('main').getByText('Aucun budget pour l’instant. Créez une première enveloppe.')).toBeVisible();
        await snapScrolled(page, 'budgets--vide');
    });

    test('fiche introuvable', async ({ page }) => {
        await openPage(page, '/planning/budgets/BDGNONE', 'Budgets');
        await expect(page.getByRole('main').getByText('Budget introuvable.')).toBeVisible();
        await snap(page, 'budget-fiche--introuvable');
    });
});
