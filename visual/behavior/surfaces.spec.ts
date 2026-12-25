import type { Page } from '@playwright/test';
import { benchOutput, benchStage, expect, openBench, test } from '../support/bench';

/**
 * Caractérisation du comportement des surfaces (AppList / AppListItem, AppExpansionPanels, AppVirtualScroll,
 * AppDataTable dans AppBoard) : clavier, focus, ARIA, événements émis. Ces tests décrivent ce qui se passe aujourd'hui,
 * même quand c'est étrange ; la version maison devra les passer tels quels.
 */

const SECTION = 'SurfacesBench';

interface Journal {
    evenements: string[];
    tri?: unknown;
    ouverts?: number[];
}

async function output(page: Page, id: string): Promise<Journal> {
    return JSON.parse((await benchOutput(page, id).textContent()) ?? 'null') as Journal;
}

async function rippleDone(page: Page): Promise<void> {
    await expect(page.locator('.kit-ripple__animation')).toHaveCount(0);
}

test.describe('Comportement — surfaces', () => {
    test.beforeEach(async ({ page }) => {
        await openBench(page, SECTION);
    });

    test('liste de menu : rôles et tabindex, clic, élément désactivé inerte', async ({ page }) => {
        const stage = benchStage(page, 'list--menu-compte');
        const items = stage.locator('.app-list-item');
        await expect(items).toHaveCount(4);
        const attributs = await stage
            .locator('.app-list, .app-list-item')
            .evaluateAll((els) =>
                els.map((el) => [el.getAttribute('role'), el.getAttribute('tabindex'), el.getAttribute('aria-disabled')].join('|'))
            );
        // Liste focusable (0), éléments en tabindex -2 (focus par les flèches) ; l'élément désactivé est annoncé comme tel
        // et hors du clavier.
        expect(attributs).toEqual(['list|0|', 'listitem|-1|true', 'listitem|-2|', 'listitem|-2|', 'listitem|-2|']);
        await expect(items.nth(0)).toHaveClass(/app-list-item--disabled/);

        await items.nth(1).click();
        await rippleDone(page);
        await items.nth(0).click({ force: true });
        await rippleDone(page);
        expect((await output(page, 'list--menu-compte')).evenements).toEqual(['click:restore']);
    });

    test('liste de menu : clavier (Tab, flèches, Entrée, Espace)', async ({ page }) => {
        const stage = benchStage(page, 'list--menu-compte');
        const actif = () =>
            page.evaluate(() => {
                const el = document.activeElement as HTMLElement | null;
                return el ? `${el.className.split(' ')[0]}:${(el.textContent ?? '').trim().slice(0, 12)}` : '';
            });
        const trace: string[] = [];
        await stage.locator('.app-list').focus();
        trace.push(await actif());
        for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'End', 'Home', 'Enter', ' ', 'Tab']) {
            await page.keyboard.press(key);
            trace.push(`${key}=${await actif()}`);
        }
        await rippleDone(page);
        // Le focus reste sur la liste ; les flèches sautent l'élément désactivé, Début / Fin vont aux extrêmes actifs,
        // Entrée et Espace déclenchent le clic, Tab sort de la liste (élément focusable suivant de la page).
        expect(trace).toEqual([
            'app-list:ArchiverLe c',
            'ArrowDown=app-list-item:Restaurer',
            'ArrowDown=app-list-item:Supprimer',
            'ArrowDown=app-list-item:Quitter',
            'ArrowUp=app-list-item:Supprimer',
            'End=app-list-item:Quitter',
            'Home=app-list-item:Restaurer',
            'Enter=app-list-item:Restaurer',
            ' =app-list-item:Restaurer',
            'Tab=app-list-item:chloe.mAmie '
        ]);
        expect((await output(page, 'list--menu-compte')).evenements).toEqual(['click:restore', 'click:restore']);
    });

    test('élément d’ami (AppListItem link) : focusable, Entrée sans navigation', async ({ page }) => {
        const item = benchStage(page, 'list-item--ami').locator('.app-list-item');
        await expect(item).toHaveClass(/app-list-item--link/);
        await expect(item).toHaveAttribute('tabindex', '0');
        await expect(item).toHaveAttribute('data-friendship-id', 'FSCHLOE');
        const url = page.url();
        await item.focus();
        await page.keyboard.press('Enter');
        await item.click();
        await rippleDone(page);
        expect(page.url()).toBe(url);
        await expect(benchStage(page, 'list-item--ami-mis-en-avant').locator('.app-list-item')).toHaveClass(/bg-lightprimary/);
    });

    test('panneaux : titre bouton avec aria-expanded, Entrée et Espace ouvrent et ferment, un seul ouvert', async ({ page }) => {
        const stage = benchStage(page, 'expansion--ferme');
        const titres = stage.locator('.app-expansion-panel-title');
        await expect(titres).toHaveCount(3);
        for (let index = 0; index < 3; index += 1) {
            await expect(titres.nth(index)).toHaveJSProperty('tagName', 'BUTTON');
            await expect(titres.nth(index)).toHaveAttribute('aria-expanded', 'false');
        }
        // Contenu non rendu tant que le panneau est fermé.
        await expect(stage.locator('.app-expansion-panel-text__wrapper')).toHaveCount(0);

        await titres.nth(0).focus();
        await page.keyboard.press('Enter');
        await expect(titres.nth(0)).toHaveAttribute('aria-expanded', 'true');
        await expect(stage.locator('.app-expansion-panel-text__wrapper')).toHaveCount(1);
        await expect(stage.getByText('sans publicité ni revente de données')).toBeVisible();

        await page.keyboard.press('Tab');
        await expect(titres.nth(1)).toBeFocused();
        await page.keyboard.press(' ');
        await expect(titres.nth(1)).toHaveAttribute('aria-expanded', 'true');
        await expect(titres.nth(0)).toHaveAttribute('aria-expanded', 'false');

        await page.keyboard.press('Enter');
        await expect(titres.nth(1)).toHaveAttribute('aria-expanded', 'false');
        await rippleDone(page);
    });

    test('panneaux multiple : plusieurs ouverts ; v-model lié', async ({ page }) => {
        const titres = benchStage(page, 'expansion--multiple').locator('.app-expansion-panel-title');
        await titres.nth(0).click();
        await titres.nth(1).click();
        await expect(titres.nth(0)).toHaveAttribute('aria-expanded', 'true');
        await expect(titres.nth(1)).toHaveAttribute('aria-expanded', 'true');

        const lies = benchStage(page, 'expansion--ouvert').locator('.app-expansion-panel-title');
        expect((await output(page, 'expansion--ouvert')).ouverts).toEqual([0]);
        await lies.nth(2).click();
        await expect.poll(async () => (await output(page, 'expansion--ouvert')).ouverts).toEqual([0, 2]);
        await lies.nth(0).click();
        await expect.poll(async () => (await output(page, 'expansion--ouvert')).ouverts).toEqual([2]);
        await rippleDone(page);
    });

    test('panneau désactivé : bouton désactivé, clic sans effet, sauté par Tab', async ({ page }) => {
        const titres = benchStage(page, 'expansion--desactive').locator('.app-expansion-panel-title');
        await expect(titres.nth(1)).toBeDisabled();
        await titres.nth(1).click({ force: true });
        await expect(titres.nth(1)).toHaveAttribute('aria-expanded', 'false');
        await titres.nth(0).focus();
        await page.keyboard.press('Tab');
        await expect(titres.nth(2)).toBeFocused();
    });

    test('défilement virtuel : seuls les éléments visibles sont rendus, le défilement les remplace', async ({ page }) => {
        const stage = benchStage(page, 'virtual--comptes');
        const scroller = stage.locator('.app-virtual-scroll');
        const rendus = stage.locator('.accounts-list__virtual-item');
        await expect(scroller).toHaveCSS('height', '520px');
        const avant = await rendus.count();
        expect(avant).toBeGreaterThan(2);
        expect(avant).toBeLessThan(30);
        await expect(stage.getByText('Compte n° 1', { exact: true })).toBeVisible();
        await expect(stage.getByText('Compte n° 30', { exact: true })).toHaveCount(0);
        expect(await scroller.evaluate((el) => el.scrollHeight)).toBe(30 * 196);

        await scroller.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
        await expect(stage.getByText('Compte n° 30', { exact: true })).toBeVisible();
        await expect(stage.getByText('Compte n° 1', { exact: true })).toHaveCount(0);
        expect(await rendus.count()).toBeLessThan(30);
    });

    test('tableau : en-têtes, aria-sort, tri au clic et au clavier, flèches hors tabulation', async ({ page }) => {
        const stage = benchStage(page, 'app-board--tableau');
        const entetes = stage.locator('thead th');
        await expect(entetes.nth(0)).toHaveAttribute('scope', 'col');
        await expect(entetes.nth(0)).toHaveAttribute('aria-sort', 'ascending');
        await expect(entetes.nth(1)).toHaveAttribute('aria-sort', 'none');
        await expect(entetes.nth(3)).not.toHaveAttribute('aria-sort', /.*/);
        await expect(stage.locator('button.app-data-table__arrow').first()).toHaveAttribute('tabindex', '-1');
        await expect(stage.locator('.app-data-table__arrows').first()).toHaveAttribute('aria-hidden', 'true');

        const libelle = stage.locator('button.app-data-table__label').first();
        await libelle.click();
        await expect(entetes.nth(0)).toHaveAttribute('aria-sort', 'descending');
        await expect(stage.locator('tbody tr').first()).toContainText('Visa Postfinance');

        await libelle.focus();
        await page.keyboard.press('Tab');
        await expect(stage.locator('button.app-data-table__label').nth(1)).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(entetes.nth(1)).toHaveAttribute('aria-sort', 'ascending');
        await expect(entetes.nth(0)).toHaveAttribute('aria-sort', 'none');

        await entetes.nth(1).locator('button.app-data-table__arrow').first().click();
        await entetes.nth(1).locator('button.app-data-table__arrow').last().click();
        await expect(entetes.nth(1)).toHaveAttribute('aria-sort', 'descending');
        expect((await output(page, 'app-board--tableau')).evenements).toEqual([
            'sort:labelDesc',
            'sort:typeAsc',
            'sort:typeAsc',
            'sort:typeDesc'
        ]);
    });

    test('tableau : double-clic sur une ligne = modifier, sauf sur un bouton ; boutons d’action', async ({ page }) => {
        const stage = benchStage(page, 'app-board--tableau');
        const ligne = stage.locator('tbody tr').first();
        await ligne.locator('td').nth(1).dblclick();
        await ligne.locator('.su-orb').first().dblclick();
        await ligne.locator('.su-orb').last().click();
        expect((await output(page, 'app-board--tableau')).evenements).toEqual(['edit:PM3', 'edit:PM3', 'edit:PM3', 'delete:PM3']);
    });

    test('tableau avec intitulé : région nommée focusable, caption, aucun tri actif', async ({ page }) => {
        const stage = benchStage(page, 'app-data-table--sans-tri');
        const region = stage.getByRole('region', { name: 'Dépenses par catégorie' });
        await expect(region).toHaveAttribute('tabindex', '0');
        await expect(stage.locator('caption')).toHaveText('Dépenses par catégorie');
        await expect(stage.locator('thead th').nth(0)).toHaveAttribute('aria-sort', 'none');
        await expect(stage.locator('thead th').nth(1)).not.toHaveAttribute('aria-sort', /.*/);
        await expect(stage.locator('thead th').nth(2)).toHaveClass(/is-right/);
        await stage.locator('button.app-data-table__label').first().click();
        await stage.locator('button.app-data-table__label').first().click();
        expect((await output(page, 'app-data-table--sans-tri')).evenements).toEqual(['sort:nom:asc', 'sort:nom:desc']);
        await expect(stage.locator('button.app-data-table__arrow.is-active')).toHaveCount(1);
    });

    test('plateau au téléphone : icône seule dans l’encoche, boutons nommés @mobile', async ({ page }) => {
        const stage = benchStage(page, 'app-board--tableau');
        const creer = stage.locator('.app-board__primary');
        await expect(creer).toHaveAccessibleName(/.+/);
        const phone = (page.viewportSize()?.width ?? 1280) < 768;
        // Au téléphone, le libellé (1 px, rogné) n'est plus que le nom lu par les lecteurs d'écran.
        const label = await creer.locator('.app-board__label').boundingBox();
        if (phone) expect(label?.width).toBe(1);
        else expect(label?.width).toBeGreaterThan(20);
        // AppDataTable : défilement natif sous md (smAndDown), perfect-scrollbar au-dessus.
        const scroll = stage.locator('.app-data-table__scroll');
        if (phone) await expect(scroll).toHaveClass(/app-data-table__scroll--native/);
        else await expect(scroll).toHaveClass(/\bps\b/);
    });
});
