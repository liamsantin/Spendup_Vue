import type { Locator, Page } from '@playwright/test';
import { benchStage, expect, forceState, openBench, snapElement, sweepSection, test, type ForcedState } from '../support/bench';

const SECTION = 'BoutonsBench';

/** Survol, focus clavier (focus + focus-visible), appui : nom de capture `<cas>[--<cible>]--hover|focus-visible|active`. */
const FORCED: ForcedState[][] = [['hover'], ['focus', 'focus-visible'], ['active']];

interface Cible {
    id: string;
    /** Partie du nom de capture quand la scène porte plusieurs éléments interactifs. */
    nom?: string;
    cible: (stage: Locator) => Locator;
}

const bouton = (name?: string | RegExp) => (stage: Locator) => stage.getByRole('button', name ? { name } : undefined);
const lien = (name?: string | RegExp) => (stage: Locator) => stage.getByRole('link', name ? { name } : undefined);
const fermer = (stage: Locator) => stage.locator('.kit-chip__close, .kit-alert__close .app-button');

/** Éléments interactifs de la section (boutons, liens-boutons, puces cliquables, croix de fermeture). */
const CIBLES: Cible[] = [
    { id: 'btn--primaire', cible: bouton() },
    { id: 'btn--plat', cible: bouton() },
    { id: 'btn--plat-primaire-to', cible: lien() },
    { id: 'btn--maintenance-paire', nom: 'reessayer', cible: lien(/Réessayer/) },
    { id: 'btn--maintenance-paire', nom: 'accueil', cible: lien(/accueil/) },
    { id: 'btn--texte-petit', cible: bouton() },
    { id: 'btn--contour-grand', cible: bouton() },
    { id: 'btn--envoi-xl', cible: bouton() },
    { id: 'btn--plat-xl-href', cible: lien() },
    { id: 'btn--contour-xl-to', cible: lien() },
    { id: 'btn--contour-plat-xl-href', cible: lien() },
    { id: 'btn--blanc-xl-href', cible: lien() },
    { id: 'btn--blanc-grand-href', cible: lien() },
    { id: 'btn--plat-arrondi-to', cible: lien() },
    { id: 'btn--telechargement', cible: lien() },
    { id: 'btn--annonce-petit', cible: lien() },
    { id: 'btn--entete-inscription', cible: lien() },
    { id: 'btn--burger', cible: bouton() },
    { id: 'btn--bloc-menu', nom: 'demo', cible: lien('Démo') },
    { id: 'btn--bloc-menu', nom: 'inscription', cible: lien('Créer un compte') },
    { id: 'btn--bloc-primaire-ligne', cible: lien() },
    { id: 'btn--bloc-tarifs', nom: 'populaire', cible: (stage) => lien()(stage).first() },
    { id: 'btn--bloc-tarifs', nom: 'contour', cible: (stage) => lien()(stage).last() },
    { id: 'btn--bloc-forfaits', nom: 'contour', cible: lien(/contacter/) },
    { id: 'btn--bloc-forfaits', nom: 'plein', cible: lien(/Infomaniak/) },
    { id: 'btn--legal-paire', nom: 'plein', cible: lien(/Conditions/) },
    { id: 'btn--legal-paire', nom: 'contour', cible: lien(/Retour/) },
    { id: 'btn--date-controles', nom: 'icone', cible: (stage) => bouton()(stage).first() },
    { id: 'btn--date-controles', nom: 'mois', cible: (stage) => bouton()(stage).nth(1) },
    { id: 'btn--public-entete', nom: 'demo', cible: lien('Démo') },
    { id: 'btn--public-entete', nom: 'inscription', cible: lien(/Créer un compte/) },
    { id: 'btn--public-appel', nom: 'plein', cible: lien(/Créer/) },
    { id: 'btn--public-appel', nom: 'contour', cible: lien(/démo/) },
    { id: 'btn--public-contour-to', cible: lien() },
    { id: 'btn--public-blanc', cible: lien() },
    { id: 'btn--public-arrondi-to', cible: lien() },
    { id: 'btn--public-envoi', cible: bouton() },
    { id: 'btn--public-contour-grand', cible: bouton() },
    { id: 'btn--public-legal', nom: 'plein', cible: lien(/Conditions/) },
    { id: 'btn--public-legal', nom: 'contour', cible: lien(/Retour/) },
    { id: 'btn--public-bloc-menu', nom: 'demo', cible: lien('Démo') },
    { id: 'btn--auth-annuler', cible: bouton() },
    { id: 'app-chip--ami', nom: 'puce', cible: (stage) => stage.locator('.kit-chip') },
    { id: 'app-chip--ami', nom: 'fermer', cible: fermer },
    { id: 'app-chip--fermable', nom: 'fermer', cible: fermer },
    { id: 'badge--notifications', cible: bouton() },
    { id: 'app-alert--fermable', nom: 'fermer', cible: fermer },
    { id: 'app-alert--page-fermable', nom: 'fermer', cible: fermer },
    { id: 'app-alert--page-fermable', nom: 'reessayer', cible: bouton(/Réessayer/) }
];

