import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap as benchSnap, snapScrolled as benchSnapScrolled, test, type SnapOptions } from '../support/bench';

/**
 * Gestion › Tiers (`/demo/gestion/tiers/:publicId?`) : annuaire (tableau dès 768 px, liste en dessous), filtres,
 * menu de création, modales (Swisscom), fiches (banque UBS, commerçant Migros, personne Marie Dubois) et fiche introuvable.
 *
 * Horloge figée du banc : un menu Vuetify ne se referme pas seul après un clic sur une entrée (rattrapé ici).
 * Le formulaire d’un tiers s’affiche vide (erreur vue-i18n au rendu) : photographié tel quel, voir le rapport.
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

const LIST = '/gestion/tiers';
const TITLE = 'Tiers';

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
}

async function openList(page: Page, query = ''): Promise<void> {
    await openDemo(page, `${LIST}${query}`, TITLE);
}

function isWide(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) >= 768;
}

/** Referme un menu Vuetify resté ouvert après le clic sur une entrée (horloge figée). */
async function closeMenu(item: Locator): Promise<void> {
    await item.evaluate((el) => el.closest('.v-overlay__content')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await expect(item).toBeHidden();
}

/** Action d’une ligne : bouton du tableau (≥ 768 px) ou entrée du menu « Plus d’actions » de la liste. */
async function rowAction(page: Page, name: RegExp, text: string, action: 'Modifier' | 'Supprimer', menuSnap?: string): Promise<void> {
    if (isWide(page)) {
        await page.getByRole('row', { name }).getByRole('button', { name: action, exact: true }).click();
        return;
    }
    const item = page.locator('.tiers-directory__list .tier-row').filter({ hasText: text });
    await item.getByRole('button', { name: 'Plus d’actions' }).click();
    const menu = page.locator('.tier-actions-menu');
    const entry = menu.getByRole('button', { name: action, exact: true });
    await expect(entry).toBeVisible();
    if (menuSnap) await snap(page, menuSnap);
    await entry.click();
    await closeMenu(menu);
}

test.describe('Gestion — tiers', () => {
    test('annuaire @breakpoints', async ({ page }) => {
        await openList(page);
        await expect(page.getByRole('main').getByText('Atelier Horizon SA').filter({ visible: true }).first()).toBeVisible();
        await snapScrolled(page, 'tiers');
    });

    test('filtres et recherche sans résultat', async ({ page }) => {
        await openList(page);
        await page.getByRole('main').getByRole('button', { name: 'Rôle · Tous' }).click();
        const roles = page.getByRole('listbox', { name: 'Rôle', exact: true });
        await expect(roles).toBeVisible();
        await snap(page, 'tiers--filtre-role');
        await page.keyboard.press('Escape');
        await expect(roles).toBeHidden();

        await page
            .getByRole('navigation', { name: 'Type de tiers' })
            .getByRole('button', { name: /^Personnes/ })
            .click();
        await expect(page.getByRole('navigation', { name: 'Type de tiers' }).getByRole('button', { name: /^Personnes/ })).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        await snap(page, 'tiers--personnes');

        await openList(page, '?q=zzz');
        await expect(page.getByText('Aucun tiers ne correspond à ces filtres.')).toBeVisible();
        await snap(page, 'tiers--recherche-vide');
    });

    test('menu et modale de création', async ({ page }) => {
        await openList(page);
        await page.getByRole('main').getByRole('button', { name: 'Ajouter', exact: true }).click();
        const company = page.locator('.tier-create-menu .tier-nature-option').filter({ hasText: 'Une entreprise' });
        await expect(company).toBeVisible();
        await snap(page, 'tiers--menu-creation');
        await company.click();
        await closeMenu(company);
        const dialog = page.getByRole('dialog', { name: 'Nouvelle entreprise' });
        await expect(dialog.getByRole('button', { name: 'Détails' })).toBeVisible();
        await snap(page, 'tiers--modale-creation');
        await closeDialog(dialog);
    });

    test('modification et suppression', async ({ page }) => {
        await openList(page);
        await rowAction(page, /^Swisscom /, 'Swisscom', 'Modifier', 'tiers--menu-ligne');
        const edit = page.getByRole('dialog', { name: 'Modifier le tiers' });
        await expect(edit.getByRole('button', { name: 'Détails' })).toBeVisible();
        await snap(page, 'tiers--modale-modification');
        const tabs = edit.getByRole('navigation', { name: 'Modifier le tiers' });
        await tabs.getByRole('button', { name: 'Banque', exact: true }).click();
        await expect(edit.getByText('Ce tiers est une banque')).toBeVisible();
        await snap(page, 'tiers--modale-modification--banque');
        await tabs.getByRole('button', { name: /^Alias/ }).click();
        await expect(edit.getByText('Aucun alias.', { exact: false })).toBeVisible();
        await snap(page, 'tiers--modale-modification--alias');
        await tabs.getByRole('button', { name: 'Détails', exact: true }).click();
        await closeDialog(edit);

        await rowAction(page, /^Swisscom /, 'Swisscom', 'Supprimer');
        const confirm = page.getByRole('dialog', { name: 'Supprimer ce tiers ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'tiers--suppression');
        await closeDialog(confirm);
    });

    test('modale de modification — alias', async ({ page }) => {
        await openList(page);
        await rowAction(page, /^Swisscom /, 'Swisscom', 'Modifier');
        const edit = page.getByRole('dialog', { name: 'Modifier le tiers' });
        const tabs = edit.getByRole('navigation', { name: 'Modifier le tiers' });
        await tabs.getByRole('button', { name: /^Alias/ }).click();
        await expect(edit.getByText('Aucun alias.', { exact: false })).toBeVisible();

        const match = edit.getByRole('combobox', { name: 'Correspondance', exact: true });
        await match.click();
        const list = page.getByRole('listbox', { name: 'Correspondance', exact: true });
        await expect(list).toBeVisible();
        await snap(page, 'tiers--modale-modification--alias--liste-correspondance');
        await page.keyboard.press('Escape');
        await expect(list).toBeHidden();

        await edit.getByRole('button', { name: 'Options avancées' }).click();
        await expect(edit.getByRole('textbox', { name: 'Priorité' })).toBeVisible();
        await snap(page, 'tiers--modale-modification--alias--options-avancees');

        await edit.getByRole('textbox', { name: 'Nouvel alias' }).fill('SWISSCOM (SCHWEIZ) AG');
        await edit.getByRole('button', { name: 'Ajouter', exact: true }).click();
        await expect(edit.getByText('SWISSCOM (SCHWEIZ) AG', { exact: true })).toBeVisible();
        await expect(edit.getByText('Aucun alias.', { exact: false })).toBeHidden();
        await snap(page, 'tiers--modale-modification--alias--ajoute');

        await edit.getByRole('button', { name: 'Supprimer', exact: true }).click();
        const confirm = page.getByRole('dialog', { name: 'Supprimer cet alias ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'tiers--modale-modification--alias--suppression');
        await closeDialog(confirm);

        await tabs.getByRole('button', { name: 'Détails', exact: true }).click();
        await closeDialog(edit);
    });

    test('fiche entreprise : justificatifs et envoi', async ({ page }) => {
        await openDemo(page, `${LIST}/TIERUBS`, 'UBS');
        await snapScrolled(page, 'tiers--fiche');
        const tabs = page.getByRole('navigation', { name: 'Sections du tiers' });
        await tabs.getByRole('button', { name: 'Justificatifs', exact: true }).click();
        await expect(page.getByText('Aucun justificatif', { exact: false }).first()).toBeVisible();
        await snap(page, 'tiers--fiche--justificatifs');

        await page.getByRole('main').getByRole('button', { name: 'Envoyer à…' }).click();
        const send = page.getByRole('dialog', { name: 'Envoyer une fiche tiers' });
        await expect(send).toBeVisible();
        await snap(page, 'tiers--envoi');
        await closeDialog(send);
    });

    test('fiche commerçant : transactions', async ({ page }) => {
        await openDemo(page, `${LIST}/TIERMIG`, 'Migros');
        await page
            .getByRole('navigation', { name: 'Sections du tiers' })
            .getByRole('button', { name: 'Transactions', exact: true })
            .click();
        for (const id of ['TXN0003', 'TXN0009']) {
            await expect(page.locator(`[data-transaction-id="${id}"]`).filter({ visible: true }).first()).toBeVisible();
        }
        await snap(page, 'tiers--fiche--transactions');
    });

    test('fiches personne et introuvable', async ({ page }) => {
        await openDemo(page, `${LIST}/TIERMAR`, 'Marie Dubois');
        await snapScrolled(page, 'tiers--fiche-personne');

        await openDemo(page, `${LIST}/TIERZZZ`, TITLE);
        await expect(page.getByText('Tiers introuvable.')).toBeVisible();
        await snap(page, 'tiers--fiche-introuvable');
    });
});
