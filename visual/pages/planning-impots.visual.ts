import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap, snapScrolled, test } from '../support/bench';

/** Zone « planning » : déclarations d'impôts (liste, fiche en 11 étapes, modales). Démo : déclaration 2026 VD (TAX2026). */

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

/** Choisit une entrée d'un menu Vuetify et attend sa fermeture : le clic referme le menu, comme dans l'application. */
async function chooseInMenu(item: Locator): Promise<void> {
    const content = item.locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " v-overlay__content ")][1]');
    await item.click();
    await expect(content).toBeHidden();
}

/** Capture d'une modale : écran visible, ou défilement de son corps quand il dépasse. */
async function snapModal(page: Page, dialog: Locator, name: string, mask?: Locator[]): Promise<void> {
    await expect(dialog).toBeVisible();
    const body = dialog.locator('.app-modal-base__body').first();
    const scrolls = (await body.count()) > 0 && (await body.evaluate((el) => el.scrollHeight > el.clientHeight + 1));
    if (scrolls) await snapScrolled(page, name, { container: body, mask });
    else await snap(page, name, { mask });
}

/**
 * Raccourci « Amis » de l'en-tête, masqué sous les modales de création et d'import des impôts : le bord gauche de son
 * icône sort sous deux anticrénelages (20 pixels, x 1023-1026) d'un passage à l'autre, mesuré au rejeu (--repeat-each=3 :
 * 2 échecs sur 3 avec une référence prise au rejeu, 5 sur 5 avec une référence prise en génération). Seulement à 1280 px.
 */
function amisMask(page: Page): Locator[] {
    return [page.getByRole('navigation', { name: 'Raccourcis' }).getByRole('link', { name: 'Amis' })];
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

    test('carte : prête à recopier, archivée, liste vide', async ({ page }) => {
        await openPage(page, '/planning/impots', 'Impôts');
        const main = page.getByRole('main');
        const card = main.locator('.tax-card').first();
        const menu = page.locator('.tax-actions-menu');
        for (const [action, status, name] of [
            ['Marquer prête à recopier', 'Prête à recopier', 'prete'],
            ['Archiver', 'Archivée', 'archivee']
        ] as const) {
            await card.getByRole('button', { name: 'Plus d’actions' }).click();
            await expect(menu).toBeVisible();
            await chooseInMenu(menu.getByRole('button', { name: action, exact: true }));
            await expect(card.locator('.tax-card__sub')).toHaveText(status);
            await page.mouse.move(0, 0);
            await snap(page, `impots--${name}`);
        }

        await card.getByRole('button', { name: 'Plus d’actions' }).click();
        await chooseInMenu(menu.getByRole('button', { name: 'Supprimer', exact: true }));
        const confirm = page.getByRole('dialog', { name: 'Supprimer la déclaration 2026 (VD) ?' });
        await confirm.getByRole('button', { name: 'Supprimer', exact: true }).click();
        await expect(confirm).toBeHidden();
        await expect(main.getByText('Aucune déclaration. Créez-en une pour l’année en cours.')).toBeVisible();
        await snap(page, 'impots--vide');
    });

    test('nouvelle déclaration et import', async ({ page }) => {
        await openPage(page, '/planning/impots', 'Impôts');
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Nouvelle déclaration' }).click();
        const create = page.getByRole('dialog', { name: 'Nouvelle déclaration' });
        await expect(create.locator('#tax-create-joint')).toBeVisible();
        await snapModal(page, create, 'impots--creation', amisMask(page));
        const canton = create.getByRole('combobox', { name: 'Canton' });
        await openSelect(page, canton);
        await snap(page, 'impots--creation--canton', { mask: amisMask(page) });
        await closeSelect(page, canton);
        await create.getByRole('button', { name: 'Fermer' }).click();
        await expect(create).toBeHidden();

        await main.getByRole('button', { name: 'Importer une déclaration existante' }).click();
        const imported = page.getByRole('dialog', { name: 'Importer une déclaration existante' });
        await snapModal(page, imported, 'impots--import', amisMask(page));
    });
});

