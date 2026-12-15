import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap, snapScrolled, test } from '../support/bench';

/** Zone « planning » : déclarations d'impôts (liste, fiche en 11 étapes, modales). Démo : déclaration 2026 VD (TAX2026). */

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

const DETAIL = '/planning/impots/TAX2026';
const TITLE = '2026 · VD';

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

/* ── fin des aides communes ── */

/** Bouton de l'étape `index` (0 = Situation … 10 = Paiements). */
function stepButton(page: Page, index: number): Locator {
    return page.getByRole('navigation', { name: 'Étapes de la déclaration' }).getByRole('button').nth(index);
}

async function openStep(page: Page, index: number): Promise<void> {
    const button = stepButton(page, index);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('main').locator('.su-loading')).toHaveCount(0);
}

/** Capture complète d'une étape de la fiche. */
async function snapStep(page: Page, index: number, name: string): Promise<void> {
    await openStep(page, index);
    await snapScrolled(page, `impot-fiche--${name}`);
}

test.describe('Planning — impôts, liste', () => {
    test('liste', async ({ page }) => {
        await openPage(page, '/planning/impots', 'Impôts');
        await expect(page.getByRole('main').locator('.tax-card').first()).toBeVisible();
        await snapScrolled(page, 'impots');
    });

    test('carte : menu et suppression', async ({ page }) => {
        await openPage(page, '/planning/impots', 'Impôts');
        const card = page.getByRole('main').locator('.tax-card').first();
        await card.getByRole('button', { name: 'Plus d’actions' }).click();
        const menu = page.locator('.tax-actions-menu');
        await expect(menu).toBeVisible();
        await snap(page, 'impots--menu-carte');
        await chooseInMenu(menu.getByRole('button', { name: 'Supprimer', exact: true }));
        const confirm = page.getByRole('dialog', { name: 'Supprimer la déclaration 2026 (VD) ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'impots--suppression');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();
    });

    test('nouvelle déclaration et import', async ({ page }) => {
        await openPage(page, '/planning/impots', 'Impôts');
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Nouvelle déclaration' }).click();
        const create = page.getByRole('dialog', { name: 'Nouvelle déclaration' });
        await expect(create.locator('#tax-create-joint')).toBeVisible();
        await snapModal(page, create, 'impots--creation');
        const canton = create.getByRole('combobox', { name: 'Canton' });
        await openSelect(page, canton);
        await snap(page, 'impots--creation--canton');
        await closeSelect(page, canton);
        await create.getByRole('button', { name: 'Fermer' }).click();
        await expect(create).toBeHidden();

        await main.getByRole('button', { name: 'Importer une déclaration existante' }).click();
        const imported = page.getByRole('dialog', { name: 'Importer une déclaration existante' });
        await snapModal(page, imported, 'impots--import');
    });
});

test.describe('Planning — impôts, fiche', () => {
    test('situation @breakpoints', async ({ page }) => {
        test.slow();
        await openPage(page, DETAIL, TITLE);
        await snapScrolled(page, 'impot-fiche--situation');
    });

    test('situation : listes', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        const main = page.getByRole('main');
        for (const [label, name] of [
            ['Statut', 'statut'],
            ['État civil (au 31.12)', 'etat-civil'],
            ['Mode de taxation', 'mode-taxation']
        ] as const) {
            const combo = main.getByRole('combobox', { name: label });
            await center(combo);
            await openSelect(page, combo);
            await snap(page, `impot-fiche--situation--${name}`);
            await closeSelect(page, combo);
        }
    });

    test('revenus et aide', async ({ page }) => {
        test.slow();
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 1, 'revenus');
        const help = page.getByRole('main').locator('.tax-help__btn').first();
        await center(help);
        await help.hover();
        await expect(page.locator('.tax-help__tip:visible')).toHaveCount(1);
        await snap(page, 'impot-fiche--revenus--aide');
    });

    test('prévoyance et santé', async ({ page }) => {
        test.slow();
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 2, 'prevoyance');
        await snapStep(page, 3, 'sante');
    });

    test('famille et déductions', async ({ page }) => {
        test.slow();
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 4, 'famille');
        await snapStep(page, 5, 'deductions');
    });

    test('fortune et dettes', async ({ page }) => {
        test.slow();
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 6, 'fortune');
        await snapStep(page, 7, 'dettes');
    });

    test('à part et pièces', async ({ page }) => {
        test.slow();
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 8, 'a-part');
        await snapStep(page, 9, 'pieces');
    });

    test('paiements', async ({ page }) => {
        test.slow();
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 10, 'paiements');
        const competence = page.getByRole('main').locator('[data-test="tax-installments"] .v-select').first();
        await center(competence);
        await competence.click();
        await expect(page.locator('.v-select__content, .v-menu .v-list').first()).toBeVisible();
        await snap(page, 'impot-fiche--paiements--ressort');
        await page.keyboard.press('Escape');
        await expect(page.locator('.v-select__content, .v-menu .v-list')).toHaveCount(0);
    });

    test('menu, suppression et export', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Plus d’actions' }).click();
        const menu = page.locator('.tax-actions-menu');
        await expect(menu).toBeVisible();
        await snap(page, 'impot-fiche--menu');
        await chooseInMenu(menu.getByRole('button', { name: 'Supprimer', exact: true }));
        const confirm = page.getByRole('dialog', { name: 'Supprimer la déclaration 2026 (VD) ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'impot-fiche--suppression');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();

        await main.getByRole('button', { name: 'Exporter…' }).click();
        const exported = page.getByRole('dialog', { name: 'Exporter la déclaration 2026' });
        await snapModal(page, exported, 'impot-fiche--export');
    });

    test('dépôt', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Marquer comme déposée' }).click();
        const file = page.getByRole('dialog', { name: 'Marquer la déclaration 2026 comme déposée ?' });
        await snapModal(page, file, 'impot-fiche--depot');
        await file.getByRole('button', { name: 'Marquer comme déposée' }).click();
        await expect(file).toBeHidden();
        await expect(main.getByRole('button', { name: 'Annuler le dépôt' })).toBeVisible();
        await snap(page, 'impot-fiche--deposee');
    });

    test('déposée : correction et annulation du dépôt', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        const main = page.getByRole('main');
        await fileReturn(page);
        await openStep(page, 1);
        // Barre d'étapes ramenée au début : après le dépôt, sa position de défilement varie d'un passage à l'autre.
        await page
            .getByRole('navigation', { name: 'Étapes de la déclaration' })
            .evaluate((nav) => nav.scrollTo({ left: 0, behavior: 'instant' }));
        const correct = main.getByRole('button', { name: 'Corriger' }).first();
        await center(correct);
        await correct.click();
        const correction = page.getByRole('dialog', { name: 'Corriger un montant' });
        await snapModal(page, correction, 'impot-fiche--correction');
        await correction.getByRole('button', { name: 'Fermer' }).click();
        await expect(correction).toBeHidden();

        await main.getByRole('button', { name: 'Annuler le dépôt' }).click();
        const unfile = page.getByRole('dialog', { name: 'Annuler le dépôt de la déclaration 2026 ?' });
        await expect(unfile).toBeVisible();
        await snap(page, 'impot-fiche--annulation-depot');
    });
});

