import type { Locator, Page } from '@playwright/test';
import { benchStage, expect, forceState, openBench, snapElement, sweepSection, test, type ForcedState } from '../support/bench';

const SECTION = 'SurfacesBench';

/** Survol, focus clavier (focus + focus-visible), appui : nom de capture `<cas>--<cible>--hover|focus-visible|active`. */
const FORCED: ForcedState[][] = [['hover'], ['focus', 'focus-visible'], ['active']];

interface Cible {
    id: string;
    nom: string;
    cible: (stage: Locator) => Locator;
}

/** Éléments interactifs de la section. */
const CIBLES: Cible[] = [
    { id: 'list--menu-compte', nom: 'restaurer', cible: (s) => s.locator('.app-list-item').nth(1) },
    { id: 'list--menu-compte', nom: 'supprimer', cible: (s) => s.locator('.app-list-item').nth(2) },
    { id: 'list-item--ami', nom: 'element', cible: (s) => s.locator('.app-list-item') },
    { id: 'expansion--ferme', nom: 'titre', cible: (s) => s.locator('.app-expansion-panel-title').first() },
    { id: 'expansion--ouvert', nom: 'titre', cible: (s) => s.locator('.app-expansion-panel-title').first() },
    { id: 'app-data-table--sans-tri', nom: 'libelle', cible: (s) => s.locator('button.app-data-table__label').first() },
    { id: 'app-data-table--sans-tri', nom: 'fleche', cible: (s) => s.locator('button.app-data-table__arrow').first() },
    { id: 'app-board--tableau', nom: 'ligne', cible: (s) => s.locator('tr.app-data-table__row').first() },
    { id: 'app-board--tableau', nom: 'modifier', cible: (s) => s.locator('tr.app-data-table__row').first().locator('.su-orb').first() },
    { id: 'virtual--comptes', nom: 'carte', cible: (s) => s.locator('.accounts-list__virtual-item').first() }
];

/** Cas dont le rendu dépend de la largeur de la fenêtre (paliers de AppCol, AppDataTable natif, libellés de l'encoche). */
const PHONE_CASES = [
    'grille--notice-projet-etroite',
    'grille--tarifs-etroite',
    'grille--telechargement-etroite',
    'container--bandeau',
    'list-item--ami-nom-long',
    'app-data-table--etroit',
    'app-board--vide'
] as const;

/** Cas de grille repris aux paliers md (1024 px) et sm (600 px) : AppCol md / lg suivent la fenêtre, pas la scène. */
const GRID_CASES = ['grille--notice-projet', 'grille--tarifs', 'grille--telechargement'] as const;

async function snapForced(page: Page, cible: Cible, suffix = ''): Promise<void> {
    const stage = benchStage(page, cible.id);
    const target = cible.cible(stage);
    await expect(target, `${cible.id}--${cible.nom}`).toHaveCount(1);
    for (const forced of FORCED) {
        const release = await forceState(target, forced);
        await snapElement(stage, `${cible.id}--${cible.nom}${suffix}--${forced.at(-1)}`, { aria: false });
        await release();
    }
}

function isPhone(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) < 768;
}

async function mouseAway(page: Page): Promise<void> {
    await page.mouse.move(0, 0);
}

