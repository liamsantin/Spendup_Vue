import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, scrollToStart, settle, snap, type SnapOptions, test, untilStill } from '../support/bench';

/**
 * Banc visuel — zone « finances » : comptes, transactions, mois, moyens de paiement, banques, imports, récurrences.
 * Chaque test ouvre une page de la démo puis une poignée de ses états (menus, modales, listes, calendriers,
 * confirmations) : les tests restent courts, la machine du banc est partagée. Voir docs/runbooks/visual-bench.md.
 *
 * Écarts aux aides partagées, signalés au rapport de la phase 0 :
 * - calendriers ouverts au clavier (Flèche bas) et entrées de menu choisies par `chooseMenuEntry` : écrits quand
 *   l'horloge du banc figeait aussi Date.now() (Vue n'exécutait alors que le premier gestionnaire d'un même
 *   événement : le clic sur le champ n'atteignait pas l'activateur du menu, le menu restait ouvert derrière la
 *   modale) ; ils restent valables avec l'horloge du socle du 2026-12-15 ;
 * - captures après la fin de l'état « en défilement » de perfect-scrollbar (rail affiché une seconde après
 *   chaque défilement, sur une minuterie) : `snapScreens` reprend `snapScrolled` avec cette attente, choisit
 *   le conteneur par sa surface visible et écarte la souris.
 */

/** Largeur de la fenêtre du projet (états propres à une largeur). */
function viewportWidth(page: Page): number {
    return page.viewportSize()?.width ?? 1280;
}

/** `smAndDown` (< 960 px) : menus « … », modales plein écran ou en panneau bas, défilement natif. */
function isCompact(page: Page): boolean {
    return viewportWidth(page) < 960;
}

/** Point de rupture du layout (≤ 767 px) : cartes au lieu des tableaux, filtres repliés, barre du bas. */
function isMobile(page: Page): boolean {
    return viewportWidth(page) <= 767;
}

/** Attend que perfect-scrollbar ait retiré son état « en défilement » (rail visible une seconde). */
async function scrollbarsAtRest(page: Page): Promise<void> {
    await expect(page.locator('.ps--scrolling-y, .ps--scrolling-x')).toHaveCount(0);
}

/** `snap` une fois les barres de défilement au repos. */
async function shot(page: Page, name: string): Promise<void> {
    await scrollbarsAtRest(page);
    await snap(page, name);
}

const SCROLLER = 'data-finances-scroller';

/**
 * Comme `snapScrolled` (mêmes écrans, mêmes noms `<name>`, `<name>--defile-N`, ARIA et axe sur le premier) :
 * souris écartée (pas de survol qui dépende du dernier clic), défile le conteneur qui défile ayant la plus
 * grande surface visible dans la fenêtre (ou `container`), attend après chaque défilement le retour au repos
 * des barres de défilement, puis capture. Surface visible et non surface totale : sous 960 px, le rail de
 * navigation fermé (hors écran) défile aussi et l'emporterait sur la page.
 */
async function snapScreens(
    page: Page,
    name: string,
    container?: Locator,
    tolerance: Pick<SnapOptions, 'maxDiffPixels'> = {}
): Promise<void> {
    await moveMouseAway(page);
    await settle(page);
    if (container) {
        await container.evaluate((el, attribute) => el.setAttribute(attribute, ''), SCROLLER);
    } else {
        await page.evaluate((attribute) => {
            const visibleArea = (el: Element): number => {
                if (el === document.scrollingElement) return window.innerWidth * window.innerHeight;
                if (getComputedStyle(el).visibility === 'hidden') return 0;
                const rect = el.getBoundingClientRect();
                const width = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0);
                const height = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
                return width > 0 && height > 0 ? width * height : 0;
            };
            const candidates = [document.scrollingElement, ...Array.from(document.querySelectorAll('*'))].filter((el): el is Element => {
                if (!el) return false;
                if (el.scrollHeight <= el.clientHeight + 1 || el.clientHeight < 100) return false;
                if (visibleArea(el) === 0) return false;
                if (el === document.scrollingElement) return true;
                if (el.classList.contains('ps')) return true;
                const overflow = getComputedStyle(el).overflowY;
                return overflow === 'auto' || overflow === 'scroll';
            });
            candidates.sort((a, b) => visibleArea(b) - visibleArea(a));
            (candidates[0] ?? document.scrollingElement ?? document.documentElement).setAttribute(attribute, '');
        }, SCROLLER);
    }
    const scroller = page.locator(`[${SCROLLER}]`).first();
    let screens = 0;
    try {
        let previous = -1;
        for (let index = 0; index < 40; index += 1) {
            const top = await scroller.evaluate((el, step) => {
                el.scrollTop = step * el.clientHeight;
                return el.scrollTop;
            }, index);
            if (top === previous) break;
            previous = top;
            screens += 1;
            await scrollbarsAtRest(page);
            await snap(page, index === 0 ? name : `${name}--defile-${index}`, { aria: index === 0, ...tolerance });
            const done = await scroller.evaluate((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
            if (done) break;
        }
    } finally {
        await scroller.evaluate((el, attribute) => {
            el.scrollTop = 0;
            el.removeAttribute(attribute);
        }, SCROLLER);
        await scrollbarsAtRest(page);
    }
    expect.soft(screens, `écrans de ${name}`).toBeGreaterThan(0);
}

/**
 * Capture d'une modale, souris écartée : écran par écran quand son corps défile (élément défilant le plus
 * long), sinon l'écran visible.
 */
async function snapDialog(page: Page, dialog: Locator, name: string): Promise<void> {
    await expect(dialog).toBeVisible();
    await moveMouseAway(page);
    await settle(page);
    const marker = `${SCROLLER}-dialog`;
    const scrolls = await dialog.evaluate((root, attribute) => {
        const candidates = [root, ...Array.from(root.querySelectorAll('*'))].filter((el) => {
            if (el.scrollHeight <= el.clientHeight + 1 || el.clientHeight < 40) return false;
            if (el.classList.contains('ps')) return true;
            const overflow = getComputedStyle(el).overflowY;
            return overflow === 'auto' || overflow === 'scroll';
        });
        candidates.sort((a, b) => b.scrollHeight - b.clientHeight - (a.scrollHeight - a.clientHeight));
        candidates[0]?.setAttribute(attribute, '');
        return candidates.length > 0;
    }, marker);
    if (!scrolls) {
        await shot(page, name);
        return;
    }
    const container = page.locator(`[${marker}]`).first();
    try {
        await snapScreens(page, name, container);
    } finally {
        await container.evaluate((el, attribute) => el.removeAttribute(attribute), marker);
    }
}

/** Ferme une modale par sa croix et attend sa disparition. */
async function closeDialog(dialog: Locator): Promise<void> {
    await dialog.getByRole('button', { name: 'Fermer' }).first().click();
    await expect(dialog).toBeHidden();
}

/** Ferme une confirmation par « Annuler » (action destructive jamais confirmée). */
async function cancelDialog(dialog: Locator): Promise<void> {
    await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
    await expect(dialog).toBeHidden();
}

/** Onglet d'une modale à onglets (navigation nommée comme la modale). */
async function dialogTab(dialog: Locator, title: string, label: string): Promise<void> {
    const tab = dialog.getByRole('navigation', { name: title }).getByRole('button', { name: label, exact: true });
    // Modale encore en train d'entrer : le clic intercepté est rejoué par Playwright avec un autre défilement de la
    // barre d'onglets (débordante à 320 px), d'où une position variable. On attend la fin des animations.
    await settle(dialog.page());
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'page');
}

/** Onglet d'une page (navigation nommée, boutons ou liens marqués `aria-current`). */
async function pageTab(page: Page, navigation: string, label: string | RegExp): Promise<void> {
    const tab = page
        .getByRole('navigation', { name: navigation })
        .getByRole('button', { name: label, ...(typeof label === 'string' ? { exact: true } : {}) });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'page');
}

/** Ouvre une liste déroulante (combobox) et attend ses options. */
async function openCombobox(page: Page, combobox: Locator): Promise<void> {
    // Le panneau d'un onglet de modale glisse pendant 300 ms : une liste ouverte avant l'arrêt garde la position du moment.
    await untilStill(combobox);
    await combobox.click();
    await expect(combobox).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('option').first()).toBeVisible();
}

/** Referme la liste déroulante ouverte (Échap) sans fermer ce qui la contient. */
async function closeCombobox(page: Page, combobox: Locator): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(combobox).toHaveAttribute('aria-expanded', 'false');
}

/**
 * Remet en haut les zones défilantes d'une modale. Le vrai clic sur une liste déroulante de la modale de transaction
 * la fait parfois défiler de 15 px (tantôt 0, tantôt 15 d'un passage à l'autre) : position fixée avant capture.
 */
async function scrollScopeToTop(scope: Locator): Promise<void> {
    await scope.evaluate((root) => {
        for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
            if (el.scrollTop > 0) el.scrollTop = 0;
        }
    });
}

/**
 * Avant d'ouvrir une liste de la modale de transaction : un clic intercepté par la liste précédente encore en train
 * de se refermer (ou par la modale qui entre) est rejoué par Playwright avec un autre défilement de la modale, d'où
 * une position variable. On attend que rien ne recouvre plus le champ et on part du haut de la modale. Après
 * ouverture, la souris est écartée (sinon elle survole une ligne de la liste, différente selon le défilement).
 */
async function prepareOpen(page: Page, scope: Locator): Promise<void> {
    await expect(page.getByRole('option')).toHaveCount(0);
    await settle(page);
    await scrollScopeToTop(scope);
}

/** Ouvre chaque liste déroulante nommée d'un formulaire, la capture et la referme. */
async function snapComboboxes(
    page: Page,
    scope: Locator,
    lists: readonly (readonly [label: string, name: string])[],
    pinScroll = false
): Promise<void> {
    for (const [label, name] of lists) {
        const combobox = scope.getByRole('combobox', { name: label, exact: true });
        if (pinScroll) await prepareOpen(page, scope);
        await openCombobox(page, combobox);
        if (pinScroll) await page.mouse.move(0, 0);
        await shot(page, name);
        await closeCombobox(page, combobox);
    }
    // Dernière liste finie de se fermer avant la suite : à 320 px, un clic pendant son effacement (bouton « Débit /
    // crédit » des imports, banc complet du 2026-12-21) arrivait sans effet.
    await settle(page);
}

/**
 * Ouvre le sélecteur de tiers (bouton nommé), le capture et le referme. Liste cherchée dans le menu ouvert : elle
 * n'a pas de nom quand le champ est nommé par un <label> externe (formulaire des récurrences, voir rapport).
 */
async function snapTierPicker(page: Page, scope: Locator, label: string, name: string, pinScroll = false): Promise<void> {
    const trigger = scope.getByRole('button', { name: label, exact: true });
    if (!pinScroll) {
        const menu = await openMenu(trigger);
        await expect(menu.getByRole('listbox')).toBeVisible();
        await shot(page, name);
        await closeMenu(page, trigger);
        return;
    }
    await openListWellPlaced(page, scope, trigger, async () => {
        const menu = await openMenu(trigger);
        return { menu, list: menu.getByRole('listbox') };
    });
    await shot(page, name);
    await closeMenu(page, trigger);
}

/**
 * Ouvre une liste à recherche (tiers, banque) et vérifie son placement. Cause de la course (voir rapport) : les lignes
 * sont cherchées à chaque ouverture (`runSearch`, asynchrone) et le menu est placé à l'ouverture d'après sa
 * hauteur du moment. À la première ouverture la liste est encore vide (une ligne) : selon que les lignes arrivent
 * avant ou après ce calcul, elle se place au-dessus du champ, ou dessous, coupée par le bas de l'écran, sans rail
 * perfect-scrollbar. Aux ouvertures suivantes les lignes de la recherche précédente sont déjà là : le placement est
 * calculé sur la vraie hauteur, sans course. On fait donc une première ouverture « à froid » (non capturée) jusqu'à
 * l'arrivée des lignes, on referme, puis on rouvre une seule fois : le placement est vérifié sans nouvel essai.
 */