/** Sous-ensemble repris en sombre : une cible par variante (élevé, plat, texte, contour, icône, puce, alerte). */
const CIBLES_SOMBRES = new Set([
    'btn--primaire',
    'btn--plat',
    'btn--texte-petit',
    'btn--contour-grand',
    'btn--burger',
    'btn--date-controles--mois',
    'app-chip--ami--puce',
    'app-chip--ami--fermer',
    'app-alert--fermable--fermer'
]);

/** Cas dont le rendu dépend de la largeur de la fenêtre (classes `d-md-*`, `d-lg-*`, `mt-sm-*`, media queries). */
const PHONE_CASES = ['btn--entete-inscription', 'btn--public-burger', 'chip--petit-forfait', 'base-breadcrumb--etroit'] as const;

/**
 * Scènes sans aucun nœud accessible (bouton masqué sous md, puce ou alerte retirée) : Playwright tient un instantané ARIA
 * vide pour absent et le réécrit à chaque passage. Capture seule ; le retrait est vérifié par visual/behavior/boutons.spec.ts.
 */
const ARIA_VIDE_TELEPHONE = new Set<string>(['btn--entete-inscription']);

function nomCible(cible: Cible): string {
    return cible.nom ? `${cible.id}--${cible.nom}` : cible.id;
}

async function snapForced(page: Page, cible: Cible, suffix = ''): Promise<void> {
    const stage = benchStage(page, cible.id);
    const target = cible.cible(stage);
    await expect(target, nomCible(cible)).toHaveCount(1);
    // Scène toujours au même endroit de la fenêtre (haut), quel que soit le défilement laissé par la capture précédente.
    await stage.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    for (const forced of FORCED) {
        const release = await forceState(target, forced);
        await transitionsDone(target);
        await snapElement(stage, `${nomCible(cible)}${suffix}--${forced.at(-1)}`, { aria: false });
        await release();
    }
}

/**
 * Transitions finies d'elles-mêmes (calque de survol `.app-button__overlay`, 0,2 s) : sans cette attente, la capture les
 * avance d'un coup à leur terme et le coin arrondi d'un bouton à contour variait d'un niveau d'un passage à l'autre.
 */
async function transitionsDone(target: Locator): Promise<void> {
    await expect
        .poll(() =>
            target.evaluate(
                (el) =>
                    el
                        .getAnimations({ subtree: true })
                        .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity).length
            )
        )
        .toBe(0);
}

function isPhone(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) < 768;
}

/** Souris hors de la scène : aucun survol réel ne s'ajoute à l'état capturé. */
async function mouseAway(page: Page): Promise<void> {
    await page.mouse.move(0, 0);
}

