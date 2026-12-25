import type { Locator, Page } from '@playwright/test';
import { benchOutput, benchStage, expect, openBench, openDemo, scrollLikeApp, settle, test } from '../support/bench';

/**
 * Caractérisation du comportement des superpositions (AppMenu, AppTooltip, AppDialog par AppModalBase /
 * AppModalTabs / AppConfirmationModal, AppBottomSheet, AppOverlay) : ouverture, ARIA, clavier, Échap, clic à côté,
 * piège et retour du focus, verrouillage du défilement, surcouches empilées, retour arrière, placement des menus.
 * Ces tests décrivent ce qui se passe aujourd'hui, même quand c'est étrange ; la version maison devra les passer tels quels.
 */

const SECTION = 'SuperpositionsBench';

interface CaseState {
    ouvert?: boolean;
    evenements: string[];
    [key: string]: unknown;
}

async function output(page: Page, id: string): Promise<CaseState> {
    return JSON.parse((await benchOutput(page, id).textContent()) ?? 'null') as CaseState;
}

function isPhone(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) < 768;
}

/** Place un cas en haut (au milieu, en bas) de l'écran. */
async function showCase(page: Page, id: string, block: 'start' | 'center' | 'end' = 'start'): Promise<Locator> {
    await page.locator(`[data-bench="${id}"]`).evaluate((el, where) => el.scrollIntoView({ block: where }), block);
    return benchStage(page, id);
}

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

/** Ouvre un menu au clic et attend la fin de sa transition (pile des surcouches à jour). */
async function openMenu(trigger: Locator): Promise<Locator> {
    await trigger.click();
    const content = await menuContent(trigger);
    await expect(content).toBeVisible();
    await settle(trigger.page());
    return content;
}

/** Boîte de dialogue active la plus haute (modale, confirmation, panneau du bas) : son contenu. */
function topDialog(page: Page): Locator {
    return page.locator('.app-dialog.app-overlay--active > .app-overlay__content').last();
}

const activeDialogs = (page: Page) => page.locator('.app-dialog.app-overlay--active');

async function openDialog(page: Page, id: string, button?: string): Promise<Locator> {
    const stage = await showCase(page, id);
    const trigger = button ? stage.getByRole('button', { name: button, exact: true }) : stage.getByRole('button').first();
    await trigger.click();
    const dialog = topDialog(page);
    await expect(dialog).toBeVisible();
    await settle(page);
    return dialog;
}

const activeTooltip = (page: Page) => page.locator('.app-tooltip.app-overlay--active > .app-overlay__content');

/** Élément qui a le focus : « balise « nom » (cas) », pour un message d'échec lisible. */
async function focusedElement(page: Page): Promise<string> {
    return page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return 'body';
        const label = el.getAttribute('aria-label') || el.textContent || '';
        const where =
            el.closest('[data-bench]')?.getAttribute('data-bench') ??
            (el.closest('.app-dialog') ? 'modale' : el.closest('.app-menu') ? 'menu' : el.closest('.app-overlay') ? 'surcouche' : 'page');
        return `${el.tagName.toLowerCase()} « ${label.replace(/\s+/g, ' ').trim().slice(0, 40)} » (${where})`;
    });
}

/** Géométrie d'un élément (fenêtre). */
function box(locator: Locator): Promise<{ top: number; right: number; bottom: number; left: number; width: number; height: number }> {
    return locator.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left, width: rect.width, height: rect.height };
    });
}

/**
 * Position du menu : écarts à son activateur (`dessous`, `dessus`, `gauche`, `droite` : bords du menu moins bords de
 * l'activateur) et position dans la fenêtre (`menuGauche`, `menuHaut`, `menuBas` : distance au bord de la fenêtre ;
 * `largeur`). Mesures en px CSS, non arrondies.
 */
type Placement = Record<'dessous' | 'dessus' | 'gauche' | 'droite' | 'menuGauche' | 'menuHaut' | 'menuBas' | 'largeur', number>;

async function placement(trigger: Locator, content: Locator): Promise<Placement> {
    const [anchor, menu, height] = await Promise.all([box(trigger), box(content), trigger.page().evaluate(() => window.innerHeight)]);
    return {
        dessous: menu.top - anchor.bottom,
        dessus: anchor.top - menu.bottom,
        gauche: menu.left - anchor.left,
        droite: menu.right - anchor.right,
        menuGauche: menu.left,
        menuHaut: menu.top,
        menuBas: height - menu.bottom,
        largeur: menu.width
    };
}

/**
 * Compare les mesures attendues à ±0,5 px : le menu est placé au pixel près, l'activateur peut être
 * placé au demi-pixel (texte centré, bouton à largeur de contenu).
 */
function expectPlacement(actual: Placement, expected: Partial<Placement>, label: string): void {
    const shown = Object.fromEntries(Object.keys(expected).map((key) => [key, Math.round(actual[key as keyof Placement] * 10) / 10]));
    for (const [key, value] of Object.entries(expected)) {
        expect(
            Math.abs(actual[key as keyof Placement] - (value as number)),
            `${label} : ${key} (mesuré ${JSON.stringify(shown)})`
        ).toBeLessThanOrEqual(0.5);
    }
}

type RouterHost = Element & { __vue_app__?: { config: { globalProperties: { $router?: { push(to: string): Promise<unknown> } } } } };

/** Navigation interne (sans rechargement) : une entrée d'historique que le retour arrière du téléphone dépilera. */
async function routerPush(page: Page, to: string): Promise<void> {
    await page.evaluate(async (target) => {
        const router = (document.querySelector('#app') as RouterHost | null)?.__vue_app__?.config.globalProperties.$router;
        if (!router) throw new Error('Routeur de l’application introuvable.');
        await router.push(target);
    }, to);
}

const BENCH_PATH = '/banc-visuel/SuperpositionsBench?theme=BLUE_THEME&lang=fr';
const BENCH_URL = /\/banc-visuel\/SuperpositionsBench\?theme=BLUE_THEME&lang=fr#retour$/;

/**
 * Prépare un retour arrière : deux entrées poussées par le routeur (`#etape`, puis `#retour`). Le retour arrière
 * ramène sur `#etape`, une entrée ordinaire. (Vers l'entrée initiale du banc, posée par `router.replace`, la surcouche
 * ne réagit pas : voir le dernier test.)
 */
async function pushBackEntry(page: Page): Promise<void> {
    await routerPush(page, `${BENCH_PATH}#etape`);
    await routerPush(page, `${BENCH_PATH}#retour`);
    await expect(page).toHaveURL(BENCH_URL);
}

/** Tests ouverts dans la démo (la vraie coquille) : leur `describe` porte ce préfixe, le banc n'est pas ouvert avant. */
const IN_DEMO = 'Démo —';

test.beforeEach(async ({ page }, testInfo) => {
    if (testInfo.titlePath.some((title) => title.startsWith(IN_DEMO))) return;
    await openBench(page, SECTION);
    await scrollLikeApp(page);
});

