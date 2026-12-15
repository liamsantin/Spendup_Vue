import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap as benchSnap, snapScrolled as benchSnapScrolled, test, type SnapOptions } from '../support/bench';

/**
 * Gestion › Fichiers (`/demo/gestion/files/:publicId?`) : bibliothèque vide (tri, dossier du foyer), puis un fichier
 * déposé (image 16 × 16, convertie en JPEG par l’application) : liste, modale de modification (feuille sur mobile),
 * suppression, envoi et fiche d’aperçu. La démo part sans fichier.
 *
 * Horloge figée du banc : un champ date ne s'ouvre pas au clic (rattrapé ici, voir le rapport).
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

const PATH = '/gestion/files';
const TITLE = 'Fichiers';
const FILE = 'facture-electricite.jpg';

/** PNG 16 × 16 uni (bleu), généré une fois : contenu fixe. */
const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR42mPQyDtBEmIY1TCqYfhqAAByaV4QpfaVqwAAAABJRU5ErkJggg==',
    'base64'
);

/** Racine Vuetify du champ (porte le gestionnaire d'ouverture du calendrier). */
const FIELD_ROOT = 'xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " v-input ")][1]';

async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
}

async function openPage(page: Page): Promise<void> {
    await openDemo(page, PATH, TITLE);
}

/** Dépose le fichier et attend la liste et la proposition de lecture du texte. */
async function upload(page: Page): Promise<void> {
    await openPage(page);
    await page.locator('input[type="file"]').first().setInputFiles({ name: 'facture-electricite.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByRole('main').getByText(FILE, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText('Le texte de ce scan ou de cette photo n', { exact: false })).toBeVisible();
}

/** Le centre de l’élément reçoit-il le clic (rien ne le recouvre) ? */
async function isUncovered(target: Locator): Promise<boolean> {
    return target.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return hit !== null && el.contains(hit);
    });
}

async function fileAction(page: Page, action: string): Promise<void> {
    await page.getByRole('main').getByRole('button', { name: action, exact: true }).first().click();
}

test.describe('Gestion — fichiers', () => {
    test('bibliothèque vide, tri et dossier du foyer', async ({ page }) => {
        await openPage(page);
        await expect(page.getByText('Aucun document pour l’instant.', { exact: false })).toBeVisible();
        await snap(page, 'fichiers--vide');

        // sur téléphone, la barre déborde et « Trier » est recouvert par la recherche : ouvert au clavier (voir le rapport)
        const sortButton = page.getByRole('main').getByRole('button', { name: 'Trier', exact: true });
        if (await isUncovered(sortButton)) {
            await sortButton.click();
        } else {
            await sortButton.focus();
            await page.keyboard.press('Enter');
        }
        const sort = page.getByRole('radiogroup', { name: 'Trier' });
        await expect(sort).toBeVisible();
        await snap(page, 'fichiers--tri');
        await page.keyboard.press('Escape');
        await expect(sort).toBeHidden();

        await page.getByRole('group', { name: 'Dossier' }).getByRole('button', { name: 'Foyer', exact: true }).click();
        await expect(page.getByRole('group', { name: 'Dossier' }).getByRole('button', { name: 'Foyer', exact: true })).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        await snap(page, 'fichiers--foyer');
    });

    test('fichier déposé @breakpoints', async ({ page }) => {
        await upload(page);
        await snapScrolled(page, 'fichiers--liste');
    });

    test('proposition de lecture ignorée', async ({ page }) => {
        await upload(page);
        await page.getByRole('main').getByRole('button', { name: 'Ignorer →' }).click();
        await expect(page.getByRole('main').getByRole('button', { name: 'Lire le texte' })).toBeHidden();
        await snap(page, 'fichiers--lecture-ignoree');
    });

    test('dépôt refusé et fiche introuvable', async ({ page }) => {
        await openPage(page);
        await page
            .locator('input[type="file"]')
            .first()
            .setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Relevé de compte\n') });
        await expect(page.getByText('notes.txt : Seuls les PDF et les photos (JPEG, PNG, HEIC) sont acceptés.')).toBeVisible();
        await snap(page, 'fichiers--depot-refuse');

        // identifiant inconnu : retour à la bibliothèque avec une alerte
        await openDemo(page, `${PATH}/FILEZZZZ`, TITLE);
        await expect(page.getByRole('main').getByRole('alert').filter({ hasText: 'Ce fichier n’est plus disponible.' })).toBeVisible();
        await snap(page, 'fichiers--fiche-introuvable');
    });

    test('modale de modification @breakpoints', async ({ page }) => {
        await upload(page);
        await fileAction(page, 'Modifier');
        const dialog = page.getByRole('dialog', { name: 'Modifier le fichier' });
        await expect(dialog.getByRole('textbox', { name: 'Nom', exact: true })).toHaveValue(FILE);
        await snap(page, 'fichiers--modale-modification');

        // nom vidé : « Enregistrer » reste désactivé, le message d’erreur n’est pas atteignable (voir le rapport)
        const name = dialog.getByRole('textbox', { name: 'Nom', exact: true });
        const save = dialog.getByRole('button', { name: 'Enregistrer', exact: true });
        await name.fill('');
        await expect(save).toBeDisabled();
        await snap(page, 'fichiers--modale-modification--nom-vide');

        await name.fill('Facture électricité novembre.jpg');
        await dialog.getByRole('textbox', { name: 'Description', exact: true }).fill('Romande Energie, relevé de novembre');
        await expect(save).toBeEnabled();
        await snap(page, 'fichiers--modale-modification--remplie');

        // champ date : focus + clic sur la racine du champ (horloge figée)
        const date = dialog.getByRole('combobox', { name: 'Date du document' });
        await date.focus();
        await date.locator(FIELD_ROOT).dispatchEvent('click');
        await expect(date).toHaveAttribute('aria-expanded', 'true');
        const calendar = page.getByRole('dialog', { name: 'Date du document' });
        await expect(calendar.getByRole('button', { name: /^Sélectionner un mois, / })).toBeVisible();
        await snap(page, 'fichiers--modale-modification--calendrier');
        await page.keyboard.press('Escape');
        await expect(calendar).toBeHidden();
        await closeDialog(dialog);
    });

    test('suppression, envoi et fiche d’aperçu', async ({ page }) => {
        await upload(page);
        await fileAction(page, 'Supprimer');
        const remove = page.getByRole('dialog', { name: 'Supprimer ce fichier ?' });
        await expect(remove).toBeVisible();
        await snap(page, 'fichiers--suppression');
        await closeDialog(remove);

        await fileAction(page, 'Envoyer à…');
        const send = page.getByRole('dialog', { name: 'Envoyer un fichier' });
        await expect(send.getByText(`Fichier : ${FILE}`)).toBeVisible();
        await snap(page, 'fichiers--envoi');
        await closeDialog(send);

        await fileAction(page, 'Aperçu');
        await expect(page.getByRole('heading', { level: 1, name: FILE })).toBeVisible();
        const preview = page.getByRole('main').getByRole('img', { name: FILE, exact: true });
        await expect(preview).toBeVisible();
        await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
        await snap(page, 'fichiers--fiche');
    });
});