async function openListWellPlaced(
    page: Page,
    scope: Locator,
    trigger: Locator,
    open: () => Promise<{ menu: Locator; list: Locator }>
): Promise<void> {
    await prepareOpen(page, scope);
    const cold = await open();
    await expect(cold.list.getByRole('option').nth(1)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cold.list).toBeHidden();

    await prepareOpen(page, scope);
    const { menu, list } = await open();
    await expect(list.getByRole('option').nth(1)).toBeVisible();
    await page.mouse.move(0, 0);
    const stable = async (): Promise<boolean> => {
        const before = await list.boundingBox();
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const after = await list.boundingBox();
        return before !== null && after !== null && before.y === after.y && before.height === after.height;
    };
    await expect.poll(stable).toBe(true);
    const box = await list.boundingBox();
    const field = await trigger.boundingBox();
    const viewport = page.viewportSize();
    const misplaced =
        box !== null &&
        field !== null &&
        viewport !== null &&
        // Sous 600 px, la liste se place toujours sous le champ (pas de course observée).
        viewport.width >= 600 &&
        // Écran tactile (768 px) : la liste s'ouvre en panneau du bas, pleine largeur (mesuré le 2026-12-17, 3 sur 3) ;
        // pas de placement par rapport au champ.
        !(box.x === 0 && box.width === viewport.width) &&
        box.y >= field.y + field.height - 1 &&
        viewport.height - (field.y + field.height) < field.y;
    expect(misplaced, `liste placée du côté qui a le moins de place : ${JSON.stringify({ box, field, viewport })}`).toBe(false);
    const scroller = menu.locator('.ps').first();
    const overflows = (await scroller.count()) > 0 && (await scroller.evaluate((el) => el.scrollHeight > el.clientHeight + 1));
    await expect(menu.locator('.ps--active-y'), 'rail de défilement de la liste').toHaveCount(overflows ? 1 : 0);
}

/** Ouvre le calendrier d'un champ date au clavier (Flèche bas) ; dialogue nommé comme le champ. */
async function openCalendar(page: Page, field: Locator, label: string): Promise<Locator> {
    // Modale finie d'ouvrir (2026-12-18) : plein écran sous 960 px, elle est animée depuis le bouton qui l'ouvre (translation
    // et échelle) ; un calendrier ouvert pendant l'animation garde la position qu'avait le champ à cet instant (2 à 3 px à 768 px).
    await settle(page);
    await field.focus();
    await page.keyboard.press('ArrowDown');
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    const calendar = page.getByRole('dialog', { name: label });
    await expect(calendar).toBeVisible();
    return calendar;
}

/** Referme le calendrier ouvert (Échap). */
async function closeCalendar(page: Page, field: Locator, label: string): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: label })).toBeHidden();
    await expect(field).toHaveAttribute('aria-expanded', 'false');
}

/**
 * Ouvre un menu de filtre (AppDropdownFilter) depuis son bouton dans la page. Le menu ouvert est rattaché
 * au bouton (`aria-owns`) : le nom du bouton change, le bouton « Réinitialiser » du menu sert de repère.
 */
async function openFilter(page: Page, label: string): Promise<void> {
    await page.getByRole('main').getByRole('button', { name: label, exact: true }).first().click();
    await expect(page.getByRole('button', { name: 'Réinitialiser', exact: true })).toBeVisible();
}

/** Referme le menu de filtre ouvert (Échap). */
async function closeFilter(page: Page): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Réinitialiser', exact: true })).toBeHidden();
}

/** Ouvre un menu (AppMenu), attend que son déclencheur l'annonce ouvert et renvoie le menu (`aria-owns`). */
async function openMenu(trigger: Locator): Promise<Locator> {
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const owned = await trigger.getAttribute('aria-owns');
    expect(owned, 'menu rattaché à son déclencheur').toBeTruthy();
    return trigger.page().locator(`[id="${owned}"]`);
}

/** Referme un menu (Échap). */
async function closeMenu(page: Page, trigger: Locator): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
}

/**
 * Choisit une entrée de menu (AppMenu refermé au clic sur son contenu). Écrit quand l'horloge du banc figeait
 * Date.now() : Vue n'exécutait que le premier gestionnaire d'un événement, un vrai clic déclenchait l'entrée
 * mais pas la fermeture du menu, resté ouvert derrière la modale qu'elle ouvre. Le clic est émis avec un
 * horodatage Vue (`_vts`) postérieur à tous les gestionnaires attachés : l'entrée et le menu réagissent comme
 * dans l'app.
 */
async function chooseMenuEntry(entry: Locator, trigger: Locator): Promise<void> {
    await expect(entry).toBeVisible();
    await entry.evaluate((element) => {
        const click = new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window });
        Object.defineProperty(click, '_vts', { value: Number.MAX_SAFE_INTEGER, writable: true });
        element.dispatchEvent(click);
    });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
}

/** Active un bouton au clavier (focus + Entrée) : pour un bouton présent mais coupé à l'écran. */
async function pressButton(page: Page, button: Locator): Promise<void> {
    await button.focus();
    await page.keyboard.press('Enter');
}

/** Entrée d'un menu ou d'une liste (`role="listitem"`, sans nom accessible) repérée par son texte exact. */
function listItem(scope: Locator, text: string): Locator {
    return scope.getByRole('listitem').filter({ has: scope.page().getByText(text, { exact: true }) });
}

/** Éloigne la souris (fin d'un survol, infobulle refermée). */
async function moveMouseAway(page: Page): Promise<void> {
    await page.mouse.move(0, 0);
}

/** Recherche d'un plateau (AppBoardSearch) : champ en ligne dès 1200 px, sinon champ du popover ouvert par « Rechercher ». */
async function boardSearch(page: Page, text: string): Promise<void> {
    const main = page.getByRole('main');
    if (viewportWidth(page) >= 1200) {
        await main.getByRole('searchbox', { name: /^Rechercher/ }).fill(text);
        return;
    }
    const popover = await openMenu(main.getByRole('button', { name: 'Rechercher', exact: true }));
    await popover.getByRole('searchbox').fill(text);
}

/** Ligne d'une liste (tableau en large, cartes en étroit : la ligne affichée). */
function listRow(page: Page, attribute: string, text: string): Locator {
    return page.getByRole('main').locator(`[${attribute}]`).filter({ hasText: text, visible: true }).first();
}

/** Action d'une ligne : bouton de la ligne (révélé au survol), ou entrée de son menu « Plus d’actions » quand il est affiché. */
async function rowAction(page: Page, row: Locator, label: string): Promise<void> {
    const more = row.getByRole('button', { name: 'Plus d’actions' });
    if (await more.isVisible()) {
        const menu = await openMenu(more);
        await chooseMenuEntry(menu.getByRole('button', { name: label, exact: true }), more);
        return;
    }
    await row.hover();
    await row.getByRole('button', { name: label, exact: true }).click();
}

/* ───────────────────────────── Comptes ───────────────────────────── */

/** Ouvre la modale « Nouveau compte » depuis la liste. */
async function openAccountCreate(page: Page): Promise<Locator> {
    await openDemo(page, '/finances/comptes', 'Comptes');
    await page.getByRole('main').getByRole('button', { name: 'Nouveau compte' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouveau compte' });
    await expect(dialog).toBeVisible();
    return dialog;
}

test.describe('Comptes', () => {
    test('liste et invitations @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/comptes', 'Comptes');
        await snapScreens(page, 'comptes');

        await page.getByRole('main').getByRole('button', { name: 'Invitations', exact: true }).click();
        await expect(page.getByText('Aucune invitation en attente.')).toBeVisible();
        await shot(page, 'comptes--invitations');
    });

    test('création : formulaire et listes', async ({ page }) => {
        const dialog = await openAccountCreate(page);
        await snapDialog(page, dialog, 'comptes--creation');

        const type = dialog.getByRole('combobox', { name: 'Type' });
        await openCombobox(page, type);
        await shot(page, 'comptes--creation--type');
        await closeCombobox(page, type);

        const currency = dialog.getByRole('combobox', { name: 'Devise' });
        await openCombobox(page, currency);
        await shot(page, 'comptes--creation--devise');
    });

    test('création : banque et couleur', async ({ page }) => {
        const dialog = await openAccountCreate(page);
        const bank = dialog.getByRole('button', { name: 'Banque', exact: true });
        const banks = page.getByRole('listbox', { name: 'Banque' });
        await openListWellPlaced(page, dialog, bank, async () => {
            await bank.click();
            return { menu: page.locator('.app-overlay__content').filter({ has: banks }), list: banks };
        });
        await shot(page, 'comptes--creation--banque');
        await page.keyboard.press('Escape');
        await expect(banks).toBeHidden();

        const customColor = dialog.getByRole('button', { name: 'Couleur', exact: true }).first();
        await customColor.click();
        await expect(customColor).toHaveAttribute('aria-expanded', 'true');
        await snapDialog(page, dialog, 'comptes--creation--couleur');
        // Sélecteur de couleur libre : panneau du champ hexadécimal.
        await dialog.getByRole('button', { name: 'Couleur', exact: true }).nth(1).click();
        await expect(page.getByRole('dialog', { name: 'Couleur' })).toBeVisible();
        await shot(page, 'comptes--creation--couleur--panneau');
    });

    test('création : erreurs et saisie', async ({ page }) => {
        const dialog = await openAccountCreate(page);
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le nom est obligatoire.')).toBeVisible();
        await snapDialog(page, dialog, 'comptes--creation--erreurs');

        // IBAN suisse d'une banque du référentiel : la banque est déduite et pré-remplie.
        await dialog.getByRole('textbox', { name: 'Nom' }).fill('Compte joint');
        await dialog.getByRole('spinbutton', { name: 'Solde initial' }).fill('1250.50');
        await dialog.getByRole('textbox', { name: 'IBAN' }).fill('CH30 0024 0000 1234 5678 9');
        await expect(dialog.getByText('Banque détectée : UBS Switzerland AG')).toBeVisible();
        await snapDialog(page, dialog, 'comptes--creation--rempli');
    });

    test('modification', async ({ page }) => {
        await openDemo(page, '/finances/comptes', 'Comptes');
        const card = page.getByRole('main').getByRole('article').filter({ hasText: 'Compte courant' });
        await card.getByRole('button', { name: 'Modifier' }).click();
        await snapDialog(page, page.getByRole('dialog', { name: 'Modifier le compte' }), 'comptes--modification');
    });

    test('création : compte commun du foyer', async ({ page }) => {
        const dialog = await openAccountCreate(page);
        const family = dialog.getByRole('checkbox', { name: /^Commun au foyer/ });
        await family.check();
        await expect(family).toBeChecked();
        await snapDialog(page, dialog, 'comptes--creation--foyer');
    });
});

/** Ouvre une action de la fiche compte : bouton (≥ 960 px) ou entrée du menu « Plus d’actions » (< 960 px). */
async function accountAction(page: Page, label: string): Promise<void> {
    const main = page.getByRole('main');
    if (isCompact(page)) {
        const more = main.getByRole('button', { name: 'Plus d’actions' });
        const menu = await openMenu(more);
        await chooseMenuEntry(listItem(menu, label), more);
        return;
    }
    await main.getByRole('button', { name: label, exact: true }).click();
}

