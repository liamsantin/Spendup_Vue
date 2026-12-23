import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, settle, snap, snapScrolled, test } from '../support/bench';

/** Zone « planning » : objectifs d'épargne (liste, fiche, modales). Démo : « Vacances d’été » (GOALVAC). */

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

function goalCard(page: Page, name: string): Locator {
    return page
        .getByRole('main')
        .locator('.goal-card')
        .filter({ has: page.getByRole('button', { name, exact: true }) });
}

async function openList(page: Page): Promise<void> {
    await openPage(page, '/planning/objectifs', 'Objectifs d’épargne');
    await expect(page.getByRole('main').getByRole('button', { name: 'Vacances d’été', exact: true })).toBeVisible();
}

async function openCreate(page: Page): Promise<Locator> {
    await openList(page);
    await page.getByRole('main').getByRole('button', { name: 'Ajouter' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouvel objectif' });
    await expect(dialog).toBeVisible();
    return dialog;
}

async function openCardMenu(page: Page): Promise<Locator> {
    await goalCard(page, 'Vacances d’été').getByRole('button', { name: 'Plus d’actions' }).click();
    const menu = page.locator('.goal-actions-menu');
    await expect(menu).toBeVisible();
    return menu;
}

test.describe('Planning — objectifs', () => {
    test('liste', async ({ page }) => {
        await openList(page);
        await snapScrolled(page, 'objectifs');
    });

    test('onglet vide, recherche et filtre', async ({ page }) => {
        await openList(page);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Atteints', exact: true }).click();
        await expect(main.getByText('Aucun objectif atteint.')).toBeVisible();
        await snap(page, 'objectifs--onglet-atteints--vide');
        await main.getByRole('button', { name: 'Tous', exact: true }).click();
        await expect(main.getByRole('button', { name: 'Vacances d’été', exact: true })).toBeVisible();

        // Le champ reste dans la barre à toutes les largeurs (le bouton « Rechercher » mobile est toujours masqué).
        const search = main.getByRole('searchbox', { name: 'Rechercher un objectif' });
        await search.fill('Voiture');
        await expect(main.getByText('Aucun objectif ne correspond à ces filtres.')).toBeVisible();
        await snap(page, 'objectifs--recherche--vide');
        await search.fill('');

        await main.getByRole('button', { name: 'Filtrer' }).click();
        const account = page.locator('.app-dropdown-filter').getByRole('combobox', { name: 'Compte' });
        await openSelect(page, account);
        await snap(page, 'objectifs--filtres--compte');
        await closeSelect(page, account);
    });

    test('carte : menu et suppression', async ({ page }) => {
        await openList(page);
        const menu = await openCardMenu(page);
        await snap(page, 'objectifs--menu-carte');
        await chooseInMenu(menu.getByRole('button', { name: 'Supprimer', exact: true }));
        const confirm = page.getByRole('dialog', { name: 'Supprimer cet objectif ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'objectifs--suppression');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();
    });

    test('carte : envoi', async ({ page }) => {
        await openList(page);
        const menu = await openCardMenu(page);
        await chooseInMenu(menu.getByRole('button', { name: 'Envoyer à…', exact: true }));
        const send = page.getByRole('dialog', { name: 'Proposer un objectif d’épargne' });
        await expect(send.getByText('Vacances d’été').first()).toBeVisible();
        await snapModal(page, send, 'objectifs--envoi');
    });

    test('carte : modification et abandon', async ({ page }) => {
        await openList(page);
        const menu = await openCardMenu(page);
        await chooseInMenu(menu.getByRole('button', { name: 'Modifier', exact: true }));
        // La modale de modification porte le nom de l'objectif.
        const dialog = page.getByRole('dialog', { name: 'Vacances d’été' });
        await snapModal(page, dialog, 'objectifs--modification');
        const abandon = dialog.locator('#savings-goal-form-abandon');
        await abandon.check();
        await expect(abandon).toBeChecked();
        await snapModal(page, dialog, 'objectifs--modification--abandon');
    });

    test('création : vide et erreurs', async ({ page }) => {
        const dialog = await openCreate(page);
        await snapModal(page, dialog, 'objectifs--creation');
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.locator('.kit-messages__message, .text-error').first()).toBeVisible();
        await snapModal(page, dialog, 'objectifs--creation--erreurs');
    });

    test('création : enregistrement', async ({ page }) => {
        const dialog = await openCreate(page);
        await dialog.getByRole('textbox', { name: /^Nom/ }).fill('Voiture');
        await dialog.getByRole('spinbutton', { name: /^Montant cible/ }).fill('12000');
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog).toBeHidden();
        await expect(page.getByRole('main').getByRole('button', { name: 'Voiture', exact: true })).toBeVisible();
        await snapScrolled(page, 'objectifs--apres-creation');
    });

    test('création : foyer et listes', async ({ page }) => {
        const dialog = await openCreate(page);
        const share = dialog.locator('.family-share-switch input[type="checkbox"]');
        await share.check();
        await expect(share).toBeChecked();
        await snapModal(page, dialog, 'objectifs--creation--foyer');
        await share.uncheck();
        await expect(share).not.toBeChecked();
        for (const [label, name] of [
            ['Compte lié', 'compte'],
            ['Devise', 'devise']
        ] as const) {
            const combo = dialog.getByRole('combobox', { name: label, exact: true });
            await center(combo);
            await openSelect(page, combo);
            await snap(page, `objectifs--creation--${name}`);
            await closeSelect(page, combo);
        }
    });

    test('création : calendrier', async ({ page }) => {
        const dialog = await openCreate(page);
        await snapCalendar(page, dialog.getByRole('combobox', { name: 'Échéance' }), 'objectifs--creation--echeance', true);
    });

    test('fiche : informations', async ({ page }) => {
        await openPage(page, '/planning/objectifs/GOALVAC', 'Vacances d’été');
        await expect(page.getByRole('main').getByText('Épargné', { exact: true })).toBeVisible();
        await snapScrolled(page, 'objectif-fiche');
    });

    test('fiche : projection', async ({ page }) => {
        await openPage(page, '/planning/objectifs/GOALVAC?tab=projection', 'Vacances d’été');
        const main = page.getByRole('main');
        await expect(main.locator('.sg-proj__figs')).toBeVisible();
        await snapScrolled(page, 'objectif-fiche--projection');
        const years = main.locator('#sg-proj-years');
        await center(years);
        await openSelect(page, years);
        await snap(page, 'objectif-fiche--projection--horizon');
        await closeSelect(page, years);
    });

    test('fiche : projection, données et erreur', async ({ page }) => {
        await openPage(page, '/planning/objectifs/GOALVAC?tab=projection', 'Vacances d’été');
        const main = page.getByRole('main');
        const data = main.locator('.app-chart-data');
        await data.locator('summary').click();
        await expect(data.locator('table')).toBeVisible();
        await center(data);
        await snap(page, 'objectif-fiche--projection--donnees');

        await main.locator('#sg-proj-monthly').fill('-5');
        await expect(main.getByRole('alert').filter({ hasText: 'Saisissez un versement' })).toBeVisible();
        await snap(page, 'objectif-fiche--projection--erreur');
    });

    test('fiche : transactions et liaison', async ({ page }) => {
        await openPage(page, '/planning/objectifs/GOALVAC?tab=transactions', 'Vacances d’été');
        const main = page.getByRole('main');
        const link = main.getByRole('button', { name: 'Lier', exact: true });
        await expect(link).toBeVisible();
        await snapScrolled(page, 'objectif-fiche--transactions');
        await link.click();
        const dialog = page.getByRole('dialog', { name: 'Lier des transactions' });
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('.su-loading')).toHaveCount(0);
        await snapModal(page, dialog, 'objectif-fiche--liaison');
    });

    test('liste vide', async ({ page }) => {
        await openList(page);
        const menu = await openCardMenu(page);
        await chooseInMenu(menu.getByRole('button', { name: 'Supprimer', exact: true }));
        const confirm = page.getByRole('dialog', { name: 'Supprimer cet objectif ?' });
        await confirm.getByRole('button', { name: 'Supprimer', exact: true }).click();
        await expect(confirm).toBeHidden();
        await expect(page.getByRole('main').getByText('Aucun objectif pour l’instant. Créez un premier projet d’épargne.')).toBeVisible();
        await snapScrolled(page, 'objectifs--vide');
    });

    test('fiche introuvable', async ({ page }) => {
        await openPage(page, '/planning/objectifs/GOALNONE', 'Objectifs d’épargne');
        await expect(page.getByRole('main').getByText('Objectif introuvable.')).toBeVisible();
        await snap(page, 'objectif-fiche--introuvable');
    });
});
