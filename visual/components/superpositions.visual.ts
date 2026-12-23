import type { Locator, Page } from '@playwright/test';
import {
    benchCaseIds,
    benchStage,
    expect,
    forceState,
    openBench,
    scrollLikeApp,
    settle,
    snap,
    snapElement,
    snapScrolled,
    sweepSection,
    test,
    type BenchThemeName,
    type ForcedState
} from '../support/bench';

/**
 * Galerie des superpositions : AppMenu (chaque couple position / décalage de l'application, voile, bords de l'écran,
 * placement après défilement), AppTooltip, AppModalBase / AppModalTabs / AppConfirmationModal (AppDialog), surcouches
 * empilées, AppBottomSheet, AppOverlay contenu. Les surcouches sont téléportées dans body : états ouverts capturés
 * sur la page entière (`snap`). Tests `@mobile` : rendus aussi à 320 px (plein écran, panneau du bas, voile léger).
 */

const SECTION = 'SuperpositionsBench';

function isPhone(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) < 768;
}

async function openForOverlays(page: Page, theme?: BenchThemeName): Promise<void> {
    await openBench(page, SECTION, theme ? { theme } : {});
    await scrollLikeApp(page);
}

/** Place un cas en haut (au milieu, en bas) de l'écran : cadrage identique d'un passage à l'autre. */
async function showCase(page: Page, id: string, block: 'start' | 'center' | 'end' = 'start'): Promise<Locator> {
    await page.locator(`[data-bench="${id}"]`).evaluate((el, where) => el.scrollIntoView({ block: where }), block);
    return benchStage(page, id);
}

/** Survol, focus clavier, appui forcés sur `target`, capture de la scène du cas. */
async function snapForced(page: Page, id: string, target: Locator, name: string, states: ForcedState[][]): Promise<void> {
    for (const forced of states) {
        const release = await forceState(target, forced);
        await snapElement(benchStage(page, id), `${name}--${forced.at(-1)}`, { aria: false });
        await release();
    }
}

const ALL_FORCED: ForcedState[][] = [['hover'], ['focus', 'focus-visible'], ['active']];

/** Activateur principal d'un cas de menu. */
function menuTrigger(page: Page, id: string): Locator {
    return benchStage(page, id).locator('[aria-controls^="app-menu-"]').first();
}

/** Contenu du menu commandé par `trigger` (aria-controls → racine `.app-overlay` téléportée). */
async function menuContent(trigger: Locator): Promise<Locator> {
    const controls = await trigger.getAttribute('aria-controls');
    expect(controls, 'aria-controls').toMatch(/^app-menu-/);
    return trigger.page().locator(`[id="${controls}"] > .app-overlay__content`);
}

async function openMenu(trigger: Locator): Promise<Locator> {
    await trigger.click();
    const content = await menuContent(trigger);
    await expect(content).toBeVisible();
    return content;
}

async function closeWithEscape(page: Page, overlay: Locator): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(overlay).toBeHidden();
}

/**
 * Attend qu'aucune boîte de dialogue ne reste dans la page (transition de sortie finie, contenu retiré) : `after-leave`
 * est noté sous le cas à ce moment-là, la case grandit et décale les cas voisins. Ouvrir la suivante avant ferait
 * varier le fond de page capturé derrière le voile.
 */
async function dialogsGone(page: Page): Promise<void> {
    await expect(page.locator('.app-dialog')).toHaveCount(0);
    await settle(page);
}

/** Boîte de dialogue active la plus haute (modale, confirmation, panneau du bas). */
function topDialog(page: Page): Locator {
    return page.locator('.app-dialog.app-overlay--active > .app-overlay__content').last();
}

async function openDialog(page: Page, id: string, button?: string): Promise<Locator> {
    const stage = await showCase(page, id);
    const trigger = button ? stage.getByRole('button', { name: button, exact: true }) : stage.getByRole('button').first();
    await trigger.click();
    const dialog = topDialog(page);
    await expect(dialog).toBeVisible();
    // Transition d'entrée finie : une infobulle ouverte ensuite se place sur la position finale de son activateur.
    await settle(page);
    return dialog;
}

/** Géométrie d'un élément (fenêtre). */
function box(locator: Locator): Promise<{ top: number; right: number; bottom: number; left: number }> {
    return locator.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left };
    });
}

