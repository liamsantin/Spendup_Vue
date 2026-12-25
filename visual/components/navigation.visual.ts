/**
 * Banc visuel — navigation : AppBaseTabs / KitTab (AppBaseTabs), AppWindow, AppTabsShell, AppPageBodyScroll, AppTopBar +
 * AppToolbar, AppNavigationDrawer. Section : src/views/dev/visual-bench/sections/NavigationBench.vue.
 * Comportement (clavier, ARIA, valeurs émises) : visual/behavior/navigation.spec.ts.
 */
import type { Locator, Page } from '@playwright/test';
import { benchStage, expect, forceState, openBench, snapElement, sweepSection, test, type ForcedState } from '../support/bench';

const SECTION = 'NavigationBench';

const FORCED: ForcedState[][] = [['hover'], ['focus', 'focus-visible'], ['active']];

interface Cible {
    id: string;
    nom: string;
    cible: (stage: Locator) => Locator;
}

const onglet = (name: string | RegExp) => (stage: Locator) => stage.getByRole('tab', { name });
const bouton = (name: string | RegExp) => (stage: Locator) => stage.getByRole('button', { name });

/** Onglet inactif (survol, focus, appui), onglet actif, onglet désactivé, flèches et onglets maison. */
const CIBLES: Cible[] = [
    { id: 'app-base-tabs--pilled', nom: 'inactif', cible: onglet(/Invitations/) },
    { id: 'app-base-tabs--pilled', nom: 'actif', cible: onglet(/Comptes/) },
    { id: 'app-base-tabs--pilled', nom: 'desactive', cible: onglet(/Archives/) },
    { id: 'app-base-tabs--pilled-debordement', nom: 'fleche-suivante', cible: bouton('Onglets suivants') },
    { id: 'app-base-tabs--basic', nom: 'inactif', cible: onglet(/Invitations/) },
    { id: 'app-base-tabs--basic', nom: 'actif', cible: onglet(/Comptes/) },
    { id: 'app-base-tabs--basic', nom: 'desactive', cible: onglet(/Archives/) },
    { id: 'app-base-tabs--align-center', nom: 'inactif', cible: onglet(/Comptes/) },
    { id: 'app-base-tabs--icon', nom: 'inactif', cible: (stage) => stage.getByRole('tab').first() },
    { id: 'app-base-tabs--colors', nom: 'inactif', cible: onglet('Revenus') },
    { id: 'app-base-tabs--custom-icons', nom: 'fleche-suivante', cible: (stage) => stage.locator('.kit-slide-group__next') },
    { id: 'app-tabs-shell--comptes', nom: 'inactif', cible: onglet(/Invitations/) },
    { id: 'app-tabs-shell--comptes', nom: 'actif', cible: onglet(/^Comptes/) }
];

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

async function snapForced(page: Page, cible: Cible, suffix = ''): Promise<void> {
    const stage = benchStage(page, cible.id);
    const target = cible.cible(stage);
    await expect(target, `${cible.id}--${cible.nom}`).toHaveCount(1);
    for (const forced of FORCED) {
        const release = await forceState(target, forced);
        await transitionsDone(target);
        await snapElement(stage, `${cible.id}--${cible.nom}${suffix}--${forced.at(-1)}`, { aria: false });
        await release();
    }
}

async function clicPose(page: Page, target: Locator): Promise<void> {
    await target.click();
    await expect(page.locator('.kit-ripple__animation')).toHaveCount(0);
    await page.mouse.move(0, 0);
}

test.describe('Banc — navigation', () => {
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
        const sombres = ['app-base-tabs--pilled--inactif', 'app-base-tabs--basic--inactif', 'app-tabs-shell--comptes--inactif'];
        for (const cible of CIBLES.filter((c) => sombres.includes(`${c.id}--${c.nom}`))) await snapForced(page, cible, '--sombre');
    });

    test('focus clavier réel sur un onglet', async ({ page }) => {
        await openBench(page, SECTION);
        for (const id of ['app-base-tabs--pilled', 'app-base-tabs--basic']) {
            const actif = benchStage(page, id).getByRole('tab', { name: /Comptes/ });
            await actif.focus();
            await page.keyboard.press('ArrowRight');
            await expect(benchStage(page, id).getByRole('tab', { name: /Invitations/ })).toBeFocused();
            await snapElement(benchStage(page, id), `${id}--focus-clavier`, { aria: false });
        }
    });

    test('après interaction : changement d’onglet, panneau suivant, défilement des onglets', async ({ page }) => {
        await openBench(page, SECTION);

        for (const id of ['app-base-tabs--pilled', 'app-base-tabs--basic']) {
            const stage = benchStage(page, id);
            await clicPose(page, stage.getByRole('tab', { name: /Invitations/ }));
            await expect(stage.getByRole('tab', { name: /Invitations/ })).toHaveAttribute('aria-selected', 'true');
            await expect(stage.getByText('3 invitations en attente de réponse.')).toBeVisible();
            await snapElement(stage, `${id}--onglet-invitations`);
        }

        const debord = benchStage(page, 'app-base-tabs--pilled-debordement');
        await clicPose(page, debord.getByRole('button', { name: 'Onglets suivants' }));
        await expect(debord.getByRole('button', { name: 'Onglets précédents' })).toBeEnabled();
        await snapElement(debord, 'app-base-tabs--pilled-debordement--defile');
        await clicPose(page, debord.getByRole('tab', { name: 'Fichiers' }));
        await expect(debord.getByRole('tab', { name: 'Fichiers' })).toHaveAttribute('aria-selected', 'true');
        await snapElement(debord, 'app-base-tabs--pilled-debordement--dernier-actif');

        const tabs = benchStage(page, 'app-base-tabs--custom-icons');
        await clicPose(page, tabs.locator('.kit-slide-group__next'));
        await snapElement(tabs, 'app-base-tabs--custom-icons--defile');

        const fenetre = benchStage(page, 'v-window--ami-qr');
        await clicPose(page, fenetre.getByRole('button', { name: 'Ajouter' }));
        await expect(fenetre.getByRole('button', { name: 'Activer la caméra' })).toBeVisible();
        await snapElement(fenetre, 'v-window--ami-qr--ajouter');

        const shell = benchStage(page, 'app-tabs-shell--amis');
        await clicPose(page, shell.getByRole('tab', { name: /Demandes/ }));
        await snapElement(shell, 'app-tabs-shell--amis--demandes');
    });

    test('tiroir de navigation ouvert', async ({ page }) => {
        await openBench(page, SECTION);
        const stage = benchStage(page, 'v-navigation-drawer--temporaire');
        await clicPose(page, stage.getByRole('button', { name: 'Ouvrir le menu latéral' }));
        await expect(stage.getByRole('link', { name: 'Tarifs' })).toBeVisible();
        await snapElement(stage, 'v-navigation-drawer--temporaire--ouvert');
    });

    test('onglets, coquille de page et corps défilant sur téléphone @mobile', async ({ page }) => {
        await openBench(page, SECTION);
        for (const id of [
            'app-base-tabs--pilled-debordement',
            'app-base-tabs--pilled-actif-hors-vue',
            'app-base-tabs--custom-icons',
            'app-tabs-shell--comptes',
            'app-tabs-shell--amis',
            'app-page-body-scroll--long'
        ]) {
            await benchStage(page, id).scrollIntoViewIfNeeded();
            await snapElement(benchStage(page, id), `${id}--telephone`);
        }
    });
});