/** Liste Vuetify (`v-select`) repérée par la fin de l'id de son champ : ouverte, capturée, refermée par Échap. */
async function snapVSelect(page: Page, scope: Locator, idSuffix: string, name: string): Promise<void> {
    const field = scope.locator('.v-select').filter({ has: page.locator(`[id$="${idSuffix}"]`) });
    await center(field);
    await field.click();
    await expect(page.locator('.v-select__content').first()).toBeVisible();
    await snap(page, name);
    await page.keyboard.press('Escape');
    await expect(page.locator('.v-select__content')).toHaveCount(0);
}

/** Marque la déclaration comme déposée (verrouillée) : la décision de taxation devient saisissable. */
async function fileReturn(page: Page): Promise<void> {
    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Marquer comme déposée' }).click();
    const file = page.getByRole('dialog', { name: 'Marquer la déclaration 2026 comme déposée ?' });
    await expect(file).toBeVisible();
    await file.getByRole('button', { name: 'Marquer comme déposée' }).click();
    await expect(file).toBeHidden();
    await expect(main.getByRole('button', { name: 'Annuler le dépôt' })).toBeVisible();
}

test.describe('Planning — impôts, compléments', () => {
    test('nouvelle déclaration : couple et déclaration commune', async ({ page }) => {
        await openPage(page, '/planning/impots', 'Impôts');
        await page.getByRole('main').getByRole('button', { name: 'Nouvelle déclaration' }).click();
        const create = page.getByRole('dialog', { name: 'Nouvelle déclaration' });
        await expect(create).toBeVisible();
        const couple = create.locator('#tax-create-couple');
        await couple.check();
        await expect(create.getByRole('heading', { name: 'Personne 2' })).toBeVisible();
        await snapModal(page, create, 'impots--creation--couple');
        await couple.uncheck();
        await expect(create.getByRole('heading', { name: 'Personne 2' })).toBeHidden();

        // Sacha gère le foyer (Marc et Chloé) : la déclaration commune est proposée.
        const joint = create.locator('#tax-create-joint');
        await joint.check();
        const partner = create.locator('#tax-create-partner');
        await expect(partner).toBeVisible();
        await snapModal(page, create, 'impots--creation--commune');
        await openSelect(page, partner);
        await snap(page, 'impots--creation--commune--second-adulte');
        await closeSelect(page, partner);
    });

    test('fiche : ligne d’un document et bibliothèque', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        await openStep(page, 1);
        const main = page.getByRole('main');
        const line = main.locator('[id$="-attach-line"]');
        await center(line);
        await openSelect(page, line);
        await snap(page, 'impot-fiche--document--ligne');
        await closeSelect(page, line);

        await main.getByRole('button', { name: 'Sélectionner', exact: true }).click();
        const library = page.getByRole('dialog', { name: 'Choisir un fichier' });
        await snapModal(page, library, 'impot-fiche--document--bibliotheque');
    });

    test('fiche déposée : paiements et décision', async ({ page }) => {
        test.slow();
        await openPage(page, DETAIL, TITLE);
        await fileReturn(page);
        await snapStep(page, 10, 'paiements--deposee');
    });

    test('fiche déposée : listes de la décision et écart', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        await fileReturn(page);
        await openStep(page, 10);
        const decision = page.getByRole('main').locator('[data-test="tax-assessments"]');
        await snapVSelect(page, decision, '-kind-label', 'impot-fiche--decision--document');
        await snapVSelect(page, decision, '-competence-label', 'impot-fiche--decision--impot');
        await decision.getByRole('button', { name: 'Ajouter un écart' }).click();
        await snapVSelect(page, decision, '-deviation-line-0', 'impot-fiche--decision--ecart');
    });
});