test.describe('Banc — surfaces', () => {
    test('balayage : cas au repos, 12 thèmes, allemand', async ({ page }) => {
        test.setTimeout(30 * 60_000);
        await sweepSection(page, SECTION);
    });

    test('états forcés : survol, focus clavier, appui', async ({ page }) => {
        test.setTimeout(15 * 60_000);
        await openBench(page, SECTION);
        for (const cible of CIBLES) await snapForced(page, cible);
    });

    test('états forcés en sombre', async ({ page }) => {
        test.setTimeout(10 * 60_000);
        await openBench(page, SECTION, { theme: 'DARK_BLUE_THEME' });
        for (const cible of CIBLES.filter((c) => ['list--menu-compte', 'list-item--ami', 'app-board--tableau'].includes(c.id))) {
            await snapForced(page, cible, '--sombre');
        }
    });

    test('panneaux dépliés au clic : un, puis plusieurs (multiple), puis replié', async ({ page }) => {
        await openBench(page, SECTION);
        const simple = benchStage(page, 'expansion--ferme');
        const titres = simple.locator('.app-expansion-panel-title');
        await titres.nth(0).click();
        await expect(titres.nth(0)).toHaveAttribute('aria-expanded', 'true');
        await titres.nth(1).click();
        await expect(titres.nth(1)).toHaveAttribute('aria-expanded', 'true');
        await expect(titres.nth(0)).toHaveAttribute('aria-expanded', 'false');
        await mouseAway(page);
        await snapElement(simple, 'expansion--ferme--deuxieme-ouvert');

        const multiple = benchStage(page, 'expansion--multiple');
        const titresMultiples = multiple.locator('.app-expansion-panel-title');
        await titresMultiples.nth(0).click();
        await titresMultiples.nth(2).click();
        await expect(titresMultiples.nth(0)).toHaveAttribute('aria-expanded', 'true');
        await expect(titresMultiples.nth(2)).toHaveAttribute('aria-expanded', 'true');
        await mouseAway(page);
        await snapElement(multiple, 'expansion--multiple--deux-ouverts');

        const ouvert = benchStage(page, 'expansion--ouvert');
        await ouvert.locator('.app-expansion-panel-title').first().click();
        await expect(ouvert.locator('.app-expansion-panel-title').first()).toHaveAttribute('aria-expanded', 'false');
        await mouseAway(page);
        await snapElement(ouvert, 'expansion--ouvert--replie');
    });

    test('défilement virtuel : début, milieu, fin', async ({ page }) => {
        await openBench(page, SECTION);
        const stage = benchStage(page, 'virtual--comptes');
        const scroller = stage.locator('.app-virtual-scroll');
        await scroller.evaluate((el) => el.scrollTo({ top: 14 * 196 }));
        await expect(stage.getByText('Compte n° 15', { exact: true })).toBeVisible();
        await snapElement(stage, 'virtual--comptes--milieu');
        await scroller.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
        await expect(stage.getByText('Compte n° 30', { exact: true })).toBeVisible();
        await snapElement(stage, 'virtual--comptes--fin');
        await scroller.evaluate((el) => el.scrollTo({ top: 0 }));
        await expect(stage.getByText('Compte n° 1', { exact: true })).toBeVisible();
        await snapElement(stage, 'virtual--comptes--debut-retour');
    });

    test('tableau trié : libellé décroissant, puis type par la flèche', async ({ page }) => {
        await openBench(page, SECTION);
        const stage = benchStage(page, 'app-board--tableau');
        await stage.locator('button.app-data-table__label').first().click();
        await expect(stage.locator('th').first()).toHaveAttribute('aria-sort', 'descending');
        await mouseAway(page);
        await snapElement(stage, 'app-board--tableau--libelle-decroissant');
        await stage.locator('th').nth(1).locator('button.app-data-table__arrow').first().click();
        await expect(stage.locator('th').nth(1)).toHaveAttribute('aria-sort', 'ascending');
        await mouseAway(page);
        await snapElement(stage, 'app-board--tableau--type-croissant');
    });

    test('grille aux paliers md (1024 px) et sm (600 px)', async ({ page }) => {
        test.skip(isPhone(page), 'bureau seulement : le projet components-w320 couvre le téléphone');
        for (const width of [1024, 600]) {
            await page.setViewportSize({ width, height: 800 });
            await openBench(page, SECTION);
            for (const id of GRID_CASES) await snapElement(benchStage(page, id), `${id}--w${width}`, { aria: false });
        }
    });

    test('téléphone : cas au repos dont le rendu dépend de la largeur @mobile', async ({ page }) => {
        test.skip(!isPhone(page), 'téléphone seulement (projet components-w320) : à 1280 px, le balayage couvre ces cas');
        await openBench(page, SECTION);
        for (const id of PHONE_CASES) await snapElement(benchStage(page, id), `${id}--telephone`);
    });
});