/** Menus ouverts au clic : cas, nom de la capture (survol d'une entrée en plus pour certains). */
const MENU_CASES: ReadonlyArray<{ id: string; hover?: string }> = [
    { id: 'menu--actions-ligne', hover: '.su-menu-item' },
    { id: 'menu--actions-decalage-8', hover: '.su-menu-item' },
    { id: 'menu--liste-compacte', hover: '.app-list-item:not(.app-list-item--disabled)' },
    { id: 'menu--creation-voile' },
    { id: 'menu--creation-voile-compact' },
    { id: 'menu--recherche' },
    { id: 'menu--recherche-voile' },
    { id: 'menu--action-groupee', hover: '.su-menu-item' },
    { id: 'menu--echeance', hover: '.su-menu-item' },
    { id: 'menu--liste-choix', hover: '[role="option"]:not(.is-selected)' },
    { id: 'menu--filtre' },
    { id: 'menu--filtre-panneau-mobile' },
    { id: 'menu--en-tete-nouveau', hover: '.su-menu-item' },
    { id: 'menu--en-tete-profil', hover: '.su-menu-item' },
    { id: 'menu--en-tete-notifications' },
    { id: 'menu--en-tete-raccourcis', hover: 'a.shortcuts__link' },
    { id: 'menu--largeur-libre-fin' },
    { id: 'menu--largeur-libre-debut' },
    { id: 'menu--longue-liste' }
];

