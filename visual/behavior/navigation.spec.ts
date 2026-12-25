/**
 * Caractérisation du comportement de la famille navigation : AppBaseTabs / KitTab dans AppBaseTabs,
 * AppWindow, AppTabsShell, AppNavigationDrawer. Section : src/views/dev/visual-bench/sections/NavigationBench.vue.
 */
import type { Locator, Page } from '@playwright/test';
import { benchOutput, benchStage, expect, openBench, test } from '../support/bench';

const SECTION = 'NavigationBench';

interface Etat {
    valeur: string;
    evenements: string[];
}

async function etat(page: Page, id: string): Promise<Etat> {
    return JSON.parse((await benchOutput(page, id).textContent()) ?? '{}') as Etat;
}

/** Partie visible de la piste horizontale : l'élément est-il entièrement dedans ? */
async function entierementVisible(piste: Locator, element: Locator): Promise<boolean> {
    const p = await piste.boundingBox();
    const e = await element.boundingBox();
    if (!p || !e) return false;
    return e.x >= p.x - 1 && e.x + e.width <= p.x + p.width + 1;
}

test.describe('Comportement — navigation', () => {
    test.beforeEach(async ({ page }) => {
        await openBench(page, SECTION);
    });

    test('AppBaseTabs : rôles tablist / tab / tabpanel, aria-selected, onglet désactivé, onglet relié à son panneau', async ({ page }) => {
        for (const id of ['app-base-tabs--pilled', 'app-base-tabs--basic']) {
            const stage = benchStage(page, id);
            await expect(stage.getByRole('tablist')).toHaveCount(1);
            const tabs = stage.getByRole('tab');
            await expect(tabs).toHaveCount(3);
            await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
            await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'false');
            await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'false');
            await expect(tabs.nth(2)).toBeDisabled();
            await expect(tabs.nth(2)).toHaveAttribute('title', 'Bientôt disponible');
            // Panneaux AppWindow : seul celui de l'onglet actif est affiché, nommé par son onglet.
            const panel = stage.getByRole('tabpanel');
            await expect(panel).toHaveCount(1);
            await expect(panel).toHaveAccessibleName('Comptes');
            await expect(tabs.nth(0)).toHaveAttribute('aria-controls', (await panel.getAttribute('id'))!);
            await expect(stage.getByText('4 comptes actifs dans 2 banques.')).toBeVisible();
            await expect(stage.getByText('3 invitations en attente de réponse.')).toHaveCount(0);
        }
    });

    test('AppBaseTabs : flèches gauche / droite et Début / Fin déplacent le focus sans sélectionner, Entrée sélectionne', async ({
        page
    }) => {
        const id = 'app-base-tabs--pilled-debordement';
        const stage = benchStage(page, id);
        const tab = (name: string) => stage.getByRole('tab', { name });

        await tab('Vue d’ensemble').focus();
        await page.keyboard.press('ArrowRight');
        await expect(tab('Transactions')).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await expect(tab('Vue d’ensemble')).toBeFocused();
        // Bouclage : à gauche du premier, le dernier ; à droite du dernier, le premier.
        await page.keyboard.press('ArrowLeft');
        await expect(tab('Fichiers')).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(tab('Vue d’ensemble')).toBeFocused();
        await page.keyboard.press('End');
        await expect(tab('Fichiers')).toBeFocused();
        await page.keyboard.press('Home');
        await expect(tab('Vue d’ensemble')).toBeFocused();

        // Le focus seul ne sélectionne rien.
        expect((await etat(page, id)).evenements).toEqual([]);
        await expect(tab('Vue d’ensemble')).toHaveAttribute('aria-selected', 'true');

        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        await expect(tab('Transactions')).toHaveAttribute('aria-selected', 'true');
        expect(await etat(page, id)).toEqual({ valeur: 'transactions', evenements: ['update:modelValue transactions'] });

        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
        await expect(tab('Budgets')).toHaveAttribute('aria-selected', 'true');
        expect((await etat(page, id)).evenements).toEqual(['update:modelValue transactions', 'update:modelValue budgets']);
    });

    test('AppBaseTabs : les flèches du clavier sautent l’onglet désactivé', async ({ page }) => {
        const stage = benchStage(page, 'app-base-tabs--basic');
        await stage.getByRole('tab', { name: /Invitations/ }).focus();
        // Seul « Archives » (désactivé) suit « Invitations » : retour au premier onglet.
        await page.keyboard.press('ArrowRight');
        await expect(stage.getByRole('tab', { name: /Comptes/ })).toBeFocused();
        // Fin : le dernier onglet est désactivé, le focus va au précédent.
        await page.keyboard.press('End');
        await expect(stage.getByRole('tab', { name: /Invitations/ })).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await expect(stage.getByRole('tab', { name: /Comptes/ })).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await expect(stage.getByRole('tab', { name: /Invitations/ })).toBeFocused();
    });

    test('AppBaseTabs : Tab entre dans la liste sur l’onglet actif seulement (roving tabindex)', async ({ page }) => {
        const stage = benchStage(page, 'app-base-tabs--basic');
        const tabs = stage.getByRole('tab');
        await expect(tabs.nth(0)).toHaveAttribute('tabindex', '0');
        await expect(tabs.nth(1)).toHaveAttribute('tabindex', '-1');
    });

    test('clic : sélection, panneau suivant, événement émis ; clic sur l’onglet désactivé sans effet', async ({ page }) => {
        const id = 'app-base-tabs--pilled';
        const stage = benchStage(page, id);
        await stage.getByRole('tab', { name: /Invitations/ }).click();
        await expect(stage.getByRole('tab', { name: /Invitations/ })).toHaveAttribute('aria-selected', 'true');
        await expect(stage.getByText('3 invitations en attente de réponse.')).toBeVisible();
        // Le panneau quitté reste dans le DOM, masqué (AppWindowItem paresseux puis v-show).
        await expect(stage.getByText('4 comptes actifs dans 2 banques.')).toBeHidden();
        await expect(stage.getByText('4 comptes actifs dans 2 banques.')).toHaveCount(1);
        expect(await etat(page, id)).toEqual({ valeur: 'invitations', evenements: ['update:modelValue invitations'] });

        await stage.getByRole('tab', { name: /Archives/ }).click({ force: true });
        await expect(stage.getByRole('tab', { name: /Invitations/ })).toHaveAttribute('aria-selected', 'true');
        expect((await etat(page, id)).evenements).toEqual(['update:modelValue invitations']);

        // Re-cliquer l'onglet actif ne réémet rien (AppBaseTabs est mandatory).
        await stage.getByRole('tab', { name: /Invitations/ }).click();
        expect((await etat(page, id)).evenements).toEqual(['update:modelValue invitations']);
    });

    test('débordement (pilled) : flèches maison nommées, défilement de la piste, états activé / désactivé', async ({ page }) => {
        const stage = benchStage(page, 'app-base-tabs--pilled-debordement');
        const prev = stage.getByRole('button', { name: 'Onglets précédents' });
        const next = stage.getByRole('button', { name: 'Onglets suivants' });
        const piste = stage.locator('.app-base-tabs__track');
        await expect(prev).toBeVisible();
        await expect(prev).toBeDisabled();
        await expect(next).toBeEnabled();
        expect(await piste.evaluate((el) => el.scrollLeft)).toBe(0);

        await next.click();
        await expect.poll(() => piste.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
        await expect(prev).toBeEnabled();
        // Défiler ne change pas la sélection.
        expect((await etat(page, 'app-base-tabs--pilled-debordement')).evenements).toEqual([]);

        // Pas de 140 px au moins (65 % de la piste) : quelques clics jusqu'au bout. Clic limité dans le temps : sur un PC
        // lent, la flèche se désactive parfois entre la lecture de son état et le clic, qui l'attendait jusqu'à l'échec.
        const jusquAuBout = (fleche: Locator) =>
            expect(async () => {
                if (await fleche.isEnabled()) await fleche.click({ timeout: 1_000 });
                await expect(fleche).toBeDisabled({ timeout: 500 });
            }).toPass({ timeout: 30_000 });
        await jusquAuBout(next);
        await expect.poll(() => entierementVisible(piste, stage.getByRole('tab', { name: 'Fichiers' }))).toBe(true);

        await jusquAuBout(prev);
        await expect.poll(() => piste.evaluate((el) => el.scrollLeft)).toBe(0);
    });

    test('débordement (pilled) : un onglet coupé cliqué est ramené dans la vue', async ({ page }) => {
        const stage = benchStage(page, 'app-base-tabs--pilled-debordement');
        const piste = stage.locator('.app-base-tabs__track');
        const coupe = stage.getByRole('tab', { name: 'Budgets' });
        expect(await entierementVisible(piste, coupe)).toBe(false);
        await coupe.click({ position: { x: 4, y: 10 } });
        await expect(coupe).toHaveAttribute('aria-selected', 'true');
        await expect.poll(() => entierementVisible(piste, coupe)).toBe(true);
    });

    test('débordement (pilled) : onglet actif hors de la vue au montage, amené dans la vue sans faire défiler la page', async ({
        page
    }) => {
        const stage = benchStage(page, 'app-base-tabs--pilled-actif-hors-vue');
        const piste = stage.locator('.app-base-tabs__track');
        await expect(stage.getByRole('tab', { name: 'Fichiers' })).toHaveAttribute('aria-selected', 'true');
        await expect.poll(() => entierementVisible(piste, stage.getByRole('tab', { name: 'Fichiers' }))).toBe(true);
        await expect(stage.getByRole('button', { name: 'Onglets suivants' })).toBeDisabled();
        await expect(stage.getByRole('button', { name: 'Onglets précédents' })).toBeEnabled();
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });

    test('flèches intégrées (custom-icons, show-arrows) : défilement des onglets sans sélection', async ({ page }) => {
        const id = 'app-base-tabs--custom-icons';
        const stage = benchStage(page, id);
        const conteneur = stage.locator('.kit-slide-group__container');
        const next = stage.locator('.kit-slide-group__next');
        const prev = stage.locator('.kit-slide-group__prev');
        await expect(next).toBeVisible();
        await expect(prev).toHaveClass(/kit-slide-group__prev--disabled/);
        expect(await conteneur.evaluate((el) => el.scrollLeft)).toBe(0);
        await next.click();
        await expect.poll(() => conteneur.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
        await expect(prev).not.toHaveClass(/kit-slide-group__prev--disabled/);
        expect((await etat(page, id)).evenements).toEqual([]);
    });

    test('AppWindow seul : le panneau suit la valeur, un seul panneau affiché', async ({ page }) => {
        const id = 'v-window--ami-qr';
        const stage = benchStage(page, id);
        await expect(stage.getByText('Demandez à un ami de scanner ce code pour vous trouver.')).toBeVisible();
        await expect(stage.getByRole('button', { name: 'Activer la caméra' })).toHaveCount(0);
        await stage.getByRole('button', { name: 'Ajouter' }).click();
        await expect(stage.getByRole('button', { name: 'Activer la caméra' })).toBeVisible();
        await expect(stage.getByText('Demandez à un ami de scanner ce code pour vous trouver.')).toBeHidden();
        await expect(stage.getByRole('button', { name: 'Ajouter' })).toHaveAttribute('aria-current', 'page');
        expect(await etat(page, id)).toEqual({ valeur: 'Add', evenements: ['update:modelValue Add'] });
    });

    test('AppTabsShell : onglets nommés par le titre, un seul arrêt Tab, flèches puis Entrée, corps en tabpanel', async ({ page }) => {
        const id = 'app-tabs-shell--amis';
        const stage = benchStage(page, id);
        const onglets = stage.getByRole('tablist', { name: 'Amis' }).getByRole('tab');
        await expect(onglets).toHaveCount(4);
        await expect(onglets.nth(0)).toHaveAttribute('aria-selected', 'true');
        await expect(onglets.nth(1)).toHaveAttribute('aria-selected', 'false');
        await expect(onglets.nth(1)).toHaveAccessibleName('Demandes 4');
        const corps = stage.getByRole('tabpanel');
        await expect(corps).toHaveAccessibleName('Mes amis');

        await onglets.nth(0).focus();
        await page.keyboard.press('ArrowRight');
        await expect(onglets.nth(1)).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        await expect(onglets.nth(3)).toBeFocused();
        await page.keyboard.press('Home');
        await expect(onglets.nth(0)).toBeFocused();
        // Le focus seul ne change pas d'onglet.
        expect((await etat(page, id)).evenements).toEqual([]);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        await expect(onglets.nth(1)).toHaveAttribute('aria-selected', 'true');
        await expect(onglets.nth(1)).toHaveAttribute('tabindex', '0');
        await expect(onglets.nth(0)).toHaveAttribute('tabindex', '-1');
        await expect(corps).toHaveAccessibleName('Demandes 4');
        expect(await etat(page, id)).toEqual({ valeur: 'Requests', evenements: ['update:modelValue Requests'] });
    });

    test('AppPageBodyScroll : perfect-scrollbar en grand écran, défilement natif sur téléphone @mobile', async ({ page }) => {
        const stage = benchStage(page, 'app-page-body-scroll--long');
        const telephone = (page.viewportSize()?.width ?? 1280) < 960;
        if (telephone) {
            await expect(stage.locator('.su-body--native-page')).toHaveCount(1);
            await expect(stage.locator('.ps')).toHaveCount(0);
        } else {
            await expect(stage.locator('.su-body--ps.ps')).toHaveCount(1);
            await expect(stage.locator('.ps__rail-y')).toHaveCount(1);
        }
        const corps = stage.locator('.su-body');
        expect(await corps.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
        await corps.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
        await expect.poll(() => corps.evaluate((el) => el.scrollTop)).toBe(await corps.evaluate((el) => el.scrollHeight - el.clientHeight));
    });

    test('AppNavigationDrawer temporaire : ouverture, clic sur le voile ferme, Échap sans effet', async ({ page }) => {
        const id = 'v-navigation-drawer--temporaire';
        const stage = benchStage(page, id);
        const tiroir = stage.locator('.app-navigation-drawer');
        await expect(tiroir).not.toHaveClass(/app-navigation-drawer--active/);
        await stage.getByRole('button', { name: 'Ouvrir le menu latéral' }).click();
        await expect(tiroir).toHaveClass(/app-navigation-drawer--active/);
        await expect(stage.locator('.app-navigation-drawer__scrim')).toBeVisible();
        // Le focus n'est ni déplacé dans le tiroir ni piégé.
        await expect(stage.getByRole('button', { name: 'Ouvrir le menu latéral' })).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(stage.locator('.app-navigation-drawer__scrim')).toBeVisible();

        // Clic sur le voile, à droite du tiroir (300 px).
        await stage.locator('.app-navigation-drawer__scrim').click({ position: { x: 460, y: 160 } });
        await expect(stage.locator('.app-navigation-drawer__scrim')).toHaveCount(0);
        await expect(tiroir).not.toHaveClass(/app-navigation-drawer--active/);
        const valeur = JSON.parse((await benchOutput(page, id).textContent()) ?? '{}') as { ouvert: boolean; evenements: string[] };
        expect(valeur).toEqual({ ouvert: false, evenements: ['update:modelValue false'] });
    });
});