/** Saisit un relevé de solde (réponse simulée du banc), au jour donné du mois affiché ou à la date du jour. */
async function addSnapshot(page: Page, balance: string, day: RegExp | null, note: string): Promise<void> {
    await page.getByRole('main').getByRole('button', { name: 'Ajouter' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Nouveau relevé de solde' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('spinbutton', { name: 'Solde constaté' }).fill(balance);
    if (day) {
        const calendar = await openCalendar(page, dialog.getByRole('combobox', { name: 'Date du relevé' }), 'Date du relevé');
        await calendar.getByRole('button', { name: day }).click();
        await expect(calendar).toBeHidden();
    }
    if (note) await dialog.getByRole('textbox', { name: 'Note (optionnel)' }).fill(note);
    await dialog.getByRole('button', { name: 'Ajouter' }).click();
    await expect(dialog).toBeHidden();
}

test.describe('Fiche compte', () => {
    test('compte principal @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR', 'Compte courant');
        await snapScreens(page, 'compte');
        const main = page.getByRole('main');
        if (isCompact(page)) {
            // Archiver / Supprimer bloqués : entrées grisées du menu « … ».
            const more = main.getByRole('button', { name: 'Plus d’actions' });
            await openMenu(more);
            await shot(page, 'compte--menu-actions');
            await closeMenu(page, more);
            return;
        }
        // Archiver / Supprimer bloqués : boutons inactifs, raison en infobulle.
        for (const [label, hint, name] of [
            ['Archiver', 'Le compte principal ne peut pas être archivé.', 'compte--infobulle-archiver'],
            ['Supprimer', 'Le compte principal ne peut pas être supprimé.', 'compte--infobulle-supprimer']
        ] as const) {
            await main.getByRole('button', { name: label, exact: true }).hover();
            const tooltip = page.getByRole('tooltip', { name: hint });
            await expect(tooltip).toBeVisible();
            await shot(page, name);
            await moveMouseAway(page);
            await expect(tooltip).toBeHidden();
        }
    });

    test('compte lié à un objectif d’épargne', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCSAVE', 'Épargne');
        await shot(page, 'compte-epargne');
        await accountAction(page, 'Archiver');
        await snapDialog(page, page.getByRole('dialog', { name: 'Objectifs d’épargne liés' }), 'compte-epargne--objectifs-lies');
    });

    test('archivage et suppression', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCASH', 'Espèces');
        await accountAction(page, 'Archiver');
        const archive = page.getByRole('dialog', { name: 'Archiver ce compte ?' });
        await expect(archive).toBeVisible();
        await shot(page, 'compte-especes--archivage');
        await cancelDialog(archive);

        await accountAction(page, 'Supprimer');
        const remove = page.getByRole('dialog', { name: 'Supprimer ce compte ?' });
        await expect(remove).toBeVisible();
        await shot(page, 'compte-especes--suppression');
        await cancelDialog(remove);
    });

    test('relevés de solde : ajout @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR?tab=snapshots', 'Compte courant');
        await expect(page.getByText('Aucun relevé pour l’instant.')).toBeVisible();
        await shot(page, 'compte--releves');

        await page.getByRole('main').getByRole('button', { name: 'Ajouter' }).first().click();
        const dialog = page.getByRole('dialog', { name: 'Nouveau relevé de solde' });
        await snapDialog(page, dialog, 'compte--releves--ajout');

        const date = dialog.getByRole('combobox', { name: 'Date du relevé' });
        await openCalendar(page, date, 'Date du relevé');
        await shot(page, 'compte--releves--ajout--calendrier');
        await closeCalendar(page, date, 'Date du relevé');

        await dialog.getByRole('spinbutton', { name: 'Solde constaté' }).fill('');
        await dialog.getByRole('button', { name: 'Ajouter' }).click();
        await expect(dialog.getByText('Saisissez un solde valide.')).toBeVisible();
        await snapDialog(page, dialog, 'compte--releves--ajout--erreurs');
    });

    test('relevés de solde : historique @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR?tab=snapshots', 'Compte courant');
        // Trois relevés saisis (ajout simulé par le banc) : deux anciens avec écart, celui du jour à jour.
        await addSnapshot(page, '4650', /\b1 décembre 2026/, 'Relevé e-banking');
        await addSnapshot(page, '4712.15', /\b8 décembre 2026/, '');
        await addSnapshot(page, '4820.40', null, 'Contrôle mensuel');
        // Synthèse et historique rendus mais coupés à l'écran (corps du panneau sans hauteur) : capturés tels quels.
        await expect(page.getByRole('main').getByText('Contrôle mensuel')).toBeAttached();
        await snapScreens(page, 'compte--releves--historique');
    });

    test('relevés de solde : correction et suppression', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR?tab=snapshots', 'Compte courant');
        await addSnapshot(page, '4650', /\b1 décembre 2026/, 'Relevé e-banking');
        // Boutons de l'historique atteints au clavier : l'historique est coupé à l'écran.
        const main = page.getByRole('main');
        await pressButton(page, main.getByRole('button', { name: 'Modifier' }).last());
        const edit = page.getByRole('dialog', { name: 'Corriger le relevé' });
        await snapDialog(page, edit, 'compte--releves--correction');
        await closeDialog(edit);

        await pressButton(page, main.getByRole('button', { name: 'Supprimer' }).last());
        const remove = page.getByRole('dialog', { name: 'Supprimer ce relevé ?' });
        await expect(remove).toBeVisible();
        await shot(page, 'compte--releves--suppression');
        await cancelDialog(remove);
    });

    test('moyens de paiement', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR?tab=paymentMethods', 'Compte courant');
        await expect(page.getByRole('heading', { level: 2, name: 'Moyens de paiement' })).toBeVisible();
        await snapScreens(page, 'compte--moyens-de-paiement');
    });

    test('justificatifs', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR?tab=documents', 'Compte courant');
        await expect(page.getByText('Aucun justificatif.')).toBeVisible();
        await shot(page, 'compte--justificatifs');
        await page.getByRole('main').getByRole('button', { name: 'Ajouter' }).click();
        await expect(page.getByRole('menuitem').first()).toBeVisible();
        await shot(page, 'compte--justificatifs--menu');
        await page.getByRole('menuitem', { name: 'Choisir' }).click();
        await snapDialog(page, page.getByRole('dialog', { name: 'Choisir un fichier' }), 'compte--justificatifs--bibliotheque');
    });

    test('partage @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR?tab=shares', 'Compte courant');
        await expect(page.getByText('Aucun partage pour l’instant.')).toBeVisible();
        await shot(page, 'compte--partage');

        await page.getByRole('main').getByRole('button', { name: 'Inviter' }).click();
        const dialog = page.getByRole('dialog', { name: 'Partager ce compte' });
        await expect(dialog.getByRole('radiogroup', { name: 'Rôle' })).toBeVisible();
        await snapDialog(page, dialog, 'compte--partage--invitation');

        await dialog.getByRole('radio', { name: /^Éditeur/ }).click();
        await expect(dialog.getByRole('radio', { name: /^Éditeur/ })).toHaveAttribute('aria-checked', 'true');
        await snapDialog(page, dialog, 'compte--partage--invitation--editeur');
    });

    test('partage : ami choisi et recherche sans résultat', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR?tab=shares', 'Compte courant');
        await page.getByRole('main').getByRole('button', { name: 'Inviter' }).click();
        const dialog = page.getByRole('dialog', { name: 'Partager ce compte' });
        await expect(dialog.getByRole('radiogroup', { name: 'Rôle' })).toBeVisible();
        // Lignes d'amis sans rôle ARIA (cliquables à la souris) : repérées par le nom affiché ; la sélection
        // n'existe qu'en classe (.is-focused) et en coche, sans état ARIA (voir rapport).
        await dialog.getByText('Chlo', { exact: true }).click();
        await expect(dialog.locator('.su-person.is-focused')).toContainText('Chlo');
        // À 320 px, le clic fait défiler la liste d'amis d'une quantité variable d'un passage à l'autre : remise en haut.
        await settle(page);
        await scrollScopeToTop(dialog);
        await snapDialog(page, dialog, 'compte--partage--invitation--ami-choisi');

        await dialog.getByRole('textbox', { name: 'Rechercher un ami' }).fill('zzzz');
        await expect(dialog.getByText('Aucun ami ne correspond.')).toBeVisible();
        await snapDialog(page, dialog, 'compte--partage--invitation--recherche-vide');
    });

    test('compte introuvable', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCINCONNU', 'Détail du compte');
        await expect(page.getByRole('main').getByText('Détail du compte — 404')).toBeVisible();
        await shot(page, 'compte-introuvable');
    });
});

test.describe('Comptes partagés, archivés et du foyer', () => {
    // La démo n'a ni compte partagé, ni compte archivé, ni invitation : jeux du banc (src/features/demo/visual-bench/routes/finances.ts).
    test.use({ benchData: ['finances-comptes-partages', 'finances-invitations'] });

    test('liste complète et invitations reçues @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/comptes', 'Comptes');
        const main = page.getByRole('main');
        await expect(main.getByText('Épargne voyage', { exact: true }).first()).toBeVisible();
        await expect(main.getByText('Archivés', { exact: true })).toBeVisible();
        // Invitations préchargées quand le navigateur est inactif : la pastille de l'onglet arrive après la liste.
        const invitations = main.getByRole('button', { name: /^Invitations/ });
        await expect(invitations).toHaveText(/3/);
        await snapScreens(page, 'comptes-partages');

        await invitations.click();
        await expect(invitations).toHaveAttribute('aria-current', 'page');
        // Sous 600 px, les boutons pleine largeur écrasent le nom du compte à 0 px (bug signalé) : on attend les boutons.
        await expect(main.getByText('Portefeuille titres', { exact: true })).toBeAttached();
        await expect(main.getByRole('button', { name: 'Accepter', exact: true })).toHaveCount(3);
        await expect(main.getByRole('button', { name: 'Accepter', exact: true }).first()).toBeVisible();
        await snapScreens(page, 'comptes-partages--invitations');
    });

    test('compte partagé en lecture @breakpoints', async ({ page }) => {
        // Lecteur, IBAN, n° de compte et soldes masqués : onglets Relevé, Partage et Justificatifs grisés.
        await openDemo(page, '/finances/comptes/ACCSHC1', 'Épargne voyage');
        await expect(page.getByRole('main').getByText('Lecteur', { exact: true })).toBeVisible();
        await snapScreens(page, 'compte-partage-lecture');
        await accountAction(page, 'Quitter');
        const leave = page.getByRole('dialog', { name: 'Quitter ce partage ?' });
        await expect(leave).toBeVisible();
        await shot(page, 'compte-partage-lecture--quitter');
        await cancelDialog(leave);
    });

    test('compte partagé en édition', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCSHM1', 'Compte ménage');
        await expect(page.getByRole('main').getByText('Éditeur', { exact: true })).toBeVisible();
        await shot(page, 'compte-partage-edition');
        await page.getByRole('main').getByRole('button', { name: 'Modifier', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Modifier le compte' });
        await expect(dialog.getByText('Avec le rôle éditeur, seuls le nom, la couleur et le n° de compte sont modifiables.')).toBeVisible();
        await snapDialog(page, dialog, 'compte-partage-edition--modification');
    });

    test('compte archivé', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCARC1', 'Ancien compte jeunesse');
        await expect(page.getByRole('main').getByText('Archivé', { exact: true })).toBeVisible();
        await shot(page, 'compte-archive');
        await accountAction(page, 'Restaurer');
        const restore = page.getByRole('dialog', { name: 'Restaurer ce compte ?' });
        await expect(restore).toBeVisible();
        await shot(page, 'compte-archive--restauration');
        await cancelDialog(restore);
    });
});