test.describe('Banc — superpositions', () => {
    test('balayage : cas au repos, 12 thèmes, allemand', async ({ page }) => {
        test.setTimeout(30 * 60_000);
        await sweepSection(page, SECTION);
    });

    test('états forcés des activateurs : survol, focus clavier, appui', async ({ page }) => {
        await openBench(page, SECTION);
        for (const id of [
            'menu--actions-ligne',
            'menu--liste-compacte',
            'menu--creation-voile',
            'menu--creation-voile-compact',
            'menu--recherche',
            'menu--recherche-voile',
            'menu--action-groupee',
            'menu--echeance',
            'menu--liste-choix',
            'menu--en-tete-nouveau',
            'menu--en-tete-profil',
            'menu--en-tete-raccourcis',
            'menu--largeur-libre-fin'
        ]) {
            await snapForced(page, id, menuTrigger(page, id), id, ALL_FORCED);
        }
        // Filtre déroulant (bouton tonal) et liste désactivée (activateur toujours actif).
        const filter = benchStage(page, 'menu--filtre').getByRole('button');
        await snapForced(page, 'menu--filtre', filter, 'menu--filtre', ALL_FORCED);
        const disabled = benchStage(page, 'menu--liste-choix-desactivee').getByRole('button');
        await snapForced(page, 'menu--liste-choix-desactivee', disabled, 'menu--liste-choix-desactivee', [['hover']]);
        // Infobulles : boutons « inactifs » (aria-disabled) et aide d'une case.
        const inactive = benchStage(page, 'infobulle--bouton-inactif').getByRole('button');
        for (const [index, name] of ['archiver', 'supprimer'].entries()) {
            await snapForced(page, 'infobulle--bouton-inactif', inactive.nth(index), `infobulle--bouton-inactif--${name}`, ALL_FORCED);
        }
        const help = benchStage(page, 'infobulle--aide').getByRole('button');
        await snapForced(page, 'infobulle--aide', help, 'infobulle--aide', [['hover'], ['focus', 'focus-visible']]);
    });

    test('menus ouverts : chaque position et décalage, survol d’une entrée @mobile', async ({ page }) => {
        await openForOverlays(page);
        for (const { id, hover } of MENU_CASES) {
            await showCase(page, id);
            const content = await openMenu(menuTrigger(page, id));
            await snap(page, `${id}--ouvert`);
            if (hover && !isPhone(page)) {
                await content.locator(hover).first().hover();
                await snap(page, `${id}--ouvert--survol`, { aria: false });
                await page.mouse.move(0, 0);
            }
            await closeWithEscape(page, content);
        }
    });

    test('menus au clavier : flèche bas sur l’activateur ouvert, focus sur la première entrée', async ({ page }) => {
        await openForOverlays(page);
        for (const id of ['menu--actions-ligne', 'menu--liste-compacte', 'menu--en-tete-profil']) {
            await showCase(page, id);
            const trigger = menuTrigger(page, id);
            const content = await openMenu(trigger);
            await page.mouse.move(0, 0);
            // Flèche bas sur l'activateur fermé : le menu s'ouvre mais le focus reste dehors ; ouvert, elle entre dedans.
            await page.keyboard.press('ArrowDown');
            await expect.poll(() => content.evaluate((el) => el.contains(document.activeElement))).toBe(true);
            await snap(page, `${id}--ouvert--clavier`, { aria: false });
            await closeWithEscape(page, content);
            await expect(trigger).toBeFocused();
        }
    });

    test('menus aux bords de l’écran : se retourne, se décale @mobile', async ({ page }) => {
        await openForOverlays(page);
        const stage = await showCase(page, 'menu--bords');
        for (const [name, trigger] of [
            ['gauche', stage.getByRole('button', { name: 'Actions au bord gauche' })],
            // Nommé par son texte : son nom accessible change quand le menu est ouvert (aria-owns), repéré par sa classe.
            ['centre', stage.locator('button.su-btn')],
            ['droite', stage.getByRole('button', { name: 'Recherche au bord droit' })]
        ] as const) {
            const content = await openMenu(trigger);
            await snap(page, `menu--bords--${name}`);
            await closeWithEscape(page, content);
        }
    });

    test('menus près du bas de l’écran : ouverts au-dessus de l’activateur @mobile', async ({ page }) => {
        await openForOverlays(page);
        await scrollLikeApp(page, { space: 'before' });
        for (const id of ['menu--actions-ligne', 'menu--echeance', 'menu--liste-choix', 'menu--longue-liste']) {
            await showCase(page, id, 'end');
            const trigger = menuTrigger(page, id);
            const content = await openMenu(trigger);
            await snap(page, `${id}--ouvert--bas-ecran`, { aria: false });
            await closeWithEscape(page, content);
        }
    });

    test('placement après défilement : le menu suit son activateur, le voile reste @mobile', async ({ page }) => {
        await openForOverlays(page);
        await scrollLikeApp(page, { space: 'before' });
        const main = page.locator('.visual-bench__main');
        // Écart attendu une fois recollé (décalage de l'application ; 6,5 px arrondi pour l'échéance). Avant le défilement,
        // à 320 px, le menu de création (voile) peut être remonté faute de place : l'écart d'avant n'est pas la référence.
        for (const [id, offset] of [
            ['menu--actions-ligne', 4],
            ['menu--echeance', 7],
            ['menu--creation-voile', 8]
        ] as const) {
            await showCase(page, id, 'center');
            const trigger = menuTrigger(page, id);
            const content = await openMenu(trigger);
            await snap(page, `${id}--defile--avant`, { aria: false });
            const gap = async () => {
                const [menu, anchor] = await Promise.all([box(content), box(trigger)]);
                return Math.round(menu.top - anchor.bottom);
            };
            const anchorBefore = await box(trigger);
            await main.evaluate((el) => el.scrollBy({ top: 120 }));
            expect((await box(trigger)).top).toBeCloseTo(anchorBefore.top - 120, 0);
            // Le menu se replace sur l'événement de défilement : attendre qu'il ait rejoint l'activateur.
            await expect.poll(gap, { message: `${id} : menu recollé à l’activateur` }).toBe(offset);
            await snap(page, `${id}--defile--apres`, { aria: false });
            await closeWithEscape(page, content);
        }
    });

    test('infobulles : survol, interactive, aide d’une case', async ({ page }) => {
        await openForOverlays(page);
        let stage = await showCase(page, 'infobulle--bouton-inactif');
        for (const [index, name] of ['archiver', 'supprimer'].entries()) {
            await stage.getByRole('button').nth(index).hover();
            const tip = page.locator('.app-tooltip.app-overlay--active > .app-overlay__content');
            await expect(tip).toBeVisible();
            await snap(page, `infobulle--bouton-inactif--${name}`);
            await page.mouse.move(0, 0);
            await expect(tip).toBeHidden();
        }

        stage = await showCase(page, 'infobulle--aide');
        await stage.getByRole('button').hover();
        const tip = page.locator('.app-tooltip.app-overlay--active > .app-overlay__content');
        await expect(tip).toBeVisible();
        await snap(page, 'infobulle--aide--survol');
        // interactive : la souris passe sur l'infobulle sans la fermer.
        await tip.hover();
        await expect(tip).toBeVisible();
        await snap(page, 'infobulle--aide--survol-infobulle', { aria: false });
        await page.mouse.move(0, 0);
        await expect(tip).toBeHidden();

        // Focus clavier : l'aide s'ouvre aussi.
        await stage.getByRole('button').focus();
        await expect(tip).toBeVisible();
        await snap(page, 'infobulle--aide--focus', { aria: false });
        await closeWithEscape(page, tip);
    });

    test('modales : chaque mise en page (dialogue, plein écran, panneau du bas) @mobile', async ({ page }) => {
        await openForOverlays(page);
        for (const id of [
            'modale--statique',
            'modale--panneau-bas',
            'modale--panneau-bas-hauteur-fixe',
            'modale--hauteur-fixe',
            'modale--sans-pied',
            'modale--non-persistante'
        ]) {
            const dialog = await openDialog(page, id);
            await page.mouse.move(0, 0);
            await snap(page, `${id}--ouvert`);
            await dialog.getByRole('button', { name: 'Fermer', exact: true }).first().click();
            await dialogsGone(page);
        }

        // Formulaire long : corps défilant (perfect-scrollbar sur grand écran, natif sur téléphone), parcouru écran par écran.
        const form = await openDialog(page, 'modale--formulaire');
        await snapScrolled(page, 'modale--formulaire--ouvert', { container: form.locator('.app-modal-base__body') });
        await form.getByRole('button', { name: 'Fermer', exact: true }).click();
        await dialogsGone(page);
    });

    test('modale à onglets : onglets, panneau défilant, onglet désactivé @mobile', async ({ page }) => {
        await openForOverlays(page);
        const dialog = await openDialog(page, 'modale--onglets');
        await snapScrolled(page, 'modale--onglets--ouvert', { container: dialog.locator('.app-modal-panel-scroll').first() });
        await dialog.getByRole('button', { name: 'Valorisations' }).click();
        await expect(dialog.getByText('24 500.00 CHF')).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'modale--onglets--valorisations');
        // Onglet inactif : survol et focus clavier forcés, capture de la modale (téléportée hors de la scène du cas).
        const tab = dialog.getByRole('button', { name: 'Relevés' });
        for (const forced of [['hover'], ['focus', 'focus-visible']] as ForcedState[][]) {
            const release = await forceState(tab, forced);
            await snapElement(dialog, `modale--onglets--onglet--${forced.at(-1)}`, { aria: false });
            await release();
        }
    });

    test('surcouches empilées : menu dans une modale, confirmation par-dessus @mobile', async ({ page }) => {
        await openForOverlays(page);
        const dialog = await openDialog(page, 'modale--empilees');
        const menu = await openMenu(dialog.locator('[aria-controls^="app-menu-"]'));
        await snap(page, 'modale--empilees--menu');
        await menu.getByRole('button', { name: 'Supprimer' }).click();
        await expect(menu).toBeHidden();
        const confirmation = topDialog(page);
        await expect(confirmation.locator('.app-confirmation-modal')).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'modale--empilees--confirmation');
        await confirmation.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirmation.locator('.app-confirmation-modal')).toHaveCount(0);

        // Non persistantes : aide (infobulle) dans la modale, puis confirmation.
        await openForOverlays(page);
        const loose = await openDialog(page, 'modale--empilees-non-persistantes');
        await loose.locator('.tax-help__btn').hover();
        const tip = page.locator('.app-tooltip.app-overlay--active > .app-overlay__content');
        await expect(tip).toBeVisible();
        await snap(page, 'modale--empilees-non-persistantes--aide', { aria: false });
        await page.mouse.move(0, 0);
        await expect(tip).toBeHidden();
        await loose.getByRole('button', { name: 'Supprimer' }).click();
        await expect(topDialog(page).locator('.app-confirmation-modal')).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'modale--empilees-non-persistantes--confirmation');
    });

    test('confirmations : couleurs, sans message, pied et libellés remplacés @mobile', async ({ page }) => {
        await openForOverlays(page);
        for (const id of [
            'confirmation--defaut',
            'confirmation--danger',
            'confirmation--avertissement',
            'confirmation--sans-message',
            'confirmation--pied-personnalise',
            'confirmation--libelles'
        ]) {
            const dialog = await openDialog(page, id);
            await page.mouse.move(0, 0);
            await snap(page, `${id}--ouvert`);
            await dialog.getByRole('button', { name: 'Fermer', exact: true }).click();
            await dialogsGone(page);
        }
        // Survol et focus clavier des boutons du pied.
        const dialog = await openDialog(page, 'confirmation--danger');
        await page.mouse.move(0, 0);
        for (const name of ['Annuler', 'Supprimer']) {
            const button = dialog.getByRole('button', { name, exact: true });
            for (const forced of [['hover'], ['focus', 'focus-visible']] as ForcedState[][]) {
                const release = await forceState(button, forced);
                await snapElement(dialog, `confirmation--danger--${name.toLowerCase()}--${forced.at(-1)}`, { aria: false });
                await release();
            }
        }
        await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
        await dialogsGone(page);

        // En cours (loading) : ni bouton ni fermeture ; la confirmation reste ouverte jusqu'au rechargement.
        await openDialog(page, 'confirmation--chargement');
        await page.mouse.move(0, 0);
        await snap(page, 'confirmation--chargement--ouvert');
    });

    test('panneaux du bas : filtres, liste longue défilante @mobile', async ({ page }) => {
        await openForOverlays(page);
        const sheet = await openDialog(page, 'panneau-bas--filtres');
        await page.mouse.move(0, 0);
        await snap(page, 'panneau-bas--filtres--ouvert');
        await sheet.getByRole('button', { name: 'Terminé' }).click();
        await dialogsGone(page);

        const long = await openDialog(page, 'panneau-bas--liste-longue');
        await snapScrolled(page, 'panneau-bas--liste-longue--ouvert', { container: long.locator('.app-board-sheet') });
        await closeWithEscape(page, long);
    });

    test('barre d’onglets mobile (MobileTabBar) : onglets survolés, focus, appui ; ajout rapide ouvert, clair et sombre @mobile', async ({
        page
    }) => {
        test.skip(!isPhone(page), 'barre d’onglets : affichée sous 768 px seulement (le balayage montre la scène vide)');
        const id = 'barre-onglets--mobile';
        for (const theme of ['BLUE_THEME', 'DARK_BLUE_THEME'] as const) {
            const dark = theme === 'DARK_BLUE_THEME' ? '--sombre' : '';
            await openForOverlays(page, theme);
            const stage = await showCase(page, id);
            const add = stage.getByRole('button', { name: 'Ajouter', exact: true });
            if (!dark) {
                await snapForced(page, id, stage.getByRole('button', { name: 'Accueil', exact: true }), `${id}--onglet`, ALL_FORCED);
                await snapForced(page, id, add, `${id}--ajouter`, ALL_FORCED);
            }
            await add.click();
            const sheet = topDialog(page);
            await expect(sheet).toBeVisible();
            await settle(page);
            await page.mouse.move(0, 0);
            await snap(page, `${id}--ajout-rapide${dark}`, { aria: !dark });
            if (!dark) {
                await snapElement(stage, `${id}--ajout-ouvert`, { aria: false });
                const release = await forceState(sheet.getByRole('button', { name: 'Transaction', exact: true }), [
                    'focus',
                    'focus-visible'
                ]);
                await snap(page, `${id}--ajout-rapide--focus-tuile`, { aria: false });
                await release();
            }
            await sheet.getByRole('button', { name: 'Fermer' }).click();
            await dialogsGone(page);
        }
    });

    test('surcouche contenue : connexion en cours dans son panneau', async ({ page }) => {
        await openForOverlays(page);
        const stage = await showCase(page, 'surcouche--connexion');
        await stage.getByRole('button', { name: 'Simuler la connexion' }).click();
        await expect(stage.locator('.app-overlay--active')).toBeVisible();
        await page.mouse.move(0, 0);
        await snapElement(stage, 'surcouche--connexion--active');
    });

    test('états ouverts en sombre', async ({ page }) => {
        await openForOverlays(page, 'DARK_BLUE_THEME');
        for (const id of ['menu--actions-ligne', 'menu--creation-voile', 'menu--liste-choix', 'menu--en-tete-profil']) {
            await showCase(page, id);
            const content = await openMenu(menuTrigger(page, id));
            await snap(page, `${id}--ouvert--sombre`, { aria: false });
            await closeWithEscape(page, content);
        }
        let stage = await showCase(page, 'infobulle--aide');
        await stage.getByRole('button').hover();
        await expect(page.locator('.app-tooltip.app-overlay--active > .app-overlay__content')).toBeVisible();
        await snap(page, 'infobulle--aide--survol--sombre', { aria: false });
        await page.mouse.move(0, 0);

        for (const [id, close] of [
            ['modale--statique', 'Fermer'],
            ['confirmation--danger', 'Annuler'],
            ['panneau-bas--filtres', 'Terminé']
        ] as const) {
            const dialog = await openDialog(page, id);
            await page.mouse.move(0, 0);
            await snap(page, `${id}--ouvert--sombre`, { aria: false });
            await dialog.getByRole('button', { name: close, exact: true }).click();
            await dialogsGone(page);
        }

        stage = await showCase(page, 'surcouche--connexion');
        await stage.getByRole('button', { name: 'Simuler la connexion' }).click();
        await expect(stage.locator('.app-overlay--active')).toBeVisible();
        await page.mouse.move(0, 0);
        await snapElement(stage, 'surcouche--connexion--active--sombre', { aria: false });
    });

    test('téléphone : cas au repos (activateurs tactiles, en-tête 36 px) @mobile', async ({ page }) => {
        test.skip(!isPhone(page), 'rendu propre au téléphone : le balayage couvre le grand écran');
        await openBench(page, SECTION);
        for (const id of await benchCaseIds(page)) {
            await snapElement(benchStage(page, id), `${id}--telephone`);
        }
    });
});
