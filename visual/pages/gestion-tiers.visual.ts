import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap, snapScrolled, test, untilStill } from '../support/bench';

/**
 * Gestion › Tiers (`/demo/gestion/tiers/:publicId?`) : annuaire (tableau dès 768 px, liste en dessous), filtres,
 * menu de création, modales (une par nature, Swisscom), fiches (banque UBS, commerçant Migros, personne Marie Dubois) et
 * fiche introuvable.
 */

const LIST = '/gestion/tiers';
const TITLE = 'Tiers';

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
}

/** Volet « Détails » de la modale, photographié écran par écran. */
async function snapDetails(page: Page, dialog: Locator, name: string): Promise<void> {
    await expect(dialog.getByRole('textbox', { name: 'Notes' })).toBeVisible();
    await snapScrolled(page, name, { container: dialog.locator('.app-modal-panel-scroll:visible') });
}

/** Ouvre la modale de création par le menu « Ajouter ». */
async function openCreate(page: Page, nature: string, title: string, menuSnap?: string): Promise<Locator> {
    await page.getByRole('main').getByRole('button', { name: 'Ajouter', exact: true }).click();
    const option = page.locator('.tier-create-menu .tier-nature-option').filter({ hasText: nature });
    await expect(option).toBeVisible();
    if (menuSnap) await snap(page, menuSnap);
    await option.click();
    await expect(option).toBeHidden();
    return page.getByRole('dialog', { name: title });
}

async function openList(page: Page, query = ''): Promise<void> {
    await openDemo(page, `${LIST}${query}`, TITLE);
}

function isWide(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) >= 768;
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
    // le menu se referme au clic sur son entrée
    await entry.click();
    await expect(menu).toBeHidden();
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

    test('menu et modale de création, erreurs', async ({ page }) => {
        await openList(page);
        const dialog = await openCreate(page, 'Une entreprise', 'Nouvelle entreprise', 'tiers--menu-creation');
        await snapDetails(page, dialog, 'tiers--modale-creation');

        await dialog.getByRole('textbox', { name: 'E-mail' }).fill('contact');
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le nom du tiers est obligatoire.')).toBeVisible();
        await snapDetails(page, dialog, 'tiers--modale-creation--erreurs');
        await closeDialog(dialog);
    });

    test('création d’une personne et d’une organisation', async ({ page }) => {
        await openList(page);
        const person = await openCreate(page, 'Une personne', 'Nouvelle personne');
        await snapDetails(page, person, 'tiers--modale-creation--personne');
        await closeDialog(person);

        const organization = await openCreate(page, 'Une organisation', 'Nouvelle organisation');
        await snapDetails(page, organization, 'tiers--modale-creation--organisation');
        await closeDialog(organization);
    });

    test('modification et suppression', async ({ page }) => {
        await openList(page);
        await rowAction(page, /^Swisscom /, 'Swisscom', 'Modifier', 'tiers--menu-ligne');
        const edit = page.getByRole('dialog', { name: 'Modifier le tiers' });
        await snapDetails(page, edit, 'tiers--modale-modification');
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
        // Le panneau de l'onglet glisse pendant 300 ms : une liste ouverte avant l'arrêt garde la position du moment.
        await untilStill(match);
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

    test('suppression refusée : tiers utilisé', async ({ page }) => {
        await openList(page);
        await rowAction(page, /^Migros /, 'Migros', 'Supprimer');
        const confirm = page.getByRole('dialog', { name: 'Supprimer ce tiers ?' });
        await expect(confirm).toBeVisible();
        // Migros porte des transactions : la démo refuse, la confirmation devient un avertissement (rien n’est supprimé)
        await confirm.getByRole('button', { name: 'Supprimer', exact: true }).click();
        const blocked = page.getByRole('dialog', { name: 'Tiers utilisé' });
        await expect(blocked.getByRole('button', { name: 'Voir les transactions', exact: true })).toBeVisible();
        await snap(page, 'tiers--suppression-refusee');
        await closeDialog(blocked);
    });
});