test.describe('Partages d’un compte', () => {
    // La démo répond une liste de partages vide : jeu du banc (éditeur, lecteur à champs masqués, invitation en attente).
    test.use({ benchData: ['finances-partages'] });

    test('liste, modification et révocation @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR?tab=shares', 'Compte courant');
        const main = page.getByRole('main');
        // Liste rendue mais coupée à l'écran (corps du panneau sans hauteur, voir rapport) : présente dans la page.
        await expect(main.getByText('En attente · Lecteur')).toBeAttached();
        await snapScreens(page, 'compte--partage--liste');

        // Lignes dans l'ordre du jeu : Marc (éditeur), Chloé (lecteur), Adam (invitation). Boutons atteints au clavier.
        await pressButton(page, main.getByRole('button', { name: 'Modifier le partage' }).nth(1));
        const dialog = page.getByRole('dialog', { name: 'Modifier le partage' });
        const revoke = dialog.getByRole('button', { name: 'Révoquer', exact: true });
        await expect(revoke).toBeVisible();
        await snapDialog(page, dialog, 'compte--partage--modification');
        await revoke.click();
        const confirm = page.getByRole('dialog', { name: 'Révoquer l’accès ?' });
        await expect(confirm).toBeVisible();
        await expect(dialog).toBeHidden();
        await shot(page, 'compte--partage--revocation');
        await cancelDialog(confirm);
    });

    test('invitation en attente', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR?tab=shares', 'Compte courant');
        const main = page.getByRole('main');
        await expect(main.getByText('En attente · Lecteur')).toBeAttached();
        await pressButton(page, main.getByRole('button', { name: 'Modifier le partage' }).nth(2));
        const dialog = page.getByRole('dialog', { name: 'Modifier le partage' });
        await snapDialog(page, dialog, 'compte--partage--invitation-en-attente');
        // Deux boutons « Annuler » : celui du corps retire l'invitation, celui du pied ferme la modale.
        await dialog.getByRole('button', { name: 'Annuler', exact: true }).first().click();
        const confirm = page.getByRole('dialog', { name: 'Annuler l’invitation ?' });
        await expect(confirm).toBeVisible();
        await shot(page, 'compte--partage--annulation-invitation');
        // Confirmer et renoncer s'appellent tous deux « Annuler » : fermeture par la croix.
        await closeDialog(confirm);
    });
});

test.describe('Compte avec mouvements', () => {
    // Suppression refusée comme par l'API (400, compte qui a des mouvements) : jeu du banc, rien n'est supprimé.
    test.use({ benchData: ['finances-suppression-impossible'] });

    test('suppression impossible', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCASH', 'Espèces');
        await accountAction(page, 'Supprimer');
        const remove = page.getByRole('dialog', { name: 'Supprimer ce compte ?' });
        await remove.getByRole('button', { name: 'Supprimer', exact: true }).click();
        const blocked = page.getByRole('dialog', { name: 'Suppression impossible' });
        await expect(blocked).toBeVisible();
        await expect(remove).toBeHidden();
        await shot(page, 'compte-especes--suppression-impossible');
        await cancelDialog(blocked);
    });
});

/* ───────────────────────────── Transactions ───────────────────────────── */

/** Action d'une ligne de transaction : bouton révélé au survol (> 767 px) ou entrée du menu « … » (≤ 767 px). */
async function transactionRowAction(page: Page, row: Locator, label: string): Promise<void> {
    if (isMobile(page)) {
        const more = row.getByRole('button', { name: 'Plus d’actions' });
        const menu = await openMenu(more);
        await chooseMenuEntry(menu.getByRole('button', { name: label, exact: true }), more);
        return;
    }
    await row.hover();
    await row.getByRole('button', { name: label, exact: true }).click();
}

/** Ouvre la modale « Nouvelle transaction ». */
async function openTransactionCreate(page: Page): Promise<Locator> {
    await openDemo(page, '/finances/transactions', 'Transactions');
    await page.getByRole('main').getByRole('button', { name: 'Ajouter' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouvelle transaction' });
    await expect(dialog).toBeVisible();
    return dialog;
}

test.describe('Transactions', () => {
    test('liste @breakpoints', async ({ page }, testInfo) => {
        await openDemo(page, '/finances/transactions', 'Transactions');
        // Bruit de dessin de Chrome à 599 et 600 px (2026-12-18 et 2026-12-20) : position du texte « Ajouter » identique au
        // millième de pixel (y = 417,297) sur 22 passages, mais texte dessiné 1 px plus haut ou plus bas d'un passage à
        // l'autre (134 ou 267 pixels). À 600 px : les 3 rejeux complets du 2026-12-17 en écart ; à 599 px : le rejeu de
        // confirmation du 2026-12-18 et 1 passage sur 10. Tolérance limitée à ces deux projets.
        const noisy = ['pages-bp599', 'pages-bp600'].includes(testInfo.project.name);
        await snapScreens(page, 'transactions', undefined, noisy ? { maxDiffPixels: 300 } : {});
    });

    test('onglets et recherche', async ({ page }) => {
        await openDemo(page, '/finances/transactions', 'Transactions');
        const types = page.getByRole('main').getByRole('navigation', { name: 'Type' });
        await types.getByRole('button', { name: 'Revenus' }).click();
        await expect(types.getByRole('button', { name: 'Revenus' })).toHaveAttribute('aria-pressed', 'true');
        await shot(page, 'transactions--revenus');
        await types.getByRole('button', { name: 'Toutes' }).click();

        const search = page.getByRole('main').getByRole('searchbox', { name: 'Rechercher' });
        await search.fill('Migros');
        await expect(listRow(page, 'data-transaction-id', 'Restaurant')).toBeHidden();
        await shot(page, 'transactions--recherche');
        await search.fill('zzzz');
        await expect(listRow(page, 'data-transaction-id', 'Migros')).toBeHidden();
        await shot(page, 'transactions--recherche-vide');
    });

    test('filtres', async ({ page }) => {
        await openDemo(page, '/finances/transactions', 'Transactions');
        await openFilter(page, 'Filtre');
        await shot(page, 'transactions--filtre');
        const account = page.getByRole('combobox', { name: 'Compte' });
        await openCombobox(page, account);
        await shot(page, 'transactions--filtre--compte');
        await closeCombobox(page, account);
        const paymentMethod = page.getByRole('combobox', { name: 'Moyen de paiement' });
        await openCombobox(page, paymentMethod);
        await shot(page, 'transactions--filtre--moyen-de-paiement');
    });

    test('période et montant', async ({ page }) => {
        await openDemo(page, '/finances/transactions', 'Transactions');
        await openFilter(page, 'Période');
        await shot(page, 'transactions--periode');
        const from = page.getByRole('combobox', { name: 'Du' });
        await openCalendar(page, from, 'Du');
        await shot(page, 'transactions--periode--calendrier');
        await closeCalendar(page, from, 'Du');
        await closeFilter(page);

        await openFilter(page, 'Montant');
        await shot(page, 'transactions--montant');
    });

    test('tri et virements internes', async ({ page }) => {
        await openDemo(page, '/finances/transactions', 'Transactions');
        const sort = page.getByRole('main').getByRole('button', { name: /^Trier/ });
        await openMenu(sort);
        await expect(page.getByRole('listbox', { name: 'Trier' })).toBeVisible();
        await shot(page, 'transactions--tri');
        await closeMenu(page, sort);

        await page.getByRole('main').getByRole('button', { name: 'Repérer les virements internes' }).click();
        await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
        await shot(page, 'transactions--virements-internes');
    });

    test('actions d’une ligne', async ({ page }) => {
        await openDemo(page, '/finances/transactions', 'Transactions');
        const row = listRow(page, 'data-transaction-id', 'Restaurant');
        if (isMobile(page)) {
            const more = row.getByRole('button', { name: 'Plus d’actions' });
            await openMenu(more);
            await shot(page, 'transactions--ligne--menu');
            await closeMenu(page, more);
        } else {
            await row.hover();
            await expect(row.getByRole('button', { name: 'Supprimer' })).toBeVisible();
            await shot(page, 'transactions--ligne--survol');
        }

        await transactionRowAction(page, row, 'Supprimer');
        const remove = page.getByRole('dialog', { name: 'Supprimer cette transaction ?' });
        await expect(remove).toBeVisible();
        await shot(page, 'transactions--suppression');
        await cancelDialog(remove);
        await moveMouseAway(page);

        if (!isMobile(page)) {
            await row.hover();
            await row.getByRole('button', { name: 'Envoyer à…' }).click();
            await snapDialog(page, page.getByRole('dialog', { name: 'Partager une dépense' }), 'transactions--envoi');
        }
    });

    test('création : formulaire', async ({ page }) => {
        const dialog = await openTransactionCreate(page);
        await snapDialog(page, dialog, 'transactions--creation');
        const type = dialog.getByRole('combobox', { name: 'Type' });
        await openCombobox(page, type);
        await shot(page, 'transactions--creation--type');
    });

    test('création : compte et dates', async ({ page }) => {
        const dialog = await openTransactionCreate(page);
        // Modale encore en train d'entrer : le clic sur « Compte » serait intercepté et rejoué par Playwright avec un
        // autre défilement de la modale (94 px à 320 px). On attend la fin de l'entrée avant le clic.
        await settle(page);
        await snapComboboxes(page, dialog, [['Compte', 'transactions--creation--compte']]);
        const operationDate = dialog.getByRole('combobox', { name: 'Date d’opération' });
        await openCalendar(page, operationDate, 'Date d’opération');
        await shot(page, 'transactions--creation--calendrier');
        await closeCalendar(page, operationDate, 'Date d’opération');
        await openCalendar(page, dialog.getByRole('combobox', { name: 'Date de valeur' }), 'Date de valeur');
        await shot(page, 'transactions--creation--date-de-valeur');
    });

    test('création : transfert', async ({ page }) => {
        const dialog = await openTransactionCreate(page);
        const type = dialog.getByRole('combobox', { name: 'Type' });
        // Choisir le type fait parfois défiler la modale (0 ou environ 45 px à 320 px d'un passage à l'autre, rejeu du
        // 2026-12-20) : on ouvre la liste modale finie d'entrer, puis on remet la modale en haut avant les captures.
        await prepareOpen(page, dialog);
        await openCombobox(page, type);
        await page.getByRole('option', { name: 'Transfert' }).click();
        await expect(type).toHaveAttribute('aria-expanded', 'false');
        await expect(dialog.getByRole('combobox', { name: 'Compte cible' })).toBeVisible();
        await prepareOpen(page, dialog);
        await snapDialog(page, dialog, 'transactions--creation--transfert');
        await snapComboboxes(page, dialog, [['Compte cible', 'transactions--creation--transfert--compte-cible']], true);
    });

    test('création : erreurs', async ({ page }) => {
        const dialog = await openTransactionCreate(page);
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le libellé de la transaction est obligatoire.')).toBeVisible();
        await snapDialog(page, dialog, 'transactions--creation--erreurs');
    });

    test('création : classification et justificatifs', async ({ page }) => {
        const dialog = await openTransactionCreate(page);
        await dialogTab(dialog, 'Nouvelle transaction', 'Classification');
        await snapDialog(page, dialog, 'transactions--creation--classification');
        const category = dialog.getByRole('combobox', { name: 'Ma catégorie' });
        await openCombobox(page, category);
        await shot(page, 'transactions--creation--categorie');
        await closeCombobox(page, category);

        await dialogTab(dialog, 'Nouvelle transaction', 'Justificatifs');
        await snapDialog(page, dialog, 'transactions--creation--justificatifs');
    });

    test('création : récurrence, moyen de paiement et tags', async ({ page }) => {
        const dialog = await openTransactionCreate(page);
        await dialogTab(dialog, 'Nouvelle transaction', 'Classification');
        await snapComboboxes(
            page,
            dialog,
            [
                ['Récurrence', 'transactions--creation--recurrence'],
                ['Moyen de paiement', 'transactions--creation--moyen-de-paiement'],
                ['Ajouter un tag', 'transactions--creation--tags']
            ],
            true
        );
    });

    test('création : contrepartie, objectif et actif', async ({ page }) => {
        const dialog = await openTransactionCreate(page);
        await dialogTab(dialog, 'Nouvelle transaction', 'Classification');
        await snapTierPicker(page, dialog, 'Ma contrepartie', 'transactions--creation--contrepartie', true);
        await snapComboboxes(
            page,
            dialog,
            [
                ['Objectif d’épargne', 'transactions--creation--objectif'],
                ['Actif', 'transactions--creation--actif']
            ],
            true
        );
    });

    test('modification', async ({ page }) => {
        await openDemo(page, '/finances/transactions', 'Transactions');
        await transactionRowAction(page, listRow(page, 'data-transaction-id', 'Migros'), 'Modifier');
        const dialog = page.getByRole('dialog', { name: 'Modifier la transaction' });
        await snapDialog(page, dialog, 'transactions--modification');
        await dialogTab(dialog, 'Modifier la transaction', 'Classification');
        await snapDialog(page, dialog, 'transactions--modification--classification');
        await dialogTab(dialog, 'Modifier la transaction', 'Justificatifs');
        await snapDialog(page, dialog, 'transactions--modification--justificatifs');
    });

    test('tri par montant', async ({ page }) => {
        await openDemo(page, '/finances/transactions', 'Transactions');
        const sort = page.getByRole('main').getByRole('button', { name: /^Trier/ });
        await openMenu(sort);
        await page.getByRole('listbox', { name: 'Trier' }).getByRole('option', { name: 'Montant (décroissant)' }).click();
        await expect(sort).toHaveAttribute('aria-expanded', 'false');
        await expect(sort).toHaveText(/Montant \(décroissant\)/);
        // Hors tri par date : lignes à plat, sans regroupement par jour.
        await snapScreens(page, 'transactions--tri-montant');
    });

    test('enveloppe d’un budget', async ({ page }) => {
        await openDemo(page, '/finances/transactions?budget=BDGFOOD', 'Transactions du budget : Courses');
        const scopes = page.getByRole('main').getByRole('tablist', { name: 'Transactions de l’enveloppe' });
        await expect(scopes.getByRole('tab', { name: 'Dans le budget' })).toHaveAttribute('aria-selected', 'true');
        await snapScreens(page, 'transactions--budget');
        const out = scopes.getByRole('tab', { name: 'Hors budget' });
        await out.click();
        await expect(out).toHaveAttribute('aria-selected', 'true');
        await expect(page).toHaveURL(/budgetScope=out/);
        await snapScreens(page, 'transactions--budget--hors-budget');
    });

    test('modification : ventilation, nature fiscale et règle', async ({ page }) => {
        await openDemo(page, '/finances/transactions', 'Transactions');
        await transactionRowAction(page, listRow(page, 'data-transaction-id', 'Migros'), 'Modifier');
        const dialog = page.getByRole('dialog', { name: 'Modifier la transaction' });
        await dialogTab(dialog, 'Modifier la transaction', 'Classification');

        const split = dialog.getByRole('region', { name: 'Ventilation' });
        await split.getByRole('button', { name: 'Ventiler sur plusieurs catégories' }).click();
        const saveSplit = split.getByRole('button', { name: 'Enregistrer la ventilation' });
        await expect(saveSplit).toBeVisible();
        await snapDialog(page, dialog, 'transactions--modification--ventilation');
        // Parts sans montant ni catégorie : contrôle local, rien n'est envoyé.
        await saveSplit.click();
        await expect(split.getByRole('alert')).toBeVisible();
        await snapDialog(page, dialog, 'transactions--modification--ventilation--erreur');
        await split.getByRole('button', { name: 'Annuler', exact: true }).click();
        await expect(saveSplit).toBeHidden();

        const nature = dialog.getByRole('region', { name: 'Nature fiscale' });
        await nature.getByRole('button', { name: 'Choisir une nature', exact: true }).click();
        const natures = nature.getByRole('combobox', { name: 'Choisir une nature' });
        await openCombobox(page, natures);
        await shot(page, 'transactions--modification--nature-fiscale');
        await closeCombobox(page, natures);

        await dialog.getByRole('button', { name: 'Créer une règle' }).click();
        await snapDialog(page, page.getByRole('dialog', { name: 'Nouvelle règle' }), 'transactions--modification--regle');
    });
});

/* ───────────────────────────── Mon mois ───────────────────────────── */

test.describe('Mon mois', () => {
    test('mois en cours @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/mois', 'Mon mois');
        await snapScreens(page, 'mois');
    });

    test('mois précédent', async ({ page }) => {
        await openDemo(page, '/finances/mois', 'Mon mois');
        await page.getByRole('main').getByRole('button', { name: 'Mois précédent' }).click();
        await expect(page.getByRole('main').getByRole('button', { name: 'Revenir au mois en cours' })).toBeVisible();
        await expect(page).toHaveURL(/m=2026-11/);
        await snapScreens(page, 'mois--precedent');
    });

    test('mois à venir et mois vide', async ({ page }) => {
        // Janvier 2027 : seulement le prévu des récurrences.
        await openDemo(page, '/finances/mois?m=2027-01', 'Mon mois');
        await snapScreens(page, 'mois--suivant');

        await openDemo(page, '/finances/mois?m=2024-01', 'Mon mois');
        await expect(page.getByText('Aucune opération ce mois-ci.')).toBeVisible();
        await shot(page, 'mois--vide');
    });

    test('périmètre du foyer', async ({ page }) => {
        await openDemo(page, '/finances/mois', 'Mon mois');
        const scope = page.getByRole('main').getByRole('group', { name: 'Périmètre' });
        await scope.getByRole('button', { name: 'Foyer' }).click();
        await expect(scope.getByRole('button', { name: 'Foyer' })).toHaveAttribute('aria-pressed', 'true');
        await snapScreens(page, 'mois--foyer');
    });
});