test.describe('AppMenu : activateur, ARIA, souris', () => {
    test('au repos : aria-haspopup menu, aria-expanded false, aria-controls vers une surcouche pas encore rendue', async ({ page }) => {
        const trigger = menuTrigger(page, 'menu--actions-ligne');
        await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        const controls = await trigger.getAttribute('aria-controls');
        expect(controls).toMatch(/^app-menu-/);
        await expect(page.locator(`[id="${controls}"]`)).toHaveCount(0);

        // Ouvert : la racine téléportée porte l'id, sans rôle ; refermée, elle est retirée de la page (après la transition).
        const content = await openMenu(trigger);
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        const root = page.locator(`[id="${controls}"]`);
        await expect(root).toHaveClass(/app-menu/);
        await expect(root).toHaveClass(/app-overlay--active/);
        await expect(root).not.toHaveAttribute('role', /.*/);
        await page.keyboard.press('Escape');
        await expect(content).toBeHidden();
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await expect(root).toHaveCount(0);
    });

    test('nom accessible du bouton inchangé quand son menu est ouvert (pas d’aria-owns, qui y ajouterait le texte du menu)', async ({
        page
    }) => {
        const stage = await showCase(page, 'menu--bords');
        const center = stage.locator('button.su-btn');
        await expect(center).toHaveAccessibleName('Centré');
        await openMenu(center);
        await expect(center).not.toHaveAttribute('aria-owns', /.*/);
        await expect(center).toHaveAccessibleName('Centré');
        await page.keyboard.press('Escape');
        const left = stage.getByRole('button', { name: 'Actions au bord gauche' });
        await openMenu(left);
        await expect(left).toHaveAccessibleName('Actions au bord gauche');
    });

    test('activateurs maison : aria-haspopup="true" (TierCreateMenu), aria-expanded suivi par l’en-tête (HeaderShortcuts)', async ({
        page
    }) => {
        const create = benchStage(page, 'menu--creation-voile').getByRole('button', { name: 'Ajouter' });
        await expect(create).toHaveAttribute('aria-haspopup', 'true');
        await expect(create).toHaveAttribute('aria-expanded', 'false');

        const shortcut = benchStage(page, 'menu--en-tete-raccourcis').getByRole('button', { name: 'Gestion' });
        await expect(shortcut).toHaveAttribute('aria-haspopup', 'menu');
        await expect(shortcut).toHaveAttribute('aria-expanded', 'false');
        const content = await openMenu(shortcut);
        await expect(shortcut).toHaveAttribute('aria-expanded', 'true');
        await expect(content.getByRole('link')).toHaveText(['Tiers', 'Fichiers']);
        const disabled = content.locator('.shortcuts__link.is-disabled');
        await expect(disabled).toHaveAttribute('aria-disabled', 'true');
        await expect(disabled).toHaveJSProperty('tagName', 'SPAN');
        await page.keyboard.press('Escape');
        await expect(content).toBeHidden();
        await expect(shortcut).toHaveAttribute('aria-expanded', 'false');
    });

    test('clic : ouvre ; une entrée referme le menu (close-on-content-click) et émet ; le focus revient à l’activateur', async ({
        page
    }) => {
        const id = 'menu--actions-ligne';
        const trigger = menuTrigger(page, id);
        const content = await openMenu(trigger);
        await expect(trigger).toBeFocused();
        expect(await output(page, id)).toEqual({ ouvert: true, evenements: ['update:modelValue:true'] });
        await content.getByRole('button', { name: 'Modifier' }).click();
        await expect(content).toBeHidden();
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(await output(page, id)).toEqual({
            ouvert: false,
            evenements: ['update:modelValue:true', 'clic:modifier', 'update:modelValue:false']
        });
        await expect(trigger).toBeFocused();
    });

    test('clic sur l’activateur ouvert : referme le menu', async ({ page }) => {
        const id = 'menu--actions-ligne';
        const trigger = menuTrigger(page, id);
        const content = await openMenu(trigger);
        await trigger.click();
        await expect(content).toBeHidden();
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: ['update:modelValue:true', 'update:modelValue:false'] });
        await expect(trigger).toBeFocused();
    });

    test('clic à côté (sans voile) : ferme le menu ; le clic atteint l’élément visé (un autre menu s’ouvre)', async ({ page }) => {
        const first = menuTrigger(page, 'menu--actions-ligne');
        const content = await openMenu(first);
        const second = menuTrigger(page, 'menu--actions-decalage-8');
        await second.click();
        await expect(content).toBeHidden();
        await expect(await menuContent(second)).toBeVisible();
        expect(await output(page, 'menu--actions-ligne')).toEqual({
            ouvert: false,
            evenements: ['update:modelValue:true', 'update:modelValue:false']
        });
        expect(await output(page, 'menu--actions-decalage-8')).toEqual({ ouvert: true, evenements: ['update:modelValue:true'] });
    });

    test('clic dans une zone vide : ferme le menu sans voile', async ({ page }) => {
        const id = 'menu--actions-ligne';
        const content = await openMenu(menuTrigger(page, id));
        await page.mouse.click(5, 300);
        await expect(content).toBeHidden();
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: ['update:modelValue:true', 'update:modelValue:false'] });
    });

    test('voile : le clic sur le voile ferme le menu et n’atteint pas la page', async ({ page }) => {
        const id = 'menu--recherche-voile';
        await showCase(page, 'menu--recherche', 'center');
        const behind = menuTrigger(page, 'menu--recherche');
        const target = await box(behind);
        const content = await openMenu(menuTrigger(page, id));
        await expect(page.locator('.app-overlay--active .app-overlay__scrim')).toBeVisible();
        await page.mouse.click(target.left + target.width / 2, target.top + target.height / 2);
        await expect(content).toBeHidden();
        expect(await output(page, id)).toMatchObject({ ouvert: false, evenements: ['update:modelValue:true', 'update:modelValue:false'] });
        expect(await output(page, 'menu--recherche')).toMatchObject({ ouvert: false, evenements: [] });
    });

    test('désactivé : le clic n’ouvre pas le menu, rien n’est émis', async ({ page }) => {
        const id = 'menu--liste-choix-desactivee';
        const trigger = menuTrigger(page, id);
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await trigger.click();
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`)).toHaveCount(0);
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: [] });
    });
});

test.describe('AppMenu : clavier et focus', () => {
    test('Entrée sur l’activateur : ouvre, le focus reste sur l’activateur ; Échap ferme', async ({ page }) => {
        const id = 'menu--actions-ligne';
        const trigger = menuTrigger(page, id);
        await trigger.focus();
        await page.keyboard.press('Enter');
        const content = await menuContent(trigger);
        await expect(content).toBeVisible();
        await expect(trigger).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(content).toBeHidden();
        await expect(trigger).toBeFocused();
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: ['update:modelValue:true', 'update:modelValue:false'] });
    });

    test('flèche bas ou haut sur l’activateur fermé : ouvre le menu et va à la première ou à la dernière entrée', async ({ page }) => {
        const id = 'menu--actions-ligne';
        const trigger = menuTrigger(page, id);
        await trigger.focus();
        await page.keyboard.press('ArrowDown');
        const content = await menuContent(trigger);
        await expect(content).toBeVisible();
        await expect(content.getByRole('button').first()).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(content).toBeHidden();
        await expect(trigger).toBeFocused();

        await page.keyboard.press('ArrowUp');
        await expect(content).toBeVisible();
        await expect(content.getByRole('button', { name: 'Supprimer' })).toBeFocused();
        // Les flèches dans le menu ne parcourent pas les entrées (boutons simples, sans AppList).
        await page.keyboard.press('ArrowUp');
        await expect(content.getByRole('button', { name: 'Supprimer' })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(content).toBeHidden();
        await expect(trigger).toBeFocused();
        expect(await output(page, id)).toEqual({
            ouvert: false,
            evenements: ['update:modelValue:true', 'update:modelValue:false', 'update:modelValue:true', 'update:modelValue:false']
        });
    });

    test('flèches sur l’activateur ouvert : passent dans le menu (première, dernière entrée)', async ({ page }) => {
        const trigger = menuTrigger(page, 'menu--actions-decalage-8');
        const content = await openMenu(trigger);
        await expect(trigger).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(content.getByRole('button', { name: 'Modifier' })).toBeFocused();
        await trigger.focus();
        await page.keyboard.press('ArrowUp');
        // L'entrée désactivée est sautée.
        await expect(content.getByRole('button', { name: 'Supprimer' })).toBeFocused();
    });

    test('liste AppList (compacte) : flèches entre les entrées actives, Entrée choisit et referme', async ({ page }) => {
        const id = 'menu--liste-compacte';
        const trigger = menuTrigger(page, id);
        const content = await openMenu(trigger);
        // Première flèche : première entrée active (l'entrée désactivée est sautée).
        await page.keyboard.press('ArrowDown');
        await expect.poll(() => focusedElement(page)).toBe('div « Restaurer » (menu)');
        await page.keyboard.press('ArrowDown');
        await expect.poll(() => focusedElement(page)).toBe('div « Supprimer » (menu)');
        await page.keyboard.press('Enter');
        await expect(content).toBeHidden();
        expect(await output(page, id)).toEqual({
            ouvert: false,
            evenements: ['update:modelValue:true', 'clic:supprimer', 'update:modelValue:false']
        });
    });

    test('Tab : depuis l’activateur, le focus entre dans le menu ; Tab sur la dernière entrée ferme le menu', async ({ page }) => {
        const id = 'menu--actions-ligne';
        const trigger = menuTrigger(page, id);
        const content = await openMenu(trigger);
        await page.keyboard.press('Tab');
        await expect(content.getByRole('button', { name: 'Modifier' })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(content.getByRole('button', { name: 'Supprimer' })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(content).toBeHidden();
        expect(await focusedElement(page)).toBe('button « Plus d’actions » (menu--actions-decalage-8)');
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: ['update:modelValue:true', 'update:modelValue:false'] });
    });

    test('Maj+Tab sur la première entrée : ferme le menu', async ({ page }) => {
        const trigger = menuTrigger(page, 'menu--actions-ligne');
        const content = await openMenu(trigger);
        await page.keyboard.press('ArrowDown');
        await expect(content.getByRole('button', { name: 'Modifier' })).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(content).toBeHidden();
        // Le focus revient à l'activateur, puis Maj+Tab le porte à l'élément qui le précède (lien d'évitement).
        expect(await focusedElement(page)).toBe('a « Aller au contenu » (page)');
    });

    test('contenu non refermant : saisie et effacement gardent le menu ouvert ; Échap rend le focus à l’activateur', async ({ page }) => {
        const id = 'menu--recherche';
        const trigger = menuTrigger(page, id);
        const content = await openMenu(trigger);
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        const field = content.getByRole('searchbox', { name: 'Rechercher un actif' });
        await expect(field).not.toBeFocused();
        await field.click();
        await page.keyboard.type('golf');
        await expect(content).toBeVisible();
        await content.getByRole('button', { name: 'Effacer la recherche' }).click();
        await expect(field).toHaveValue('');
        await expect(content).toBeVisible();
        expect(await output(page, id)).toEqual({
            ouvert: true,
            evenements: ['update:modelValue:true', 'saisie:g', 'saisie:go', 'saisie:gol', 'saisie:golf', 'clic:effacer'],
            recherche: ''
        });
        await field.focus();
        await page.keyboard.press('Escape');
        await expect(content).toBeHidden();
        await expect(trigger).toBeFocused();
    });

    test('contenu non refermant : Entrée dans le champ vide ferme le menu, pas quand le bouton d’effacement suit', async ({ page }) => {
        const id = 'menu--recherche';
        const trigger = menuTrigger(page, id);
        const content = await openMenu(trigger);
        const field = content.getByRole('searchbox');
        await field.click();
        await page.keyboard.type('golf');
        await page.keyboard.press('Enter');
        await expect(content).toBeVisible();
        await expect(field).toBeFocused();
        await content.getByRole('button', { name: 'Effacer la recherche' }).click();
        await field.focus();
        await page.keyboard.press('Enter');
        await expect(content).toBeHidden();
        await expect(trigger).toBeFocused();
    });

    test('Tab depuis l’activateur d’un menu à champ : le focus va au champ du menu', async ({ page }) => {
        const trigger = menuTrigger(page, 'menu--recherche-voile');
        const content = await openMenu(trigger);
        await page.keyboard.press('Tab');
        await expect(content.getByRole('searchbox')).toBeFocused();
    });
});

test.describe('AppMenu : choix et événements', () => {
    test('liste de choix (v-model) : option choisie (aria-selected), clic sur une autre : émet et referme', async ({ page }) => {
        const id = 'menu--liste-choix';
        const trigger = menuTrigger(page, id);
        const content = await openMenu(trigger);
        const listbox = content.getByRole('listbox', { name: 'Compte' });
        await expect(listbox.getByRole('option', { selected: true })).toHaveText('Compte épargne');
        await listbox.getByRole('option', { name: 'Pilier 3a' }).click();
        await expect(content).toBeHidden();
        await expect(trigger).toHaveText('Pilier 3a');
        expect(await output(page, id)).toEqual({
            ouvert: false,
            evenements: ['update:modelValue:true', 'choix:pilier-3a'],
            choix: 'pilier-3a'
        });
        await expect(trigger).toBeFocused();
    });

    test('filtre déroulant : voile, choix (ferme au clic), compteur, Réinitialiser', async ({ page }) => {
        const id = 'menu--filtre';
        const trigger = benchStage(page, id).getByRole('button');
        const content = await openMenu(trigger);
        await expect(page.locator('.app-overlay--active .app-overlay__scrim')).toBeVisible();
        await expect(content.getByRole('button', { name: 'Réinitialiser' })).toBeDisabled();
        await content.getByRole('option', { name: 'Validé' }).click();
        await expect(content).toBeHidden();
        await expect(trigger).toHaveText('Validé 1');
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: ['choix:valide'], filtre: 'valide' });

        await trigger.click();
        await expect(content).toBeVisible();
        await content.getByRole('button', { name: 'Réinitialiser' }).click();
        await expect(content).toBeHidden();
        await expect(trigger).toHaveText('Statut');
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: ['choix:valide', 'choix:tous'], filtre: '' });
    });

    test('création (TierCreateMenu) : voile, nature choisie émise, menu refermé', async ({ page }) => {
        const id = 'menu--creation-voile';
        const trigger = benchStage(page, id).getByRole('button', { name: 'Ajouter' });
        const content = await openMenu(trigger);
        await expect(page.locator('.app-overlay--active .app-overlay__scrim')).toBeVisible();
        const options = content.getByRole('listitem');
        await expect(options).toHaveCount(5);
        await options.first().click();
        await expect(content).toBeHidden();
        const state = await output(page, id);
        expect(state.evenements).toHaveLength(1);
        expect(state.evenements[0]).toMatch(/^choix:/);
    });
});

test.describe('AppMenu : placement (algorithme « connected »)', () => {
    /**
     * Couples position / décalage de l'application, cas en haut de l'écran, page neuve pour chaque cas (le journal
     * d'un cas élargit sa case : la mise en page dépend de ce qui a été ouvert avant). Mesures relevées le 2026-12-16.
     * 1280 : chaque menu se colle à son activateur ; il se retourne s'il déborderait (création compacte).
     * 320 : les menus trop larges prennent l'écran moins 12 px de chaque côté (296 px, depuis le 2026-12-24) ; liste
     * de choix et filtre `mobile-sheet` deviennent des panneaux du bas (CSS de l'application) ; la liste longue est
     * bornée à l'écran.
     */
    const PLACEMENTS: Record<'large' | 'telephone', ReadonlyArray<[string, Partial<Placement>]>> = {
        large: [
            ['menu--actions-ligne', { dessous: 4, droite: 0 }],
            ['menu--actions-decalage-8', { dessous: 8, droite: 0 }],
            ['menu--liste-compacte', { dessous: 0, droite: 0 }],
            ['menu--creation-voile', { dessous: 8, droite: 0, largeur: 360 }],
            ['menu--creation-voile-compact', { dessous: 8, gauche: 0, largeur: 360 }],
            ['menu--recherche', { dessous: 8, gauche: 0 }],
            ['menu--recherche-voile', { dessous: 8, gauche: 0 }],
            ['menu--action-groupee', { dessous: 8, gauche: 0 }],
            ['menu--echeance', { dessous: 6.5, gauche: 0, largeur: 300 }],
            ['menu--liste-choix', { dessous: 6, gauche: 0, droite: 0 }],
            ['menu--filtre', { dessous: 0, droite: 0, largeur: 240 }],
            ['menu--filtre-panneau-mobile', { dessous: 0, droite: 0, largeur: 280 }],
            ['menu--en-tete-nouveau', { dessous: 12, gauche: 0, largeur: 300 }],
            // Activateur dans la colonne de gauche : le menu (340 px) déborderait à gauche, il s'aligne sur le début (droite 300 = 340 − 40).
            ['menu--en-tete-profil', { dessous: 12, droite: 300, largeur: 340 }],
            ['menu--en-tete-notifications', { dessous: 0, gauche: 0, largeur: 380 }],
            ['menu--en-tete-raccourcis', { dessous: 0, droite: 0, largeur: 280 }],
            ['menu--largeur-libre-fin', { dessous: 8, droite: 0 }],
            ['menu--largeur-libre-debut', { dessous: 0, gauche: 0 }],
            ['menu--longue-liste', { dessous: 4, gauche: 0, menuBas: 28 }]
        ],
        telephone: [
            ['menu--actions-ligne', { dessous: 4, droite: 0 }],
            ['menu--actions-decalage-8', { dessous: 8, droite: 0 }],
            ['menu--liste-compacte', { dessous: 0, menuGauche: 12, largeur: 296 }],
            ['menu--creation-voile', { dessous: 8, menuGauche: 12, largeur: 296 }],
            ['menu--creation-voile-compact', { dessous: 8, menuGauche: 12, largeur: 296 }],
            ['menu--recherche', { dessous: 8, menuGauche: 12, largeur: 296 }],
            ['menu--recherche-voile', { dessous: 8, menuGauche: 12, largeur: 296 }],
            ['menu--action-groupee', { dessous: 8, menuGauche: 12, largeur: 296 }],
            ['menu--echeance', { dessous: 6.5, menuGauche: 12, largeur: 296 }],
            ['menu--liste-choix', { menuGauche: 0, largeur: 320, menuBas: 0 }],
            ['menu--filtre', { dessous: 0, droite: 0, largeur: 240 }],
            ['menu--filtre-panneau-mobile', { menuGauche: 0, largeur: 320, menuBas: 0 }],
            ['menu--en-tete-nouveau', { dessous: 12, menuGauche: 12, largeur: 296 }],
            ['menu--en-tete-profil', { dessous: 12, menuGauche: 12, largeur: 296 }],
            ['menu--en-tete-notifications', { dessous: 0, menuGauche: 12, largeur: 296 }],
            ['menu--en-tete-raccourcis', { dessous: 0, menuGauche: 12, largeur: 280 }],
            ['menu--largeur-libre-fin', { dessous: 8, droite: 0 }],
            ['menu--largeur-libre-debut', { dessous: 0, gauche: 0 }],
            ['menu--longue-liste', { gauche: 0, menuHaut: 12, menuBas: 12 }]
        ]
    };

    // Un test par cas (page neuve) : écart à l'activateur, bord aligné, retourné ou décalé.
    for (const [id] of PLACEMENTS.large) {
        test(`position / décalage : ${id} @mobile`, async ({ page }) => {
            const expected = new Map(PLACEMENTS[isPhone(page) ? 'telephone' : 'large']).get(id) ?? {};
            await showCase(page, id);
            const trigger = menuTrigger(page, id);
            const content = await openMenu(trigger);
            expectPlacement(await placement(trigger, content), expected, id);
        });
    }

    test('bords de l’écran : se retourne (bord gauche, bord droit), centré poussé contre l’activateur @mobile', async ({ page }) => {
        const stage = await showCase(page, 'menu--bords');
        const phone = isPhone(page);
        for (const [label, trigger, expected] of [
            // bottom end tout à gauche : le menu (300 px) s'aligne sur le bord gauche de l'activateur (start).
            [
                'gauche',
                stage.getByRole('button', { name: 'Actions au bord gauche' }),
                phone ? { dessous: 4, menuGauche: 12, largeur: 296 } : { dessous: 4, gauche: 0, largeur: 300 }
            ],
            // bottom (centré) tout à droite : le menu (480 px) finit au bord droit de l'activateur ; sur téléphone,
            // il prend l'écran moins 12 px de chaque côté.
            [
                'centre',
                stage.locator('button.su-btn'),
                phone ? { dessous: 6, menuGauche: 12, largeur: 296 } : { dessous: 6, droite: 0, largeur: 480 }
            ],
            // bottom start tout à droite : il s'aligne sur le bord droit de l'activateur (end).
            [
                'droite',
                stage.getByRole('button', { name: 'Recherche au bord droit' }),
                phone ? { dessous: 8, menuGauche: 12, largeur: 296 } : { dessous: 8, droite: 0, largeur: 300 }
            ]
        ] as const) {
            const content = await openMenu(trigger);
            expectPlacement(await placement(trigger, content), expected, `bord ${label}`);
            await page.keyboard.press('Escape');
            await expect(content).toBeHidden();
            await settle(page);
        }
    });

    test('bas de l’écran : le menu s’ouvre au-dessus de l’activateur, même écart @mobile', async ({ page }) => {
        await scrollLikeApp(page, { space: 'before' });
        const cases: ReadonlyArray<[string, Partial<Placement>]> = isPhone(page)
            ? [
                  ['menu--actions-ligne', { dessus: 4, droite: 0 }],
                  ['menu--en-tete-profil', { dessus: 12, menuGauche: 12 }]
              ]
            : [
                  ['menu--actions-ligne', { dessus: 4, droite: 0 }],
                  ['menu--echeance', { dessus: 6, gauche: 0 }],
                  ['menu--liste-choix', { dessus: 6, gauche: 0, droite: 0 }],
                  // Retourné au-dessus et aligné sur le début, mais à 74 px de l'activateur (au lieu de 12 ; relevé le 2026-12-16).
                  ['menu--en-tete-profil', { dessus: 74, droite: 300 }]
              ];
        for (const [id, expected] of cases) {
            await showCase(page, id, 'end');
            const trigger = menuTrigger(page, id);
            const content = await openMenu(trigger);
            expectPlacement(await placement(trigger, content), expected, id);
            await page.keyboard.press('Escape');
            await expect(content).toBeHidden();
            await settle(page);
        }
    });

    test('après défilement : le menu suit son activateur ; activateur sorti de l’écran : le menu reste ouvert', async ({ page }) => {
        const id = 'menu--actions-ligne';
        await scrollLikeApp(page, { space: 'before' });
        await showCase(page, id, 'center');
        const trigger = menuTrigger(page, id);
        const content = await openMenu(trigger);
        expectPlacement(await placement(trigger, content), { dessous: 4, droite: 0 }, 'avant');
        const main = page.locator('.visual-bench__main');
        const before = await box(trigger);
        await main.evaluate((el) => el.scrollBy({ top: 120 }));
        expect((await box(trigger)).top).toBe(before.top - 120);
        await expect.poll(async () => Math.round((await placement(trigger, content)).dessous)).toBe(4);
        expectPlacement(await placement(trigger, content), { dessous: 4, droite: 0 }, 'après');

        await main.evaluate((el) => el.scrollBy({ top: 2000 }));
        await expect.poll(async () => (await box(trigger)).bottom).toBeLessThan(0);
        await settle(page);
        await expect(content).toBeVisible();
        expect(await output(page, id)).toEqual({ ouvert: true, evenements: ['update:modelValue:true'] });
    });

    test('molette sur la page avec un menu ouvert (sans voile) : la page défile, le menu reste ouvert et suit', async ({ page }) => {
        await scrollLikeApp(page, { space: 'before' });
        await showCase(page, 'menu--actions-ligne', 'center');
        const trigger = menuTrigger(page, 'menu--actions-ligne');
        const content = await openMenu(trigger);
        const main = page.locator('.visual-bench__main');
        const top = await main.evaluate((el) => el.scrollTop);
        await page.mouse.move(640, 300);
        await page.mouse.wheel(0, 100);
        await expect.poll(() => main.evaluate((el) => el.scrollTop)).toBeGreaterThan(top);
        await expect(content).toBeVisible();
        await expect.poll(async () => Math.round((await placement(trigger, content)).dessous)).toBe(4);
    });
});

test.describe('AppTooltip', () => {
    test('survol : rôle tooltip, aria-describedby de l’activateur ; la souris partie, l’infobulle disparaît', async ({ page }) => {
        const stage = benchStage(page, 'infobulle--bouton-inactif');
        const archive = stage.getByRole('button', { name: 'Archiver' });
        const described = await archive.getAttribute('aria-describedby');
        expect(described).toMatch(/^app-tooltip-/);
        // Infobulle « eager » : présente dès le départ, inactive.
        const root = page.locator(`[id="${described}"]`);
        await expect(root).toHaveCount(1);
        await expect(root).not.toHaveAttribute('role');
        await expect(root).not.toHaveClass(/app-overlay--active/);
        await expect(archive).toHaveAttribute('aria-disabled', 'true');
        // Infobulle cachée : la description est vide tant qu'elle n'est pas affichée.
        await expect(archive).toHaveAccessibleDescription('');

        await archive.hover();
        await expect(activeTooltip(page)).toHaveText('Le compte principal ne peut pas être archivé.');
        await expect(root).toHaveClass(/app-overlay--active/);
        await expect(root).toHaveAttribute('role', 'tooltip');
        await expect(archive).toHaveAccessibleDescription('Le compte principal ne peut pas être archivé.');
        await page.mouse.move(0, 0);
        await expect(activeTooltip(page)).toHaveCount(0);
    });

    test('bouton aria-disabled : le focus clavier ouvre l’infobulle, Tab la ferme', async ({ page }) => {
        const remove = benchStage(page, 'infobulle--bouton-inactif').getByRole('button', { name: 'Supprimer' });
        await remove.focus();
        await expect(activeTooltip(page)).toHaveText('Le compte principal ne peut pas être supprimé.');
        await page.keyboard.press('Tab');
        await expect(activeTooltip(page)).toHaveCount(0);
    });

    test('aide d’une case : focus clavier ouvre ; Échap ferme, le focus reste sur le bouton', async ({ page }) => {
        const help = benchStage(page, 'infobulle--aide').getByRole('button');
        await expect(help).toHaveAccessibleName(/Montant net du certificat de salaire/);
        await help.focus();
        await expect(activeTooltip(page)).toHaveText(/Montant net du certificat de salaire/);
        await page.keyboard.press('Escape');
        await expect(activeTooltip(page)).toHaveCount(0);
        await expect(help).toBeFocused();
    });

    test('interactive : la souris passe de l’activateur à l’infobulle sans la fermer', async ({ page }) => {
        const help = benchStage(page, 'infobulle--aide').getByRole('button');
        await help.hover();
        const tip = activeTooltip(page);
        await expect(tip).toBeVisible();
        await tip.hover();
        await expect(tip).toBeVisible();
        await page.mouse.move(0, 0);
        await expect(tip).toHaveCount(0);
    });
});

test.describe('modales (AppModalBase)', () => {
    test('ouverture : rôle dialog modal, nommé par le titre, décrit par le sous-titre ; focus dans la boîte ; after-enter', async ({
        page
    }) => {
        const id = 'modale--formulaire';
        await openDialog(page, id);
        const dialog = page.getByRole('dialog', { name: 'Nouveau budget' });
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveAttribute('aria-modal', 'true');
        await expect(dialog).toHaveAccessibleDescription('Une enveloppe récurrente. Le consommé est calculé à chaque lecture.');
        await expect.poll(() => output(page, id)).toEqual({ ouvert: true, evenements: ['declencheur', 'after-enter'] });
        // Le focus est posé sur le contenu de la boîte (tabindex -1), pas sur un bouton.
        await expect(topDialog(page)).toBeFocused();
        await expect(topDialog(page)).toHaveAttribute('tabindex', '-1');
    });

    test('piège du focus : Tab et Maj+Tab bouclent dans la modale', async ({ page }) => {
        const dialog = await openDialog(page, 'modale--statique');
        const close = dialog.getByRole('button', { name: 'Fermer' });
        const cancel = dialog.getByRole('button', { name: 'Annuler' });
        const confirm = dialog.getByRole('button', { name: 'Supprimer définitivement' });
        await page.keyboard.press('Tab');
        await expect(close).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(cancel).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(confirm).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(close).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(confirm).toBeFocused();
    });

    test('persistante : Échap et clic à côté ne la ferment pas (rebond), rien n’est émis', async ({ page }) => {
        const id = 'modale--statique';
        const dialog = await openDialog(page, id);
        await page.keyboard.press('Escape');
        await settle(page);
        await expect(dialog).toBeVisible();
        await page.mouse.click(5, 5);
        await settle(page);
        await expect(dialog).toBeVisible();
        expect(await output(page, id)).toEqual({ ouvert: true, evenements: ['declencheur', 'after-enter'] });
    });

    test('fermeture par ✕ ou Annuler : update:modelValue false puis after-leave ; le focus revient au bouton d’origine', async ({
        page
    }) => {
        const id = 'modale--statique';
        let dialog = await openDialog(page, id);
        await dialog.getByRole('button', { name: 'Fermer' }).click();
        await expect(dialog).toBeHidden();
        await expect
            .poll(() => output(page, id))
            .toEqual({ ouvert: false, evenements: ['declencheur', 'after-enter', 'update:modelValue:false', 'after-leave'] });
        await expect(benchStage(page, id).getByRole('button')).toBeFocused();

        dialog = await openDialog(page, id);
        await dialog.getByRole('button', { name: 'Annuler' }).click();
        await expect(dialog).toBeHidden();
        await expect(benchStage(page, id).getByRole('button')).toBeFocused();
        await expect.poll(async () => (await output(page, id)).evenements.length).toBe(8);
        expect((await output(page, id)).evenements.slice(4)).toEqual([
            'declencheur',
            'after-enter',
            'update:modelValue:false',
            'after-leave'
        ]);
    });

    test('non persistante : Échap ferme ; clic à côté ferme', async ({ page }) => {
        const id = 'modale--non-persistante';
        let dialog = await openDialog(page, id);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect
            .poll(() => output(page, id))
            .toEqual({ ouvert: false, evenements: ['declencheur', 'after-enter', 'update:modelValue:false', 'after-leave'] });

        dialog = await openDialog(page, id);
        await page.mouse.click(5, 5);
        await expect(dialog).toBeHidden();
        await expect
            .poll(async () => (await output(page, id)).evenements.slice(4))
            .toEqual(['declencheur', 'after-enter', 'update:modelValue:false', 'after-leave']);
    });

    test('défilement sous la modale : aucun verrou posé, mais ni la molette ni le clavier ne font défiler la page', async ({ page }) => {
        const main = page.locator('.visual-bench__main');
        const stage = await showCase(page, 'modale--statique', 'center');
        const top = await main.evaluate((el) => el.scrollTop);
        expect(top).toBeGreaterThan(0);
        await stage.getByRole('button').click();
        const dialog = topDialog(page);
        await expect(dialog).toBeVisible();
        await settle(page);
        // La stratégie « block » de AppDialog verrouille les parents défilants de l'activateur et du contenu : sans
        // activateur (v-model) et avec un contenu téléporté dans body, il n'y en a aucun. <main> n'est pas verrouillé.
        expect(await page.evaluate(() => document.querySelectorAll('.app-overlay-scroll-blocked').length)).toBe(0);
        await expect(main).not.toHaveClass(/app-overlay-scroll-blocked/);
        // La molette sur le voile et Page suivante dans la modale ne touchent pas <main> (hors de leur chaîne de défilement).
        await page.mouse.move(5, 400);
        await page.mouse.wheel(0, 300);
        await page.keyboard.press('PageDown');
        await settle(page);
        expect(await main.evaluate((el) => el.scrollTop)).toBe(top);
        await dialog.getByRole('button', { name: 'Fermer' }).click();
        await expect(dialog).toBeHidden();
        await settle(page);
        expect(await main.evaluate((el) => el.scrollTop)).toBe(top);
    });

    test('modale à onglets : rôles tab et tabpanel, clic émet update:tab, flèches sautent l’onglet désactivé', async ({ page }) => {
        const id = 'modale--onglets';
        const dialog = await openDialog(page, id);
        const tabs = dialog.getByRole('tablist', { name: 'Actif' }).getByRole('tab');
        await expect(tabs).toHaveText(['Détails', 'Valorisations', 'Relevés', 'Entretiens']);
        await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
        await expect(tabs.nth(3)).toBeDisabled();
        await tabs.nth(1).click();
        await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
        await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'false');
        await expect(dialog.getByText('24 500.00 CHF')).toBeVisible();
        const panel = dialog.getByRole('tabpanel', { name: 'Valorisations' });
        await expect(tabs.nth(1)).toHaveAttribute('aria-controls', (await panel.getAttribute('id'))!);
        await page.keyboard.press('End');
        await expect(tabs.nth(2)).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(tabs.nth(0)).toBeFocused();
        const state = await output(page, id);
        expect(state.onglet).toBe('valuations');
        expect(state.evenements).toEqual(['declencheur', 'update:tab:valuations']);
    });

    test('modale à onglets : l’onglet défile jusqu’à sa dernière ligne @mobile', async ({ page }) => {
        const dialog = await openDialog(page, 'modale--onglets');
        const last = dialog.getByText('BUD-2027-001');
        await expect(last).not.toBeInViewport();
        await dialog.getByText('Catégorie').hover();
        await page.mouse.wheel(0, 2000);
        await expect(last).toBeInViewport();
    });

    test('téléphone : plein écran, panneau du bas, dialogue compact ; Échap rebondit @mobile', async ({ page }) => {
        const viewport = page.viewportSize() ?? { width: 1280, height: 800 };
        for (const [id, layout] of [
            ['modale--formulaire', 'plein-ecran'],
            ['modale--panneau-bas', 'panneau'],
            ['modale--statique', 'dialogue']
        ] as const) {
            const dialog = await openDialog(page, id);
            const rect = await box(dialog);
            if (!isPhone(page)) {
                expect(rect.width, id).toBeLessThan(viewport.width);
            } else if (layout === 'plein-ecran') {
                expect([rect.left, rect.top, rect.width, rect.height], id).toEqual([0, 0, viewport.width, viewport.height]);
            } else if (layout === 'panneau') {
                expect([Math.round(rect.left), Math.round(rect.width), Math.round(rect.bottom)], id).toEqual([
                    0,
                    viewport.width,
                    viewport.height
                ]);
            } else {
                expect(rect.width, id).toBeLessThan(viewport.width);
            }
            await page.keyboard.press('Escape');
            await settle(page);
            await expect(dialog).toBeVisible();
            await dialog.getByRole('button', { name: 'Fermer' }).first().click();
            await expect(dialog).toBeHidden();
        }
    });
});

test.describe('surcouches empilées', () => {
    test('menu dans une modale : Échap ferme seulement le menu, la modale (persistante) reste', async ({ page }) => {
        const id = 'modale--empilees';
        const dialog = await openDialog(page, id);
        const trigger = dialog.locator('[aria-controls^="app-menu-"]');
        const menu = await openMenu(trigger);
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await expect(dialog).toBeVisible();
        await expect(trigger).toBeFocused();
        await settle(page);
        await page.keyboard.press('Escape');
        await settle(page);
        await expect(dialog).toBeVisible();
        expect(await output(page, id)).toEqual({
            modale: true,
            menu: false,
            confirmation: false,
            evenements: ['modale:declencheur', 'menu:update:modelValue:true', 'menu:update:modelValue:false']
        });
    });

    test('clic dans la modale hors du menu : ferme le menu seulement', async ({ page }) => {
        const dialog = await openDialog(page, 'modale--empilees');
        const menu = await openMenu(dialog.locator('[aria-controls^="app-menu-"]'));
        await dialog.locator('.app-modal-base__header h2').click();
        await expect(menu).toBeHidden();
        await expect(dialog).toBeVisible();
    });

    test('confirmation persistante sur modale persistante : Échap et clic à côté ne ferment rien ; Annuler ferme la confirmation seule', async ({
        page
    }) => {
        const id = 'modale--empilees';
        const dialog = await openDialog(page, id);
        const menu = await openMenu(dialog.locator('[aria-controls^="app-menu-"]'));
        await menu.getByRole('button', { name: 'Supprimer' }).click();
        await expect(menu).toBeHidden();
        const confirmation = page.getByRole('dialog', { name: 'Supprimer la valorisation ?' });
        await expect(confirmation).toBeVisible();
        await expect(activeDialogs(page)).toHaveCount(2);
        await settle(page);
        await page.keyboard.press('Escape');
        await page.mouse.click(5, 5);
        await settle(page);
        await expect(activeDialogs(page)).toHaveCount(2);
        await confirmation.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirmation).toBeHidden();
        await expect(activeDialogs(page)).toHaveCount(1);
        expect(await output(page, id)).toEqual({
            modale: true,
            menu: false,
            confirmation: false,
            evenements: [
                'modale:declencheur',
                'menu:update:modelValue:true',
                'confirmation:declencheur',
                'menu:update:modelValue:false',
                'confirmation:update:modelValue:false'
            ]
        });
        // L'entrée « Supprimer » n'existe plus : le focus va au bouton du menu, dans la modale restée ouverte.
        await expect(dialog.locator('[aria-controls^="app-menu-"]')).toBeFocused();
    });

    test('piège du focus avec deux modales : Tab reste dans la confirmation', async ({ page }) => {
        const dialog = await openDialog(page, 'modale--empilees-non-persistantes');
        await dialog.getByRole('button', { name: 'Supprimer' }).click();
        const confirmation = page.getByRole('dialog', { name: 'Supprimer l’actif ?' });
        await expect(confirmation).toBeVisible();
        await settle(page);
        await expect(topDialog(page)).toBeFocused();
        const buttons = ['Fermer', 'Annuler', 'Supprimer'].map((name) => confirmation.getByRole('button', { name, exact: true }));
        for (const button of [...buttons, buttons[0]]) {
            await page.keyboard.press('Tab');
            await expect(button).toBeFocused();
        }
    });

    test('confirmation non persistante sur modale non persistante : Échap ferme celle du dessus, puis la modale', async ({ page }) => {
        const id = 'modale--empilees-non-persistantes';
        const dialog = await openDialog(page, id);
        await dialog.getByRole('button', { name: 'Supprimer' }).click();
        const confirmation = page.getByRole('dialog', { name: 'Supprimer l’actif ?' });
        await expect(confirmation).toBeVisible();
        await settle(page);
        await page.keyboard.press('Escape');
        await expect(confirmation).toBeHidden();
        await expect(dialog).toBeVisible();
        await settle(page);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        expect(await output(page, id)).toEqual({
            modale: false,
            menu: false,
            confirmation: false,
            evenements: [
                'modale:declencheur',
                'confirmation:declencheur',
                'confirmation:update:modelValue:false',
                'modale:update:modelValue:false'
            ]
        });
    });

    test('clic à côté avec deux modales non persistantes : seule celle du dessus se ferme', async ({ page }) => {
        const id = 'modale--empilees-non-persistantes';
        const dialog = await openDialog(page, id);
        await dialog.getByRole('button', { name: 'Supprimer' }).click();
        const confirmation = page.getByRole('dialog', { name: 'Supprimer l’actif ?' });
        await expect(confirmation).toBeVisible();
        await settle(page);
        await page.mouse.click(5, 5);
        await expect(confirmation).toBeHidden();
        await expect(dialog).toBeVisible();
        expect((await output(page, id)).evenements).toEqual([
            'modale:declencheur',
            'confirmation:declencheur',
            'confirmation:update:modelValue:false'
        ]);
    });

    test('infobulle ouverte dans une modale non persistante : Échap ferme l’infobulle, un second la modale', async ({ page }) => {
        const id = 'modale--empilees-non-persistantes';
        const dialog = await openDialog(page, id);
        // Au clavier (focus visible) : ✕ puis l'aide ; l'infobulle s'ouvre après 100 ms.
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(dialog.locator('.tax-help__btn')).toBeFocused();
        await expect(activeTooltip(page)).toBeVisible();
        await settle(page);
        await page.keyboard.press('Escape');
        await expect(activeTooltip(page)).toHaveCount(0);
        await settle(page);
        await expect(dialog).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        expect((await output(page, id)).evenements).toEqual(['modale:declencheur', 'modale:update:modelValue:false']);
    });
});

test.describe('AppConfirmationModal', () => {
    test('rôle dialog nommé et décrit ; Confirmer émet confirm sans fermer ; Annuler ferme', async ({ page }) => {
        const id = 'confirmation--danger';
        const dialog = await openDialog(page, id);
        const named = page.getByRole('dialog', { name: 'Supprimer l’actif ?' });
        await expect(named).toHaveAttribute('aria-modal', 'true');
        await expect(named).toHaveAccessibleDescription(/Volkswagen Golf/);
        await expect(dialog).toBeFocused();
        await dialog.getByRole('button', { name: 'Supprimer', exact: true }).click();
        await expect(dialog).toBeVisible();
        expect(await output(page, id)).toEqual({ ouvert: true, evenements: ['declencheur', 'confirm'] });
        await dialog.getByRole('button', { name: 'Annuler' }).click();
        await expect(dialog).toBeHidden();
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: ['declencheur', 'confirm', 'update:modelValue:false'] });
    });

    test('libellé par défaut « Oui » absent quand confirm-label est donné ; sans message : pas de description', async ({ page }) => {
        await openDialog(page, 'confirmation--sans-message');
        const named = page.getByRole('dialog', { name: 'Supprimer un événement récurrent' });
        await expect(named).toBeVisible();
        await expect(named).not.toHaveAttribute('aria-describedby', /.*/);
    });

    test('chargement : boutons et ✕ désactivés, aria-busy ; Échap et clic à côté rebondissent', async ({ page }) => {
        const id = 'confirmation--chargement';
        const dialog = await openDialog(page, id);
        await expect(dialog.getByRole('button', { name: 'Fermer' })).toBeDisabled();
        await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeDisabled();
        const confirm = dialog.getByRole('button', { name: 'Supprimer', exact: true });
        await expect(confirm).toBeDisabled();
        await expect(confirm).toHaveAttribute('aria-busy', 'true');
        await page.keyboard.press('Escape');
        await page.mouse.click(5, 5);
        await settle(page);
        await expect(dialog).toBeVisible();
        expect(await output(page, id)).toEqual({ ouvert: true, evenements: ['declencheur'] });
    });

    test('pied personnalisé : les boutons du slot reçoivent close ou émettent', async ({ page }) => {
        const id = 'confirmation--pied-personnalise';
        const dialog = await openDialog(page, id);
        await dialog.getByRole('button', { name: 'De cet ordinateur' }).click();
        await dialog.getByRole('button', { name: 'Partout' }).click();
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: 'Annuler' }).click();
        await expect(dialog).toBeHidden();
        expect(await output(page, id)).toEqual({
            ouvert: false,
            evenements: ['declencheur', 'clic:cet-ordinateur', 'clic:partout', 'update:modelValue:false']
        });
    });

    test('libellés remplacés : Retour ferme', async ({ page }) => {
        const id = 'confirmation--libelles';
        const dialog = await openDialog(page, id);
        await dialog.getByRole('button', { name: 'Retour' }).click();
        await expect(dialog).toBeHidden();
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: ['declencheur', 'update:modelValue:false'] });
    });
});

test.describe('AppBottomSheet', () => {
    test('panneau du bas : rôle dialog nommé ; Échap ferme ; clic sur le voile ferme ; Terminé ferme @mobile', async ({ page }) => {
        const id = 'panneau-bas--filtres';
        let sheet = await openDialog(page, id);
        const named = page.getByRole('dialog', { name: 'Filtres' });
        await expect(named).toBeVisible();
        await expect(named).toHaveAttribute('aria-modal', 'true');
        await expect(benchStage(page, id).getByRole('button')).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await expect(benchStage(page, id).getByRole('button')).toHaveAttribute('aria-expanded', 'false');

        sheet = await openDialog(page, id);
        await page.mouse.click(5, 5);
        await expect(sheet).toBeHidden();

        sheet = await openDialog(page, id);
        await sheet.getByRole('button', { name: 'Type' }).click();
        await expect(sheet).toBeVisible();
        await sheet.getByRole('button', { name: 'Terminé' }).click();
        await expect(sheet).toBeHidden();
        expect(await output(page, id)).toEqual({
            ouvert: false,
            evenements: [
                'declencheur',
                'update:modelValue:false',
                'declencheur',
                'update:modelValue:false',
                'declencheur',
                'clic:Type',
                'update:modelValue:false'
            ]
        });
    });

    test('panneau du bas : collé en bas de l’écran, pleine largeur sur téléphone @mobile', async ({ page }) => {
        const sheet = await openDialog(page, 'panneau-bas--liste-longue');
        const viewport = page.viewportSize() ?? { width: 1280, height: 800 };
        const rect = await box(sheet);
        expect(Math.round(rect.bottom)).toBe(viewport.height);
        if (isPhone(page)) expect([Math.round(rect.left), Math.round(rect.width)]).toEqual([0, viewport.width]);
        const list = sheet.locator('.app-board-sheet');
        expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    });

    test('panneau du bas : focus sur le contenu à l’ouverture (clic ou Entrée), Tab et Maj+Tab bouclent ; Échap, voile ou Terminé : le focus revient au bouton @mobile', async ({
        page
    }) => {
        const id = 'panneau-bas--filtres';
        const trigger = benchStage(page, id).getByRole('button');
        let sheet = await openDialog(page, id);
        // Comme les modales : le contenu (tabindex -1) reçoit le focus, pas le premier bouton.
        await expect(sheet).toBeFocused();
        await expect(sheet).toHaveAttribute('tabindex', '-1');
        const done = sheet.getByRole('button', { name: 'Terminé' });
        const order = [done, ...['Type', 'État', 'Compte', 'Période'].map((name) => sheet.getByRole('button', { name, exact: true }))];
        for (const button of [...order, done]) {
            await page.keyboard.press('Tab');
            await expect(button).toBeFocused();
        }
        await page.keyboard.press('Shift+Tab');
        await expect(order.at(-1) as Locator).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(order.at(-2) as Locator).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await settle(page);
        await expect(trigger).toBeFocused();

        sheet = await openDialog(page, id);
        await page.mouse.click(5, 5);
        await expect(sheet).toBeHidden();
        await settle(page);
        await expect(trigger).toBeFocused();

        sheet = await openDialog(page, id);
        await sheet.getByRole('button', { name: 'Terminé' }).click();
        await expect(sheet).toBeHidden();
        await settle(page);
        await expect(trigger).toBeFocused();

        // Ouvert au clavier (Entrée sur le bouton) : même retour.
        await page.keyboard.press('Enter');
        sheet = topDialog(page);
        await expect(sheet).toBeVisible();
        await settle(page);
        await expect(sheet).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await settle(page);
        await expect(trigger).toBeFocused();
        expect((await output(page, id)).evenements.filter((event) => event === 'update:modelValue:false')).toHaveLength(4);
    });
});

test.describe('AppOverlay contenu (connexion en cours)', () => {
    test('couvre son panneau seulement, bloque ses clics, ne se ferme ni par Échap ni par clic ; statut annoncé', async ({ page }) => {
        const id = 'surcouche--connexion';
        const stage = await showCase(page, id);
        const toggle = stage.getByRole('button', { name: 'Simuler la connexion' });
        await toggle.click();
        const overlay = stage.locator('.app-overlay--active');
        await expect(overlay).toBeVisible();
        await expect(stage.getByRole('status')).toHaveText(/Connexion en cours…/);
        const [panel, cover] = await Promise.all([box(stage.locator('.bench-auth')), box(overlay)]);
        expect([cover.left, cover.top, cover.width, cover.height]).toEqual([
            panel.left + 1,
            panel.top + 1,
            panel.width - 2,
            panel.height - 2
        ]);

        const proceed = await box(stage.getByRole('button', { name: 'Continuer' }));
        await page.mouse.click(proceed.left + proceed.width / 2, proceed.top + proceed.height / 2);
        await page.keyboard.press('Escape');
        await settle(page);
        await expect(overlay).toBeVisible();
        expect(await output(page, id)).toEqual({ actif: true, evenements: ['actif:true'] });

        // Hors du panneau, la page reste utilisable.
        await toggle.click();
        await expect(overlay).toBeHidden();
        expect(await output(page, id)).toEqual({ actif: false, evenements: ['actif:true', 'actif:false'] });
    });
});

test.describe('retour arrière (téléphone)', () => {
    test('menu ouvert : le retour arrière ferme le menu, la page reste @mobile', async ({ page }) => {
        await pushBackEntry(page);
        const id = 'menu--actions-ligne';
        const content = await openMenu(menuTrigger(page, id));
        await page.goBack();
        await expect(content).toBeHidden();
        await expect(page).toHaveURL(BENCH_URL);
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: ['update:modelValue:true', 'update:modelValue:false'] });
    });

    test('menu à voile ouvert : fermé, la page reste @mobile', async ({ page }) => {
        await pushBackEntry(page);
        const trigger = benchStage(page, 'menu--creation-voile').getByRole('button', { name: 'Ajouter' });
        const content = await openMenu(trigger);
        await page.goBack();
        await expect(content).toBeHidden();
        await expect(page).toHaveURL(BENCH_URL);
    });

    test('modale non persistante : fermée, la page reste @mobile', async ({ page }) => {
        await pushBackEntry(page);
        const id = 'modale--non-persistante';
        const dialog = await openDialog(page, id);
        await page.goBack();
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(BENCH_URL);
        await expect
            .poll(() => output(page, id))
            .toEqual({
                ouvert: false,
                evenements: ['declencheur', 'after-enter', 'update:modelValue:false', 'after-leave']
            });
    });

    test('modale persistante : reste ouverte (rebond), la page reste @mobile', async ({ page }) => {
        await pushBackEntry(page);
        const id = 'modale--formulaire';
        const dialog = await openDialog(page, id);
        await page.goBack();
        await settle(page);
        await expect(dialog).toBeVisible();
        await expect(page).toHaveURL(BENCH_URL);
        expect(await output(page, id)).toEqual({ ouvert: true, evenements: ['declencheur', 'after-enter'] });
    });

    test('confirmation par-dessus une modale : le retour arrière ferme seulement celle du dessus @mobile', async ({ page }) => {
        await pushBackEntry(page);
        const id = 'modale--empilees-non-persistantes';
        const dialog = await openDialog(page, id);
        await dialog.getByRole('button', { name: 'Supprimer' }).click();
        const confirmation = page.getByRole('dialog', { name: 'Supprimer l’actif ?' });
        await expect(confirmation).toBeVisible();
        await settle(page);
        await page.goBack();
        await expect(confirmation).toBeHidden();
        await expect(dialog).toBeVisible();
        await expect(page).toHaveURL(BENCH_URL);
    });

    test('panneau du bas : fermé, la page reste @mobile', async ({ page }) => {
        await pushBackEntry(page);
        const sheet = await openDialog(page, 'panneau-bas--filtres');
        await page.goBack();
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(BENCH_URL);
    });

    test('surcouche de connexion (close-on-back false) : reste active, la navigation a lieu @mobile', async ({ page }) => {
        await pushBackEntry(page);
        const stage = await showCase(page, 'surcouche--connexion');
        await stage.getByRole('button', { name: 'Simuler la connexion' }).click();
        const overlay = stage.locator('.app-overlay--active');
        await expect(overlay).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL(/\/banc-visuel\/SuperpositionsBench\?theme=BLUE_THEME&lang=fr#etape$/);
        await expect(overlay).toBeVisible();
    });

    test('retour vers l’entrée initiale (posée par router.replace) : le menu se ferme, la page reste @mobile', async ({ page }) => {
        await routerPush(page, `${BENCH_PATH}#retour`);
        const id = 'menu--actions-ligne';
        const content = await openMenu(menuTrigger(page, id));
        await page.goBack();
        await expect(content).toBeHidden();
        await expect(page).toHaveURL(/\/banc-visuel\/SuperpositionsBench\?theme=BLUE_THEME&lang=fr#retour$/);
        expect(await output(page, id)).toEqual({ ouvert: false, evenements: ['update:modelValue:true', 'update:modelValue:false'] });
    });
});