test.describe('Banc — boutons et petits éléments', () => {
    test('balayage : cas au repos, 12 thèmes, allemand', async ({ page }) => {
        test.setTimeout(30 * 60_000);
        await sweepSection(page, SECTION);
    });

    // Trois groupes (tests parallélisables) : environ 150 captures en tout.
    const GROUPES: Array<[string, (cible: Cible) => boolean]> = [
        ['boutons, rendu du composant seul', (c) => c.id.startsWith('btn--') && !/^btn--(public|auth)-/.test(c.id)],
        ['boutons du site public et de l’authentification', (c) => /^btn--(public|auth)-/.test(c.id)],
        ['puces, cloche, alertes', (c) => !c.id.startsWith('btn--')]
    ];
    for (const [groupe, retenue] of GROUPES) {
        test(`états forcés : survol, focus clavier, appui — ${groupe}`, async ({ page }) => {
            test.setTimeout(20 * 60_000);
            await openBench(page, SECTION);
            for (const cible of CIBLES.filter(retenue)) await snapForced(page, cible);
        });
    }

    test('états forcés en sombre', async ({ page }) => {
        test.setTimeout(10 * 60_000);
        await openBench(page, SECTION, { theme: 'DARK_BLUE_THEME' });
        for (const cible of CIBLES.filter((c) => CIBLES_SOMBRES.has(nomCible(c)))) await snapForced(page, cible, '--sombre');
    });

    test('focus clavier réel : Tab sur un bouton, une puce cliquable, un bouton du site public', async ({ page }) => {
        await openBench(page, SECTION);
        const cases: Array<[string, Locator]> = [
            ['btn--primaire', benchStage(page, 'btn--primaire').getByRole('button')],
            ['btn--texte-petit', benchStage(page, 'btn--texte-petit').getByRole('button')],
            ['app-chip--ami', benchStage(page, 'app-chip--ami').locator('.kit-chip')],
            ['btn--public-envoi', benchStage(page, 'btn--public-envoi').getByRole('button')],
            ['btn--public-contour-to', benchStage(page, 'btn--public-contour-to').getByRole('link')]
        ];
        for (const [id, target] of cases) {
            // Focus posé puis repris au clavier (Maj+Tab, Tab) : `:focus-visible` comme après une navigation au clavier.
            await target.focus();
            await page.keyboard.press('Shift+Tab');
            await page.keyboard.press('Tab');
            await expect(target).toBeFocused();
            await expect.poll(() => target.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
            await snapElement(benchStage(page, id), `${id}--focus-clavier`, { aria: false });
        }
    });

    test('après interaction : menu ouvert, puces et alerte fermées, puce réaffichée', async ({ page }) => {
        await openBench(page, SECTION);

        const burger = benchStage(page, 'btn--burger').getByRole('button');
        await burger.click();
        await expect(burger).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('.kit-ripple__animation')).toHaveCount(0);
        await mouseAway(page);
        await snapElement(benchStage(page, 'btn--burger'), 'btn--burger--ouvert');

        const chip = benchStage(page, 'app-chip--fermable');
        await chip.locator('.kit-chip__close').click();
        await expect(chip.locator('.kit-chip')).toHaveCount(0);
        await mouseAway(page);
        await snapElement(chip, 'app-chip--fermable--fermee', { aria: false });

        const controlled = benchStage(page, 'app-chip--fermable-controle');
        await controlled.locator('.kit-chip__close').click();
        await expect(controlled.locator('.kit-chip')).toHaveCount(0);
        await mouseAway(page);
        await snapElement(controlled, 'app-chip--fermable-controle--fermee');
        await controlled.getByRole('button', { name: 'Réafficher le filtre' }).click();
        await expect(controlled.locator('.kit-chip')).toHaveCount(1);
        await mouseAway(page);
        await snapElement(controlled, 'app-chip--fermable-controle--reaffichee');

        const alert = benchStage(page, 'app-alert--fermable');
        await alert.locator('.kit-alert__close .app-button').click();
        await expect(alert.getByRole('alert')).toHaveCount(0);
        await mouseAway(page);
        await snapElement(alert, 'app-alert--fermable--fermee', { aria: false });
    });

    test('téléphone : cas au repos dont le rendu dépend de la largeur @mobile', async ({ page }) => {
        test.skip(!isPhone(page), 'téléphone seulement (projet components-w320) : à 1280 px, le balayage couvre ces cas');
        await openBench(page, SECTION);
        for (const id of PHONE_CASES) {
            const stage = benchStage(page, id);
            await stage.scrollIntoViewIfNeeded();
            await snapElement(stage, `${id}--telephone`, { aria: !ARIA_VIDE_TELEPHONE.has(id) });
        }
        await openBench(page, SECTION, { theme: 'DARK_BLUE_THEME' });
        for (const id of PHONE_CASES) {
            const stage = benchStage(page, id);
            await stage.scrollIntoViewIfNeeded();
            await snapElement(stage, `${id}--telephone--sombre`, { aria: false });
        }
    });

    test('téléphone : bouton du menu du site public, ouvert au toucher @mobile', async ({ page }) => {
        test.skip(!isPhone(page), 'téléphone seulement (projet components-w320) : à 1280 px, le balayage couvre ces cas');
        await openBench(page, SECTION);
        const stage = benchStage(page, 'btn--public-burger');
        const burger = stage.getByRole('button');
        await burger.scrollIntoViewIfNeeded();
        await burger.tap();
        await expect(burger).toHaveAttribute('aria-expanded', 'true');
        await snapElement(stage, 'btn--public-burger--ouvert--telephone');
    });
});