/* ───────────────────────────── Moyens de paiement ───────────────────────────── */

/** Ouvre la modale « Nouveau moyen de paiement ». */
async function openPaymentMethodCreate(page: Page): Promise<Locator> {
    await openDemo(page, '/finances/moyens-de-paiement', 'Moyens de paiement');
    await page.getByRole('main').getByRole('button', { name: 'Ajouter' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouveau moyen de paiement' });
    await expect(dialog).toBeVisible();
    return dialog;
}

/** Ouvre la modification de la carte de la démo. */
async function openPaymentMethodEdit(page: Page): Promise<Locator> {
    await openDemo(page, '/finances/moyens-de-paiement', 'Moyens de paiement');
    await rowAction(page, listRow(page, 'data-payment-method-id', 'Carte UBS'), 'Modifier');
    const dialog = page.getByRole('dialog', { name: 'Modifier le moyen de paiement' });
    await expect(dialog).toBeVisible();
    return dialog;
}

test.describe('Moyens de paiement', () => {
    test('liste et tri @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/moyens-de-paiement', 'Moyens de paiement');
        await snapScreens(page, 'moyens-de-paiement');
        if (!isMobile(page)) {
            const header = page.getByRole('main').getByRole('columnheader', { name: /Type/ });
            await header.getByRole('button', { name: 'Type', exact: true }).click();
            await expect(header).toHaveAttribute('aria-sort', /ascending|descending/);
            await shot(page, 'moyens-de-paiement--tri');
        }
    });

    test('filtres', async ({ page }) => {
        await openDemo(page, '/finances/moyens-de-paiement', 'Moyens de paiement');
        await openFilter(page, 'Type');
        await shot(page, 'moyens-de-paiement--filtre-type');
        await closeFilter(page);
        await openFilter(page, 'Filtre');
        await shot(page, 'moyens-de-paiement--filtre');
        const inactive = page.getByRole('checkbox', { name: 'Afficher les inactifs' });
        await inactive.click();
        await expect(inactive).not.toBeChecked();
        await expect(page.getByRole('button', { name: 'Réinitialiser', exact: true })).toBeEnabled();
        await shot(page, 'moyens-de-paiement--filtre--actifs');
        await closeFilter(page);
    });

    test('recherche sans résultat', async ({ page }) => {
        await openDemo(page, '/finances/moyens-de-paiement', 'Moyens de paiement');
        await boardSearch(page, 'zzzz');
        await expect(page.getByText('Aucun moyen de paiement ne correspond à ces filtres.')).toBeVisible();
        await shot(page, 'moyens-de-paiement--recherche-vide');
    });

    test('création : formulaire', async ({ page }) => {
        const dialog = await openPaymentMethodCreate(page);
        await snapDialog(page, dialog, 'moyens-de-paiement--creation');
        await snapComboboxes(
            page,
            dialog,
            [
                ['Compte', 'moyens-de-paiement--creation--compte'],
                ['Type', 'moyens-de-paiement--creation--type']
            ],
            true
        );
        await openCalendar(page, dialog.getByRole('combobox', { name: 'Date d’expiration' }), 'Date d’expiration');
        await shot(page, 'moyens-de-paiement--creation--calendrier');
    });

    test('création : erreurs', async ({ page }) => {
        const dialog = await openPaymentMethodCreate(page);
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le libellé est obligatoire.')).toBeVisible();
        await snapDialog(page, dialog, 'moyens-de-paiement--creation--erreurs');
    });

    test('modification', async ({ page }) => {
        const dialog = await openPaymentMethodEdit(page);
        await snapDialog(page, dialog, 'moyens-de-paiement--modification');
        await dialogTab(dialog, 'Modifier le moyen de paiement', 'Alias');
        await snapDialog(page, dialog, 'moyens-de-paiement--modification--alias');
    });

    test('alias : correspondance et options avancées', async ({ page }) => {
        const dialog = await openPaymentMethodEdit(page);
        await dialogTab(dialog, 'Modifier le moyen de paiement', 'Alias');
        const matchType = dialog.getByRole('combobox', { name: 'Correspondance' });
        await openCombobox(page, matchType);
        await shot(page, 'moyens-de-paiement--modification--alias-correspondance');
        await closeCombobox(page, matchType);
        await dialog.getByRole('button', { name: 'Options avancées' }).click();
        await expect(dialog.getByRole('textbox', { name: 'Priorité' })).toBeVisible();
        await snapDialog(page, dialog, 'moyens-de-paiement--modification--alias-avance');
    });

    test('suppression', async ({ page }) => {
        await openDemo(page, '/finances/moyens-de-paiement', 'Moyens de paiement');
        await rowAction(page, listRow(page, 'data-payment-method-id', 'TWINT'), 'Supprimer');
        const remove = page.getByRole('dialog', { name: 'Supprimer ce moyen de paiement ?' });
        await expect(remove).toBeVisible();
        await shot(page, 'moyens-de-paiement--suppression');
        await cancelDialog(remove);
    });

    test('alias : ajout, modification et suppression', async ({ page }) => {
        const dialog = await openPaymentMethodEdit(page);
        await dialogTab(dialog, 'Modifier le moyen de paiement', 'Alias');
        await dialog.getByRole('textbox', { name: 'Nouvel alias' }).fill('UBS VISA 4521');
        await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
        const alias = dialog.getByRole('listitem').filter({ hasText: 'UBS VISA 4521' });
        await expect(alias).toBeVisible();
        await snapDialog(page, dialog, 'moyens-de-paiement--modification--alias-ajoute');

        await alias.getByRole('button', { name: 'Modifier', exact: true }).click();
        await expect(dialog.getByRole('textbox', { name: 'Modifier l’alias' })).toHaveValue('UBS VISA 4521');
        await snapDialog(page, dialog, 'moyens-de-paiement--modification--alias-edition');

        await alias.getByRole('button', { name: 'Supprimer', exact: true }).click();
        const remove = page.getByRole('dialog', { name: 'Supprimer cet alias ?' });
        await expect(remove).toBeVisible();
        await shot(page, 'moyens-de-paiement--modification--alias-suppression');
        await cancelDialog(remove);
    });
});

/* ───────────────────────────── Banques ───────────────────────────── */