/* ══ barre d'onglets mobile (MobileTabBar : deux AppBottomSheet, puis la modale QR) ══════════════════════════ */

const TAB_BAR = 'barre-onglets--mobile';
const TAB_BAR_ONLY_PHONE = 'barre d’onglets : affichée sous 768 px seulement (media query du composant)';

/** Ouvre un panneau de la barre (appui sur un bouton) et attend la fin de sa transition. */
async function openSheet(trigger: Locator): Promise<Locator> {
    await trigger.click();
    const sheet = topDialog(trigger.page());
    await expect(sheet).toBeVisible();
    await settle(trigger.page());
    return sheet;
}

/** Le focus revient au bouton qui a ouvert le panneau, une fois celui-ci fermé. */
async function expectFocusBack(trigger: Locator): Promise<void> {
    await settle(trigger.page());
    await expect(trigger).toBeFocused();
}

test.describe('barre d’onglets mobile (MobileTabBar, banc)', () => {
    test('rôles et noms ; hors page de section : aucun onglet courant, Menu surligné ; Menu pilote menu-open ; masquée sur grand écran @mobile', async ({
        page
    }) => {
        const stage = await showCase(page, TAB_BAR);
        const tabbar = stage.getByRole('navigation', { name: 'Navigation principale' });
        if (!isPhone(page)) {
            await expect(tabbar).toBeHidden();
            return;
        }
        await expect(tabbar.getByRole('button')).toHaveText(['Accueil', 'Finances', '', 'Planning', 'Menu']);
        const add = tabbar.getByRole('button', { name: 'Ajouter', exact: true });
        await expect(add).toHaveAttribute('aria-haspopup', 'dialog');
        await expect(add).toHaveAttribute('aria-expanded', 'false');
        await expect(tabbar.locator('[aria-current]')).toHaveCount(0);
        const menu = tabbar.getByRole('button', { name: 'Menu', exact: true });
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
        await expect(menu).toHaveClass(/is-active/);
        // L'onglet Menu annonce le volet du menu latéral, et le désigne.
        await expect(menu).toHaveAttribute('aria-haspopup', 'dialog');
        await expect(menu).toHaveAttribute('aria-controls', 'app-sidebar');
        await menu.click();
        await expect(menu).toHaveAttribute('aria-expanded', 'true');
        await menu.click();
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
        // « + » referme le volet avant d'ouvrir l'ajout rapide.
        await menu.click();
        const sheet = await openSheet(add);
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        expect(await output(page, TAB_BAR)).toEqual({
            menu: false,
            evenements: ['update:menuOpen:true', 'update:menuOpen:false', 'update:menuOpen:true', 'update:menuOpen:false']
        });
    });

    test('ajout rapide : dialog modal nommé, focus sur le contenu, Tab et Maj+Tab bouclent ; Échap, voile, ✕ : le focus revient à « + » @mobile', async ({
        page
    }) => {
        test.skip(!isPhone(page), TAB_BAR_ONLY_PHONE);
        const stage = await showCase(page, TAB_BAR);
        const add = stage.getByRole('button', { name: 'Ajouter', exact: true });
        let sheet = await openSheet(add);
        const named = page.getByRole('dialog', { name: 'Ajouter' });
        await expect(named).toBeVisible();
        await expect(named).toHaveAttribute('aria-modal', 'true');
        await expect(named).toHaveClass(/app-bottom-sheet/);
        await expect(add).toHaveAttribute('aria-expanded', 'true');
        await expect(sheet.getByRole('heading', { level: 2, name: 'Ajouter' })).toBeVisible();
        await expect(sheet).toBeFocused();

        const close = sheet.getByRole('button', { name: 'Fermer' });
        const tiles = ['Transaction', 'Récurrence', 'Budget', 'Objectif', 'Fichier', 'Ami'].map((name) =>
            sheet.getByRole('button', { name, exact: true })
        );
        for (const button of [close, ...tiles, close]) {
            await page.keyboard.press('Tab');
            await expect(button).toBeFocused();
        }
        await page.keyboard.press('Shift+Tab');
        await expect(tiles.at(-1) as Locator).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await expect(add).toHaveAttribute('aria-expanded', 'false');
        await expectFocusBack(add);

        sheet = await openSheet(add);
        await page.mouse.click(5, 5);
        await expect(sheet).toBeHidden();
        await expectFocusBack(add);

        sheet = await openSheet(add);
        await sheet.getByRole('button', { name: 'Fermer' }).click();
        await expect(sheet).toBeHidden();
        await expectFocusBack(add);

        // Ouvert au clavier : même retour.
        await page.keyboard.press('Enter');
        sheet = topDialog(page);
        await expect(sheet).toBeVisible();
        await settle(page);
        await expect(sheet).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await expectFocusBack(add);
    });

    test('ajout rapide puis « Ami » : le panneau se ferme, la modale QR s’ouvre (focus dedans) @mobile', async ({ page }) => {
        test.skip(!isPhone(page), TAB_BAR_ONLY_PHONE);
        const stage = await showCase(page, TAB_BAR);
        const add = stage.getByRole('button', { name: 'Ajouter', exact: true });
        const sheet = await openSheet(add);
        await sheet.getByRole('button', { name: 'Ami', exact: true }).click();
        const qr = page.getByRole('dialog', { name: 'Ajouter via QR' });
        await expect(qr).toBeVisible();
        await settle(page);
        await expect(page.getByRole('dialog', { name: 'Ajouter', exact: true })).toHaveCount(0);
        await expect(add).toHaveAttribute('aria-expanded', 'false');
        await expect(activeDialogs(page)).toHaveCount(1);
        await expect(topDialog(page)).toBeFocused();
    });

    test('retour arrière : ferme l’ajout rapide, la page reste @mobile', async ({ page }) => {
        test.skip(!isPhone(page), TAB_BAR_ONLY_PHONE);
        await pushBackEntry(page);
        const stage = await showCase(page, TAB_BAR);
        const sheet = await openSheet(stage.getByRole('button', { name: 'Ajouter', exact: true }));
        await page.goBack();
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(BENCH_URL);
    });
});