test.describe('Planning — impôts, fiche', () => {
    test('situation @breakpoints', async ({ page }) => {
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
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 1, 'revenus');
        const help = page.getByRole('main').locator('.tax-help__btn').first();
        await center(help);
        await help.hover();
        const tip = page.locator('.tax-help__tip:visible');
        await expect(tip).toHaveCount(1);
        // Placée pendant sa transition d’ouverture (échelle retirée par calcul), la bulle prend une largeur, donc des
        // retours à la ligne, qui varient d’un passage à l’autre (mesuré à 320 px). Fin de la transition, puis nouveau
        // calcul de sa place (événement resize) à partir d’une boîte exacte.
        await tip.evaluate((el) =>
            Promise.all(
                el
                    .getAnimations({ subtree: true })
                    .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
                    .map((animation) => animation.finished.catch(() => undefined))
            )
        );
        await tip.evaluate(() => window.dispatchEvent(new Event('resize')));
        await snap(page, 'impot-fiche--revenus--aide');
    });

    test('prévoyance et santé', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 2, 'prevoyance');
        await snapStep(page, 3, 'sante');
    });

    test('famille et déductions', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 4, 'famille');
        await snapStep(page, 5, 'deductions');
    });

    test('fortune et dettes', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 6, 'fortune');
        await snapStep(page, 7, 'dettes');
    });

    test('à part et pièces', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        await snapStep(page, 8, 'a-part');
        await snapStep(page, 9, 'pieces');
    });

    test('paiements', async ({ page }) => {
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
        await expect(exported).toBeVisible();
        // La modale s’ouvre sous la souris restée sur « Exporter… » : le survol d’un choix (bordure, transition de
        // 0,15 s) n’arrive qu’au mouvement de souris simulé par Chromium après la mise en page, à un instant variable.
        await page.mouse.move(0, 0);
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
        await scrimGone(page);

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

/**
 * Attend la fin du fondu du voile, une fois la modale fermée. Jusque-là, il intercepte le clic suivant : Playwright
 * recommence en faisant défiler le cadre de l'application (`.shell`, overflow: hidden, 16 px à 768 px), ce qu'un doigt ne
 * peut pas faire. Captures décalées d'un passage à l'autre le 2026-12-22, avec ou sans Vuetify.
 */
async function scrimGone(page: Page): Promise<void> {
    await expect(page.locator('.v-overlay__scrim')).toHaveCount(0);
}

/** Marque la déclaration comme déposée (verrouillée) : la décision de taxation devient saisissable. */
async function fileReturn(page: Page): Promise<void> {
    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Marquer comme déposée' }).click();
    const file = page.getByRole('dialog', { name: 'Marquer la déclaration 2026 comme déposée ?' });
    await expect(file).toBeVisible();
    await file.getByRole('button', { name: 'Marquer comme déposée' }).click();
    await expect(file).toBeHidden();
    await scrimGone(page);
    await expect(main.getByRole('button', { name: 'Annuler le dépôt' })).toBeVisible();
}

test.describe('Planning — impôts, compléments', () => {
    test('année suivante : confirmation, situation, revenus et pièces', async ({ page }) => {
        await openPage(page, DETAIL, TITLE);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Plus d’actions' }).click();
        const menu = page.locator('.tax-actions-menu');
        await expect(menu).toBeVisible();
        await chooseInMenu(menu.getByRole('button', { name: 'Créer 2027', exact: true }));
        const confirm = page.getByRole('dialog', { name: 'Créer la déclaration 2027 ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'impot-fiche--annee-suivante');
        await confirm.getByRole('button', { name: 'Créer', exact: true }).click();
        await expect(page.getByRole('heading', { level: 1, name: '2027 · VD' })).toBeVisible();
        await expect(main.locator('.su-loading')).toHaveCount(0);
        await snapScrolled(page, 'impot-fiche--annee-suivante--situation');
        await snapStep(page, 1, 'annee-suivante--revenus');
        await snapStep(page, 9, 'annee-suivante--pieces');
    });

    test('nouvelle déclaration : couple et déclaration commune', async ({ page }) => {
        await openPage(page, '/planning/impots', 'Impôts');
        await page.getByRole('main').getByRole('button', { name: 'Nouvelle déclaration' }).click();
        const create = page.getByRole('dialog', { name: 'Nouvelle déclaration' });
        await expect(create).toBeVisible();
        const couple = create.locator('#tax-create-couple');
        await couple.check();
        await expect(create.getByRole('heading', { name: 'Personne 2' })).toBeVisible();
        await snapModal(page, create, 'impots--creation--couple', amisMask(page));
        await couple.uncheck();
        await expect(create.getByRole('heading', { name: 'Personne 2' })).toBeHidden();

        // Sacha gère le foyer (Marc et Chloé) : la déclaration commune est proposée.
        const joint = create.locator('#tax-create-joint');
        await joint.check();
        const partner = create.locator('#tax-create-partner');
        await expect(partner).toBeVisible();
        await snapModal(page, create, 'impots--creation--commune', amisMask(page));
        await openSelect(page, partner);
        await snap(page, 'impots--creation--commune--second-adulte', { mask: amisMask(page) });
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