test.describe('Banques', () => {
    test('liste et recherche @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/banques', 'Banques');
        await snapScreens(page, 'banques');
        await boardSearch(page, 'zzzz');
        await expect(listRow(page, 'data-tier-id', 'UBS')).toBeHidden();
        await shot(page, 'banques--recherche-vide');
    });

    test('création', async ({ page }) => {
        await openDemo(page, '/finances/banques', 'Banques');
        await page.getByRole('main').getByRole('button', { name: 'Ajouter une banque' }).click();
        const dialog = page.getByRole('dialog', { name: 'Nouvelle banque' });
        await snapDialog(page, dialog, 'banques--creation');
        await dialog.getByRole('button', { name: 'Établissement', exact: true }).click();
        const banks = page.getByRole('listbox', { name: 'Établissement' });
        await expect(banks.getByRole('option').first()).toBeVisible();
        await shot(page, 'banques--creation--etablissement');
        await page.keyboard.press('Escape');
        await expect(banks).toBeHidden();
    });

    test('création : hors référentiel et alias', async ({ page }) => {
        await openDemo(page, '/finances/banques', 'Banques');
        await page.getByRole('main').getByRole('button', { name: 'Ajouter une banque' }).click();
        const dialog = page.getByRole('dialog', { name: 'Nouvelle banque' });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: 'Banque hors référentiel' }).click();
        await expect(dialog.getByRole('button', { name: 'Choisir dans le référentiel' })).toBeVisible();
        await snapDialog(page, dialog, 'banques--creation--hors-referentiel');
        await dialogTab(dialog, 'Nouvelle banque', 'Alias');
        await snapDialog(page, dialog, 'banques--creation--alias');
    });

    test('création : enregistrement à vide', async ({ page }) => {
        await openDemo(page, '/finances/banques', 'Banques');
        await page.getByRole('main').getByRole('button', { name: 'Ajouter une banque' }).click();
        const dialog = page.getByRole('dialog', { name: 'Nouvelle banque' });
        await expect(dialog).toBeVisible();
        // La modale bascule sur l'onglet Détails, où se trouve l'erreur.
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        const details = dialog.getByRole('navigation', { name: 'Nouvelle banque' }).getByRole('button', { name: 'Détails', exact: true });
        await expect(details).toHaveAttribute('aria-current', 'page');
        await expect(dialog.getByText('Le nom du tiers est obligatoire.')).toBeVisible();
        await snapDialog(page, dialog, 'banques--creation--erreurs');
        await dialogTab(dialog, 'Nouvelle banque', 'Banque');
        await snapDialog(page, dialog, 'banques--creation--erreurs-banque');
    });

    test('modification', async ({ page }) => {
        await openDemo(page, '/finances/banques', 'Banques');
        await rowAction(page, listRow(page, 'data-tier-id', 'PostFinance'), 'Modifier');
        const dialog = page.getByRole('dialog', { name: 'Modifier la banque' });
        await snapDialog(page, dialog, 'banques--modification');
        await dialogTab(dialog, 'Modifier la banque', 'Banque');
        await snapDialog(page, dialog, 'banques--modification--banque');
    });

    test('suppression', async ({ page }) => {
        await openDemo(page, '/finances/banques', 'Banques');
        await rowAction(page, listRow(page, 'data-tier-id', 'Raiffeisen'), 'Supprimer');
        const remove = page.getByRole('dialog', { name: 'Supprimer ce tiers ?' });
        await expect(remove).toBeVisible();
        await shot(page, 'banques--suppression');
        await cancelDialog(remove);
    });
});

/* ───────────────────────────── Imports ───────────────────────────── */

/** Ouvre la modale d'import depuis la liste. */
async function openUpload(page: Page): Promise<Locator> {
    await openDemo(page, '/finances/imports', 'Imports');
    await page.getByRole('main').getByRole('button', { name: 'Importer un relevé' }).click();
    const dialog = page.getByRole('dialog', { name: 'Importer un relevé' });
    await expect(dialog).toBeVisible();
    return dialog;
}

/**
 * Importe le relevé d'exemple de la démo (comme e2e/imports.spec.ts) et ouvre sa revue. `fileName` : nom affiché
 * par la revue (`releve-exemple.xlsx` avec le jeu `finances-import-classeur`).
 */
async function openSampleImport(page: Page, fileName = 'releve-exemple.csv'): Promise<void> {
    const dialog = await openUpload(page);
    await dialog.getByRole('button', { name: 'Utiliser le relevé d’exemple →' }).click();
    await expect(dialog.getByText('releve-exemple.csv')).toBeVisible();
    await dialog.getByRole('button', { name: 'Analyser le fichier' }).click();
    await expect(page.getByRole('heading', { level: 1, name: fileName })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Lignes' }).getByRole('button', { name: 'Tout 11' })).toBeVisible();
    await settle(page);
}

/** Valide l'import du relevé d'exemple (la ligne à valider restante est ignorée). */
async function commitSampleImport(page: Page): Promise<void> {
    await openSampleImport(page);
    await page.getByRole('main').getByRole('button', { name: 'Valider l’import' }).click();
    const commit = page.getByRole('dialog', { name: 'Valider l’import' });
    await commit.getByRole('button', { name: /créer \d+ transactions$/i }).click();
    await expect(commit).toBeHidden();
    await expect(page.getByRole('heading', { level: 2, name: /transactions créées/ })).toBeVisible();
}

/** Ouvre la vue « Colonnes » de la revue du relevé d'exemple ; renvoie la zone principale. */
async function openMappingView(page: Page, fileName?: string): Promise<Locator> {
    await openSampleImport(page, fileName);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Colonnes' }).click();
    await expect(main.getByRole('button', { name: 'Retour à la revue' })).toBeVisible();
    await settle(page);
    return main;
}

/** Ligne de la revue d'import (tableau en large, carte en étroit). */
function importLine(page: Page, text: string): Locator {
    return page.getByRole('main').locator('tr, article').filter({ hasText: text, visible: true }).first();
}

test.describe('Imports', () => {
    test('liste et modèles @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/imports', 'Imports');
        await snapScreens(page, 'imports');
        await page.getByRole('navigation', { name: 'Vue' }).getByRole('link', { name: 'Modèles' }).click();
        await expect(page).toHaveURL(/\/imports\/modeles/);
        await snapScreens(page, 'imports--modeles');
    });

    test('modale d’import', async ({ page }) => {
        const dialog = await openUpload(page);
        await snapDialog(page, dialog, 'imports--envoi');
        const account = dialog.getByRole('combobox', { name: 'Compte cible' });
        await openCombobox(page, account);
        await shot(page, 'imports--envoi--compte');
        await closeCombobox(page, account);
        // Fichier refusé : ancien format Excel.
        await dialog.locator('input[type="file"]').setInputFiles({
            name: 'releve.xls',
            mimeType: 'application/vnd.ms-excel',
            buffer: Buffer.from('ancien classeur')
        });
        await expect(dialog.getByText(/non pris en charge|La démo lit les relevés/)).toBeVisible();
        await snapDialog(page, dialog, 'imports--envoi--erreur-fichier');
    });

    test('modale d’import : relevé d’exemple', async ({ page }) => {
        const dialog = await openUpload(page);
        await dialog.getByRole('button', { name: 'Utiliser le relevé d’exemple →' }).click();
        await expect(dialog.getByText('releve-exemple.csv')).toBeVisible();
        await snapDialog(page, dialog, 'imports--envoi--exemple');
        const template = dialog.getByRole('combobox', { name: 'Modèle' });
        await openCombobox(page, template);
        await shot(page, 'imports--envoi--modele');
        await closeCombobox(page, template);
        const paymentMethod = dialog.getByRole('combobox', { name: 'Moyen de paiement par défaut' });
        await openCombobox(page, paymentMethod);
        await shot(page, 'imports--envoi--moyen-de-paiement');
    });

    test('revue @breakpoints', async ({ page }) => {
        await openSampleImport(page);
        await snapScreens(page, 'import');
        // Onglets de lignes sans aria-current : l'URL et le compteur font foi.
        await page.getByRole('navigation', { name: 'Lignes' }).getByRole('button', { name: 'À valider 1' }).click();
        await expect(page).toHaveURL(/status=aValider/);
        // Compteur de lignes masqué sur téléphone : présent dans la page, il sert de repère.
        await expect(page.getByRole('main').getByText('1 ligne', { exact: true })).toBeAttached();
        await shot(page, 'import--a-valider');
    });

    test('revue : tri, actions groupées et recherche', async ({ page }) => {
        await openSampleImport(page);
        await openFilter(page, 'Trier');
        await shot(page, 'import--tri');
        await closeFilter(page);
        // ≤ 767 px : bouton « Actions groupées » de largeur nulle dans la barre de filtres (voir rapport).
        if (!isMobile(page)) {
            const bulk = page.getByRole('main').getByRole('button', { name: 'Actions groupées' });
            await openMenu(bulk);
            await shot(page, 'import--actions-groupees');
            await closeMenu(page, bulk);
        }
        await boardSearch(page, 'zzzz');
        await expect(page.getByText('Aucune ligne ne correspond à cette recherche.')).toBeVisible();
        await shot(page, 'import--recherche-vide');
    });

    test('revue : correction d’une ligne', async ({ page }) => {
        await openSampleImport(page);
        const duplicate = importLine(page, 'Identique à la ligne 10');
        await duplicate.getByRole('button', { name: 'Corriger' }).click();
        const dialog = page.getByRole('dialog', { name: /^Ligne \d+$/ });
        await snapDialog(page, dialog, 'import--ligne');
        await closeDialog(dialog);

        await duplicate.getByRole('button', { name: 'Ignorer' }).click();
        await expect(duplicate).toContainText('Ignorée');
        // Défilement laissé par le clic variable d'un passage à l'autre à 320 px : ligne centrée, souris écartée.
        await duplicate.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        // À 768 px, la page déborde à l'horizontale (bug relevé) ; pour montrer « Ignorer » en entier, le clic de Playwright
        // fait parfois défiler le cadre de l'application (`.shell`, overflow: hidden, 16 px ; 2 rejeux sur 3 le 2026-12-17),
        // ce qu'un doigt ne peut pas faire. On revient à l'état d'un vrai toucher.
        await page.locator('.shell').evaluate((el) => {
            el.scrollLeft = 0;
        });
        await moveMouseAway(page);
        await shot(page, 'import--ligne-ignoree');
    });

    test('revue : listes d’une ligne', async ({ page }) => {
        await openSampleImport(page);
        await importLine(page, 'Identique à la ligne 10').getByRole('button', { name: 'Corriger' }).click();
        const dialog = page.getByRole('dialog', { name: /^Ligne \d+$/ });
        await expect(dialog).toBeVisible();
        const date = dialog.getByRole('combobox', { name: 'Date d’opération *' });
        await openCalendar(page, date, 'Date d’opération');
        await shot(page, 'import--ligne--calendrier');
        await closeCalendar(page, date, 'Date d’opération');
        await snapComboboxes(
            page,
            dialog,
            [
                ['Catégorie', 'import--ligne--categorie'],
                ['Moyen de paiement', 'import--ligne--moyen-de-paiement'],
                ['Échéance récurrente', 'import--ligne--echeance']
            ],
            true
        );
        await snapTierPicker(page, dialog, 'Tiers', 'import--ligne--tiers', true);
    });

    test('revue : validation et colonnes', async ({ page }) => {
        await openSampleImport(page);
        await page.getByRole('main').getByRole('button', { name: 'Valider l’import' }).click();
        const commit = page.getByRole('dialog', { name: 'Valider l’import' });
        await expect(commit.getByText(/transactions à créer/)).toBeVisible();
        await snapDialog(page, commit, 'import--validation');
        await closeDialog(commit);

        await page.getByRole('main').getByRole('button', { name: 'Colonnes' }).click();
        await expect(page.getByRole('button', { name: 'Retour à la revue' })).toBeVisible();
        await snapScreens(page, 'import--colonnes');
    });

    test('colonnes : lecture, format et modèle', async ({ page }) => {
        const main = await openMappingView(page);
        await snapComboboxes(
            page,
            main,
            [
                ['Encodage', 'import--colonnes--encodage'],
                ['Séparateur', 'import--colonnes--separateur'],
                ['Format de date', 'import--colonnes--format-de-date'],
                ['Séparateur décimal', 'import--colonnes--separateur-decimal'],
                ['Moyen de paiement par défaut', 'import--colonnes--moyen-de-paiement'],
                ['Appliquer un modèle', 'import--colonnes--modele']
            ],
            true
        );

        // Revue en cours (lignes à valider) : relire le fichier perdrait les corrections, d'où la confirmation.
        await main.getByRole('button', { name: 'Appliquer le mapping' }).click();
        const confirm = page.getByRole('dialog', { name: 'Relire le fichier ?' });
        await expect(confirm).toBeVisible();
        await shot(page, 'import--colonnes--relire');
        await cancelDialog(confirm);
    });

    test('colonnes : champs et modes de montant', async ({ page }) => {
        const main = await openMappingView(page);
        await snapComboboxes(
            page,
            main,
            [
                ['Date d’opération *', 'import--colonnes--champ-date'],
                ['Libellé *', 'import--colonnes--champ-libelle'],
                ['Montant *', 'import--colonnes--champ-montant'],
                ['Date de valeur', 'import--colonnes--champ-date-de-valeur'],
                ['Devise', 'import--colonnes--champ-devise'],
                ['Solde', 'import--colonnes--champ-solde'],
                ['Catégorie', 'import--colonnes--champ-categorie'],
                ['Tiers', 'import--colonnes--champ-tiers'],
                ['Moyen de paiement', 'import--colonnes--champ-moyen-de-paiement']
            ],
            true
        );

        const modes = main.getByRole('radiogroup', { name: 'Colonnes de montant' });
        const debitCredit = modes.getByRole('radio', { name: /^Débit \/ crédit/ });
        await debitCredit.click();
        await expect(debitCredit).toHaveAttribute('aria-checked', 'true');
        await expect(main.getByRole('combobox', { name: 'Débit', exact: true })).toBeVisible();
        await settle(page);
        await moveMouseAway(page);
        await shot(page, 'import--colonnes--debit-credit');
        await snapComboboxes(
            page,
            main,
            [
                ['Débit', 'import--colonnes--champ-debit'],
                ['Crédit', 'import--colonnes--champ-credit']
            ],
            true
        );
    });

    test('en-tête : modèle, abandon et suppression', async ({ page }) => {
        await openSampleImport(page);
        await page.getByRole('main').getByRole('button', { name: 'Enregistrer comme modèle' }).click();
        const template = page.getByRole('dialog', { name: 'Enregistrer comme modèle' });
        await snapDialog(page, template, 'import--modele');
        await closeDialog(template);

        await page.getByRole('main').getByRole('button', { name: 'Abandonner' }).click();
        const cancel = page.getByRole('dialog', { name: 'Abandonner cet import ?' });
        await expect(cancel).toBeVisible();
        await shot(page, 'import--abandon');
        await cancelDialog(cancel);

        await page.getByRole('main').getByRole('button', { name: 'Supprimer' }).click();
        const remove = page.getByRole('dialog', { name: 'Supprimer cet import ?' });
        await expect(remove).toBeVisible();
        await shot(page, 'import--suppression');
        await cancelDialog(remove);
    });

    test('import validé', async ({ page }) => {
        await commitSampleImport(page);
        await snapScreens(page, 'import--valide');
        await page.getByRole('main').getByRole('button', { name: 'Annuler cet import' }).click();
        const revert = page.getByRole('dialog', { name: 'Annuler cet import ?' });
        await expect(revert).toBeVisible();
        await shot(page, 'import--valide--annulation');
        await cancelDialog(revert);
    });

    test('historique des imports', async ({ page }) => {
        await commitSampleImport(page);
        // Navigation interne : recharger la page viderait la démo.
        await page.getByRole('main').getByRole('link', { name: 'Imports', exact: true }).click();
        await expect(page.getByRole('heading', { level: 1, name: 'Imports' })).toBeVisible();
        await expect(page.getByRole('main').getByText('releve-exemple.csv')).toBeVisible();
        await snapScreens(page, 'imports--historique');
        await openFilter(page, 'Statut');
        await shot(page, 'imports--historique--statut');
        await closeFilter(page);
        await openFilter(page, 'Compte');
        await shot(page, 'imports--historique--compte');
    });

    test('modèle : erreur, enregistrement et gestion', async ({ page }) => {
        await openSampleImport(page);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Enregistrer comme modèle' }).click();
        const save = page.getByRole('dialog', { name: 'Enregistrer comme modèle' });
        const name = save.getByRole('textbox', { name: 'Nom' });
        // Bouton inactif sans nom : l'erreur s'affiche à la validation par Entrée.
        await name.fill('');
        await name.press('Enter');
        await expect(save.getByText('Le nom est obligatoire.')).toBeVisible();
        await snapDialog(page, save, 'import--modele--erreurs');
        await save.getByRole('button', { name: 'Banque', exact: true }).click();
        const banks = page.getByRole('listbox', { name: 'Banque' });
        await expect(banks.getByRole('option').first()).toBeVisible();
        await shot(page, 'import--modele--banque');
        await page.keyboard.press('Escape');
        await expect(banks).toBeHidden();
        await name.fill('Relevé UBS');
        await save.getByRole('button', { name: 'Enregistrer', exact: true }).click();
        await expect(save).toBeHidden();
        await expect(main.getByText('Modèle enregistré. Il sera proposé au prochain import.')).toBeVisible();
        await shot(page, 'import--modele--enregistre');

        // Navigation interne : recharger la page viderait la démo.
        await main.getByRole('link', { name: 'Imports', exact: true }).click();
        await expect(page.getByRole('heading', { level: 1, name: 'Imports' })).toBeVisible();
        await page.getByRole('navigation', { name: 'Vue' }).getByRole('link', { name: 'Modèles' }).click();
        await expect(main.getByText('Relevé UBS', { exact: true })).toBeVisible();
        await snapScreens(page, 'imports--modeles--rempli');

        await main.getByRole('button', { name: 'Modifier le modèle' }).click();
        const edit = page.getByRole('dialog', { name: 'Modifier le modèle' });
        await expect(edit.getByRole('checkbox', { name: 'Proposer ce modèle à l’import' })).toBeChecked();
        await snapDialog(page, edit, 'imports--modeles--modification');
        await closeDialog(edit);

        const removeButton = main.getByRole('button', { name: 'Supprimer le modèle' });
        await scrollToStart(removeButton);
        await removeButton.click();
        const remove = page.getByRole('dialog', { name: 'Supprimer ce modèle ?' });
        await expect(remove).toBeVisible();
        await shot(page, 'imports--modeles--suppression');
        await cancelDialog(remove);
    });

    test('import introuvable', async ({ page }) => {
        await openDemo(page, '/finances/imports/IMPINCONNU', 'Import');
        await expect(
            page.getByText('Cet import n’est plus disponible. Il a peut-être été supprimé depuis un autre appareil.')
        ).toBeVisible();
        await shot(page, 'import-introuvable');
    });
});