test.describe(`${IN_DEMO} barre d’onglets mobile (MobileTabBar dans la coquille)`, () => {
    const DEMO_PAGE = '/demo/finances/transactions';

    test.beforeEach(async ({ page }) => {
        test.skip(!isPhone(page), TAB_BAR_ONLY_PHONE);
    });

    function tabBar(page: Page): Locator {
        return page.getByRole('navigation', { name: 'Navigation principale' });
    }

    /** Page de section avec deux entrées poussées par le routeur : le retour arrière reste dans l'application. */
    async function openSectionPage(page: Page): Promise<void> {
        await openDemo(page, '/finances/transactions');
        await routerPush(page, `${DEMO_PAGE}#etape`);
        await routerPush(page, `${DEMO_PAGE}#retour`);
        await expect(page).toHaveURL(/\/demo\/finances\/transactions#retour$/);
    }

    test('onglet de la page courante : aria-current page, Accueil compris sur /demo ; l’onglet ajoute une entrée d’historique @mobile', async ({
        page
    }) => {
        await openDemo(page, '/', 'Tableau de bord');
        const tabbar = tabBar(page);
        await expect(tabbar.locator('[aria-current="page"]')).toHaveText('Accueil');
        await expect(tabbar.getByRole('button', { name: 'Accueil', exact: true })).toHaveClass(/is-active/);
        await expect(tabbar.getByRole('button', { name: 'Menu', exact: true })).not.toHaveClass(/is-active/);

        // Premier appui sur un onglet de section : navigation, avec sa propre entrée d'historique.
        await tabbar.getByRole('button', { name: 'Finances', exact: true }).click();
        await expect(page).toHaveURL(/\/demo\/finances\/transactions$/);
        await expect(tabbar.locator('[aria-current="page"]')).toHaveText('Finances');
        await expect(tabbar.getByRole('button', { name: 'Finances', exact: true })).toHaveClass(/has-pages/);
        await expect(tabbar.getByRole('button', { name: 'Menu', exact: true })).not.toHaveClass(/is-active/);
        expect(
            await page.evaluate(() => ({
                back: (history.state as { back: unknown }).back,
                replaced: (history.state as { replaced: unknown }).replaced
            }))
        ).toEqual({
            back: '/demo',
            replaced: false
        });
    });

    test('pages de la section : second appui sur l’onglet courant ; dialog nommé, page courante aria-current ; Échap, voile, ✕ : le focus revient à l’onglet @mobile', async ({
        page
    }) => {
        await openSectionPage(page);
        const finances = tabBar(page).getByRole('button', { name: 'Finances', exact: true });
        await expect(finances).toHaveAttribute('aria-current', 'page');
        // L'onglet courant annonce le panneau qu'il ouvre ; un autre onglet change de page et n'annonce rien.
        await expect(finances).toHaveAttribute('aria-haspopup', 'dialog');
        await expect(finances).toHaveAttribute('aria-expanded', 'false');
        await expect(tabBar(page).getByRole('button', { name: 'Planning', exact: true })).not.toHaveAttribute('aria-haspopup', /.*/);

        let sheet = await openSheet(finances);
        await expect(finances).toHaveAttribute('aria-expanded', 'true');
        const named = page.getByRole('dialog', { name: 'Pages de la section Finances' });
        await expect(named).toBeVisible();
        await expect(named).toHaveAttribute('aria-modal', 'true');
        await expect(sheet).toBeFocused();
        await expect(sheet.getByRole('heading', { level: 2 })).toHaveText('Finances');
        await expect(sheet.locator('[aria-current="page"]')).toHaveText('Transactions');
        await expect(sheet.getByRole('button')).toHaveText([
            '',
            'Mon mois',
            'Transactions',
            'Comptes',
            'Moyens de paiement',
            'Banques',
            'Import',
            'Vue d’ensemble',
            'Charges',
            'Revenus',
            'Échéances'
        ]);
        await page.keyboard.press('Tab');
        await expect(sheet.getByRole('button', { name: 'Fermer' })).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(sheet.getByRole('button', { name: 'Échéances' })).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await expectFocusBack(finances);

        sheet = await openSheet(finances);
        await page.mouse.click(5, 5);
        await expect(sheet).toBeHidden();
        await expectFocusBack(finances);

        sheet = await openSheet(finances);
        await sheet.getByRole('button', { name: 'Fermer' }).click();
        await expect(sheet).toBeHidden();
        await expectFocusBack(finances);

        // Ouvert au clavier : même retour.
        await page.keyboard.press('Enter');
        sheet = topDialog(page);
        await expect(sheet).toBeVisible();
        await settle(page);
        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await expectFocusBack(finances);
        await expect(page).toHaveURL(/\/demo\/finances\/transactions#retour$/);

        // Une page choisie : le panneau se ferme, la navigation a lieu.
        sheet = await openSheet(finances);
        await sheet.getByRole('button', { name: 'Comptes', exact: true }).click();
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(/\/demo\/finances\/comptes\?tab=Accounts$/);
    });

    test('ajout rapide dans la coquille : dialog nommé, aria-expanded, focus ; Échap, voile, ✕ : le focus revient à « + » ; une action ouvre le formulaire de création de sa page @mobile', async ({
        page
    }) => {
        await openSectionPage(page);
        const add = tabBar(page).getByRole('button', { name: 'Ajouter', exact: true });
        let sheet = await openSheet(add);
        await expect(page.getByRole('dialog', { name: 'Ajouter', exact: true })).toHaveAttribute('aria-modal', 'true');
        await expect(add).toHaveAttribute('aria-expanded', 'true');
        await expect(sheet).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(sheet.getByRole('button', { name: 'Fermer' })).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(sheet.getByRole('button', { name: 'Ami', exact: true })).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await expect(add).toHaveAttribute('aria-expanded', 'false');
        await expectFocusBack(add);

        sheet = await openSheet(add);
        await page.mouse.click(5, 5);
        await expect(sheet).toBeHidden();
        await expectFocusBack(add);

        sheet = await openSheet(add);
        await sheet.getByRole('button', { name: 'Fermer' }).click();
        await expect(sheet).toBeHidden();
        await expectFocusBack(add);

        sheet = await openSheet(add);
        await sheet.getByRole('button', { name: 'Budget', exact: true }).click();
        // La page d'arrivée consomme ?create=1 (useCreateFromQuery) : l'adresse le perd, le formulaire de création s'ouvre.
        await expect(page.getByRole('dialog', { name: 'Ajouter', exact: true })).toHaveCount(0);
        await expect(page).toHaveURL(/\/demo\/planning\/budgets$/);
        await expect(activeDialogs(page)).toHaveCount(1);
        await expect(page.getByRole('dialog', { name: 'Nouveau budget' })).toBeVisible();
    });

    test('retour arrière : ferme le panneau (ajout rapide, pages de la section), l’adresse reste @mobile', async ({ page }) => {
        await openSectionPage(page);
        const tabbar = tabBar(page);
        let sheet = await openSheet(tabbar.getByRole('button', { name: 'Ajouter', exact: true }));
        await page.goBack();
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(/\/demo\/finances\/transactions#retour$/);

        sheet = await openSheet(tabbar.getByRole('button', { name: 'Finances', exact: true }));
        await page.goBack();
        await expect(sheet).toBeHidden();
        await expect(page).toHaveURL(/\/demo\/finances\/transactions#retour$/);
    });

    test('ajout rapide puis « Ami » : panneau fermé, modale QR ouverte (focus dedans) ; Échap rebondit, Fermer la ferme @mobile', async ({
        page
    }) => {
        await openSectionPage(page);
        const add = tabBar(page).getByRole('button', { name: 'Ajouter', exact: true });
        const sheet = await openSheet(add);
        await sheet.getByRole('button', { name: 'Ami', exact: true }).click();
        const qr = page.getByRole('dialog', { name: 'Ajouter via QR' });
        await expect(qr).toBeVisible();
        await expect(qr.getByRole('img', { name: 'Ajouter via QR' })).toBeVisible();
        await settle(page);
        await expect(page.getByRole('dialog', { name: 'Ajouter', exact: true })).toHaveCount(0);
        await expect(add).toHaveAttribute('aria-expanded', 'false');
        await expect(topDialog(page)).toBeFocused();

        await page.keyboard.press('Escape');
        await settle(page);
        await expect(qr).toBeVisible();
        await qr.getByRole('button', { name: 'Fermer' }).first().click();
        await expect(qr).toBeHidden();
        await expectFocusBack(add);
        await expect(page).toHaveURL(/\/demo\/finances\/transactions#retour$/);
    });
});