test.describe('Imports : échéances récurrentes', () => {
    // La démo ne propose aucune échéance à rapprocher : jeu du banc (Swisscom en retard, CFF et Netflix).
    test.use({ benchData: ['finances-echeances-import'] });

    test('revue : échéance récurrente d’une ligne', async ({ page }) => {
        await openSampleImport(page);
        await importLine(page, 'Identique à la ligne 10').getByRole('button', { name: 'Corriger' }).click();
        const dialog = page.getByRole('dialog', { name: /^Ligne \d+$/ });
        await expect(dialog).toBeVisible();
        const due = dialog.getByRole('combobox', { name: 'Échéance récurrente', exact: true });
        await openCombobox(page, due);
        const option = page.getByRole('option', { name: /^Abonnement CFF/ });
        await expect(option).toBeVisible();
        await expect(page.getByRole('option')).toHaveCount(4);
        await shot(page, 'import--ligne--echeance--candidates');

        await option.click();
        await expect(due).toHaveAttribute('aria-expanded', 'false');
        await expect(dialog.getByText('Réglée par cette ligne à la validation de l’import.')).toBeVisible();
        await snapDialog(page, dialog, 'import--ligne--echeance-choisie');
    });
});

/* ───────────────────────────── Récurrences ───────────────────────────── */

/** Bouton « Ajouter » des récurrences (menu des natures ou des types). */
function recurringCreate(page: Page): Locator {
    return page.getByRole('main').getByRole('button', { name: 'Ajouter', exact: true });
}

/** Ouvre la modale de création d'une charge « Abonnement » depuis la page Charges. */
async function openExpenseCreate(page: Page): Promise<Locator> {
    await openDemo(page, '/finances/recurrences/charges', 'Charges');
    const menu = await openMenu(recurringCreate(page));
    await chooseMenuEntry(listItem(menu, 'Abonnement'), recurringCreate(page));
    const dialog = page.getByRole('dialog', { name: 'Nouvelle charge récurrente' });
    await expect(dialog).toBeVisible();
    return dialog;
}

test.describe('Récurrences', () => {
    test('vue d’ensemble @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/recurrences', 'Récurrences');
        await snapScreens(page, 'recurrences');
        const menu = await openMenu(recurringCreate(page));
        await expect(listItem(menu, 'Une dépense')).toBeVisible();
        await shot(page, 'recurrences--ajout');
    });

    test('vue d’ensemble : filtres', async ({ page }) => {
        await openDemo(page, '/finances/recurrences', 'Récurrences');
        if (isMobile(page)) {
            await page.getByRole('main').getByRole('button', { name: 'Filtres' }).click();
            await expect(page.getByRole('button', { name: 'Terminé' })).toBeVisible();
            await shot(page, 'recurrences--filtres');
            await page.getByRole('button', { name: 'Terminé' }).click();
            await expect(page.getByRole('button', { name: 'Terminé' })).toBeHidden();
        } else {
            await openFilter(page, 'Trier');
            await shot(page, 'recurrences--tri');
            await closeFilter(page);
            await openFilter(page, 'Montant');
            await shot(page, 'recurrences--montant');
            await closeFilter(page);
            await openFilter(page, 'Compte');
            await shot(page, 'recurrences--compte');
            await closeFilter(page);
        }
    });

    test('vue d’ensemble : recherche sans résultat', async ({ page }) => {
        await openDemo(page, '/finances/recurrences', 'Récurrences');
        await boardSearch(page, 'zzzz');
        await expect(page.getByText('Aucune récurrence ne correspond à ces filtres.')).toBeVisible();
        await shot(page, 'recurrences--recherche-vide');
    });

    test('suggestions', async ({ page }) => {
        await openDemo(page, '/finances/recurrences', 'Récurrences');
        await page.getByRole('main').getByRole('button', { name: 'Suggestions' }).click();
        const suggestions = page.getByRole('dialog', { name: 'Récurrences détectées' });
        await snapDialog(page, suggestions, 'recurrences--suggestions');
        await snapComboboxes(page, suggestions, [['Compte', 'recurrences--suggestions--compte']]);
    });

    test('création : choix de la nature et du type', async ({ page }) => {
        await openDemo(page, '/finances/recurrences?create=1', 'Récurrences');
        const pick = page.getByRole('dialog', { name: 'Quel type de récurrence ?' });
        await snapDialog(page, pick, 'recurrences--creation--nature');
        await listItem(pick, 'Une dépense').click();
        await expect(listItem(pick, 'Abonnement')).toBeVisible();
        await snapDialog(page, pick, 'recurrences--creation--type');
    });

    test('charges @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges', 'Charges');
        await snapScreens(page, 'recurrences-charges');
        const menu = await openMenu(recurringCreate(page));
        await expect(listItem(menu, 'Abonnement')).toBeVisible();
        await shot(page, 'recurrences-charges--ajout');
    });

    test('charges : modification et suppression', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges', 'Charges');
        const row = listRow(page, 'data-recurring-id', 'Loyer');
        await rowAction(page, row, 'Modifier');
        const dialog = page.getByRole('dialog', { name: 'Modifier la charge' });
        await snapDialog(page, dialog, 'recurrences-charges--modification');
        await closeDialog(dialog);
        await moveMouseAway(page);

        await rowAction(page, row, 'Supprimer');
        const remove = page.getByRole('dialog', { name: 'Supprimer cette charge ?' });
        await expect(remove).toBeVisible();
        await shot(page, 'recurrences-charges--suppression');
        await cancelDialog(remove);
    });

    test('création d’une charge : formulaire', async ({ page }) => {
        const dialog = await openExpenseCreate(page);
        await snapDialog(page, dialog, 'recurrences--creation');
        const frequency = dialog.getByRole('combobox', { name: 'Fréquence' });
        await openCombobox(page, frequency);
        await shot(page, 'recurrences--creation--frequence');
        await closeCombobox(page, frequency);
        await openCalendar(page, dialog.getByRole('combobox', { name: 'Début' }), 'Début');
        await shot(page, 'recurrences--creation--calendrier');
    });

    test('création d’une charge : erreurs et classification', async ({ page }) => {
        const dialog = await openExpenseCreate(page);
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le nom est obligatoire.')).toBeVisible();
        await snapDialog(page, dialog, 'recurrences--creation--erreurs');
        await dialogTab(dialog, 'Nouvelle charge récurrente', 'Classification');
        await snapDialog(page, dialog, 'recurrences--creation--classification');
        const category = dialog.getByRole('combobox', { name: 'Catégorie' });
        await openCombobox(page, category);
        await shot(page, 'recurrences--creation--categorie');
    });

    test('création d’une charge : compte, type et fin', async ({ page }) => {
        const dialog = await openExpenseCreate(page);
        await snapComboboxes(
            page,
            dialog,
            [
                ['Compte', 'recurrences--creation--compte'],
                ['Type de charge', 'recurrences--creation--type-de-charge']
            ],
            true
        );
        await openCalendar(page, dialog.getByRole('combobox', { name: 'Fin', exact: true }), 'Fin');
        await shot(page, 'recurrences--creation--calendrier-fin');
    });

    test('création d’une charge : listes de classification', async ({ page }) => {
        const dialog = await openExpenseCreate(page);
        await dialogTab(dialog, 'Nouvelle charge récurrente', 'Classification');
        await snapComboboxes(
            page,
            dialog,
            [
                ['Moyen de paiement', 'recurrences--creation--moyen-de-paiement'],
                ['Ajouter un tag', 'recurrences--creation--tags']
            ],
            true
        );
        await snapTierPicker(page, dialog, 'Tiers', 'recurrences--creation--tiers', true);
    });

    test('revenus @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/revenus', 'Revenus');
        await snapScreens(page, 'recurrences-revenus');
        const menu = await openMenu(recurringCreate(page));
        await expect(listItem(menu, 'Salaire')).toBeVisible();
        await shot(page, 'recurrences-revenus--ajout');
    });

    test('revenus : modification et suppression', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/revenus', 'Revenus');
        const row = listRow(page, 'data-recurring-id', 'Salaire');
        await rowAction(page, row, 'Modifier');
        const dialog = page.getByRole('dialog', { name: 'Modifier le revenu' });
        await snapDialog(page, dialog, 'recurrences-revenus--modification');
        await closeDialog(dialog);
        await moveMouseAway(page);

        await rowAction(page, row, 'Supprimer');
        const remove = page.getByRole('dialog', { name: 'Supprimer ce revenu ?' });
        await expect(remove).toBeVisible();
        await shot(page, 'recurrences-revenus--suppression');
        await cancelDialog(remove);
    });

    test('échéances @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/echeances', 'Échéances');
        await snapScreens(page, 'recurrences-echeances');
    });

    test('échéances : tri et filtre', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/echeances', 'Échéances');
        if (isMobile(page)) {
            await page.getByRole('main').getByRole('button', { name: 'Filtres' }).click();
            await expect(page.getByRole('button', { name: 'Terminé' })).toBeVisible();
            await shot(page, 'recurrences-echeances--filtres');
            return;
        }
        await openFilter(page, 'Trier');
        await shot(page, 'recurrences-echeances--tri');
        await closeFilter(page);
        await openFilter(page, 'Filtre');
        await shot(page, 'recurrences-echeances--filtre');
        const state = page.getByRole('combobox', { name: 'Statut' });
        await openCombobox(page, state);
        await shot(page, 'recurrences-echeances--filtre--statut');
    });

    test('création d’une charge : pause et changement de tarif', async ({ page }) => {
        const dialog = await openExpenseCreate(page);
        await dialog.getByRole('checkbox', { name: 'Actif', exact: true }).uncheck();
        await expect(dialog.getByText('Les échéances déjà prévues restent à traiter.')).toBeVisible();
        await dialog.getByRole('button', { name: 'Ajouter un changement de tarif' }).click();
        await expect(dialog.getByRole('button', { name: 'Retirer ce tarif' })).toBeVisible();
        await snapDialog(page, dialog, 'recurrences--creation--pause-et-tarif');
    });

    test('création d’une charge : virement permanent et facture unique', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges', 'Charges');
        const menu = await openMenu(recurringCreate(page));
        await chooseMenuEntry(listItem(menu, 'Virement permanent'), recurringCreate(page));
        const dialog = page.getByRole('dialog', { name: 'Nouvelle charge récurrente' });
        await expect(dialog.getByRole('combobox', { name: 'Compte crédité' })).toBeVisible();
        await snapDialog(page, dialog, 'recurrences--creation--virement');
        await snapComboboxes(page, dialog, [['Compte crédité', 'recurrences--creation--virement--compte-credite']]);
        const oneOff = dialog.getByRole('checkbox', { name: 'Une seule échéance (facture)' });
        await oneOff.check();
        await expect(oneOff).toBeChecked();
        await snapDialog(page, dialog, 'recurrences--creation--facture-unique');
    });

    test('création d’un revenu : formulaire', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/revenus', 'Revenus');
        const menu = await openMenu(recurringCreate(page));
        await chooseMenuEntry(listItem(menu, 'Salaire'), recurringCreate(page));
        const dialog = page.getByRole('dialog', { name: 'Nouveau revenu récurrent' });
        await snapDialog(page, dialog, 'recurrences-revenus--creation');
        await snapComboboxes(page, dialog, [['Type de revenu', 'recurrences-revenus--creation--type']]);
    });
});

/* ───────────────────────────── Fiche récurrence ───────────────────────────── */

const DETAIL_TABS = 'Sections de la récurrence';

test.describe('Fiche récurrence', () => {
    test('charge : informations et échéances @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges/REXLOYR', 'Loyer');
        await snapScreens(page, 'recurrence-charge');
        await pageTab(page, DETAIL_TABS, 'Échéances');
        await snapScreens(page, 'recurrence-charge--echeances');
    });

    test('charge : confirmer une échéance', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges/REXLOYR?tab=dues', 'Loyer');
        await page.getByRole('main').getByRole('button', { name: 'Confirmer' }).first().click();
        const confirm = page.getByRole('dialog', { name: 'Confirmer le paiement' });
        await snapDialog(page, confirm, 'recurrence-charge--confirmation');
        const date = confirm.getByRole('combobox', { name: 'Date', exact: true });
        await openCalendar(page, date, 'Date');
        await shot(page, 'recurrence-charge--confirmation--calendrier');
        await closeCalendar(page, date, 'Date');
        await snapComboboxes(page, confirm, [['Moyen de paiement', 'recurrence-charge--confirmation--moyen-de-paiement']]);
    });

    test('charge : ignorer une échéance', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges/REXLOYR?tab=dues', 'Loyer');
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Ignorer' }).first().click();
        const skip = page.getByRole('dialog', { name: 'Ignorer cette échéance ?' });
        await expect(skip).toBeVisible();
        await shot(page, 'recurrence-charge--ignorer');
        await cancelDialog(skip);
    });

    test('charge : justificatifs', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges/REXLOYR', 'Loyer');
        await pageTab(page, DETAIL_TABS, 'Justificatifs');
        await snapScreens(page, 'recurrence-charge--justificatifs');
    });

    test('charge : transactions liées', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges/REXLOYR', 'Loyer');
        await pageTab(page, DETAIL_TABS, 'Transactions');
        // La démo ne filtre pas la liste par récurrence : toutes les transactions s'affichent (voir rapport).
        await snapScreens(page, 'recurrence-charge--transactions');
        await page.getByRole('main').getByRole('button', { name: 'Lier', exact: true }).click();
        const link = page.getByRole('dialog', { name: 'Lier une transaction' });
        await expect(link).toBeVisible();
        await snapDialog(page, link, 'recurrence-charge--lier');
    });

    test('assurance maladie', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges/REXCSS1', 'Assurance maladie');
        await expect(page.getByRole('link', { name: 'Comparer les franchises LAMal' })).toBeVisible();
        await snapScreens(page, 'recurrence-assurance');
    });

    test('revenu @breakpoints', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/revenus/RINSAL1', 'Salaire');
        await snapScreens(page, 'recurrence-revenu');
        await pageTab(page, DETAIL_TABS, 'Échéances');
        await snapScreens(page, 'recurrence-revenu--echeances');
        await page.getByRole('main').getByRole('button', { name: 'Confirmer' }).first().click();
        await snapDialog(page, page.getByRole('dialog', { name: 'Confirmer l’encaissement' }), 'recurrence-revenu--confirmation');
    });

    test('charge : échéances repliées et envoi', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges/REXLOYR?tab=dues', 'Loyer');
        const main = page.getByRole('main');
        // Loyer : seulement des échéances à venir (aucune transaction existante liée).
        const upcoming = main.getByRole('button', { name: /^Transactions à venir/ });
        await upcoming.click();
        await expect(upcoming).toHaveAttribute('aria-expanded', 'false');
        await shot(page, 'recurrence-charge--echeances--repliees');

        await main.getByRole('button', { name: 'Envoyer à…' }).click();
        const send = page.getByRole('dialog', { name: 'Envoyer une charge récurrente' });
        await snapDialog(page, send, 'recurrence-charge--envoi');
        await snapComboboxes(page, send, [['Destinataire', 'recurrence-charge--envoi--destinataire']]);
    });

    test('facture QR : échéance et référence de paiement', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges/REXQRBL?tab=dues', 'Décompte de charges');
        await expect(page.getByRole('main').getByText(/RF18 5390 0754 7034/)).toBeVisible();
        await snapScreens(page, 'recurrence-facture--echeances');
    });

    test('assurance maladie : modification', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges/REXCSS1', 'Assurance maladie');
        await page.getByRole('main').getByRole('button', { name: 'Modifier', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Modifier la charge' });
        const insurance = dialog.getByRole('combobox', { name: 'Type d’assurance' });
        await expect(insurance).toBeVisible();
        await snapDialog(page, dialog, 'recurrence-assurance--modification');
        await openCombobox(page, insurance);
        await shot(page, 'recurrence-assurance--modification--type');
    });

    test('récurrence introuvable', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/charges/REXINCONNU', 'Récurrences');
        await expect(page.getByText('Charge, revenu ou échéance introuvable.')).toBeVisible();
        await shot(page, 'recurrence-introuvable');
    });
});

/* ───────────────────────────── Justificatifs remplis ───────────────────────────── */

test.describe('Justificatifs remplis', () => {
    // La démo n'a aucun fichier : jeu du banc (trois justificatifs sur un compte, deux sur un revenu récurrent).
    test.use({ benchData: ['finances-justificatifs'] });

    test('compte', async ({ page }) => {
        await openDemo(page, '/finances/comptes/ACCCOUR?tab=documents', 'Compte courant');
        await expect(page.getByRole('main').getByText('carte-debit-recto.jpg')).toBeVisible();
        await snapScreens(page, 'compte--justificatifs--rempli');
    });

    test('revenu récurrent', async ({ page }) => {
        await openDemo(page, '/finances/recurrences/revenus/RINSAL1', 'Salaire');
        await pageTab(page, DETAIL_TABS, 'Justificatifs');
        await expect(page.getByRole('main').getByText('contrat-ouverture-compte.pdf')).toBeVisible();
        await snapScreens(page, 'recurrence-revenu--justificatifs');
    });
});

test.describe('Imports : classeur Excel', () => {
    // La démo n'accepte que le CSV : jeu du banc qui présente le relevé d'exemple comme un classeur à deux feuilles.
    test.use({ benchData: ['finances-import-classeur'] });

    test('colonnes : feuille', async ({ page }) => {
        const main = await openMappingView(page, 'releve-exemple.xlsx');
        await expect(main.getByRole('combobox', { name: 'Encodage', exact: true })).toHaveCount(0);
        await snapComboboxes(page, main, [['Feuille', 'import--colonnes--feuille']], true);
    });
});
