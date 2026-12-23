import type { Locator, Page } from '@playwright/test';
import { expect, forceState, openDemo, settle, snap, snapElement, snapScrolled, test } from '../support/bench';

/**
 * Coquille de l'application (src/layouts/shell, src/layouts/full) : barre latérale, en-tête, recherche,
 * barre du bas et tiroir (mobile), bannière démo, lien d'évitement, page introuvable.
 */

/** Largeur « mobile » de la coquille (`MOBILE_BREAKPOINT`, media queries à 767 px). */
function isNarrow(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) <= 767;
}

/** Sections de la barre latérale en démo (« Outils » y est masqué) et leur dernière page. */
const GROUPS = {
    finances: { label: 'Finances', last: 'Import' },
    recurrences: { label: 'Récurrences', last: 'Échéances' },
    planification: { label: 'Planification', last: 'Dossier pour mes proches' },
    patrimoine: { label: 'Patrimoine', last: 'Dettes' },
    referentiels: { label: 'Référentiels', last: 'Contrats' },
    reseau: { label: 'Réseau', last: 'Partages' },
    parametres: { label: 'Paramètres', last: 'Abonnement' }
} as const;

type GroupSlug = keyof typeof GROUPS;

/**
 * Un menu est replacé après le chargement de son contenu, parfois jamais : au banc, `requestAnimationFrame` suit
 * l'horloge simulée de Playwright et non les images réelles (même blocage avec le menu de Vuetify, 2026-12-22). Deux
 * événements resize lui font recalculer sa largeur, puis sa place.
 */
async function menuAtRest(page: Page): Promise<void> {
    for (let i = 0; i < 2; i += 1) {
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await settle(page);
    }
}

/** Colonne de navigation (barre latérale sur desktop, contenu du tiroir sur mobile). */
function navRail(page: Page): Locator {
    return page.getByRole('navigation', { name: 'Menu' });
}

/** Tiroir mobile : il reste dans le DOM (hors écran), son ouverture se lit sur aria-modal. */
async function openDrawer(page: Page): Promise<Locator> {
    await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name: 'Menu' }).click();
    const drawer = page.getByRole('dialog', { name: 'Menu' });
    await expect(drawer).toHaveAttribute('aria-modal', 'true');
    return drawer;
}

/**
 * Déplie chaque section et capture la colonne. Page rechargée à chaque section : replier la section précédente
 * (accordéon) laisse sur son icône un anti-crénelage qui varie d'un passage à l'autre (signalé).
 */
async function snapGroups(page: Page, slugs: GroupSlug[]): Promise<void> {
    const narrow = isNarrow(page);
    const rail = navRail(page);
    for (const slug of slugs) {
        await openDemo(page, '/', 'Tableau de bord');
        if (narrow) await openDrawer(page);
        const { label, last } = GROUPS[slug];
        const row = rail.getByRole('button', { name: label, exact: true });
        await row.click();
        await expect(row).toHaveAttribute('aria-expanded', 'true');
        // Fin du dépliage animé avant de défiler : sinon la position atteinte dépend du moment.
        await settle(page);
        await rail.getByText(last, { exact: true }).scrollIntoViewIfNeeded();
        await snap(page, narrow ? `coquille--tiroir--${slug}` : `coquille--barre-laterale--${slug}`);
    }
}

/** Ferme un menu de l'en-tête (Échap) et attend sa disparition. */
async function closeMenu(page: Page, content: Locator): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(content).toBeHidden();
}

test.describe('Accueil — coquille', () => {
    test('barre latérale : survol, rail replié, tiroir @breakpoints', async ({ page }) => {
        await openDemo(page, '/', 'Tableau de bord');

        if (isNarrow(page)) {
            // Mobile : la barre latérale devient un tiroir, ouvert par l'onglet « Menu » de la barre du bas.
            const drawer = await openDrawer(page);
            await snap(page, 'coquille--tiroir');
            await drawer.getByRole('button', { name: 'Fermer le menu' }).click();
            await expect(drawer).not.toHaveAttribute('aria-modal', 'true');
            return;
        }

        // Survol d'une section déplaçable : boutons « Monter / Descendre ».
        const rail = navRail(page);
        await rail.getByRole('button', { name: 'Finances', exact: true }).hover();
        await expect(rail.getByRole('button', { name: 'Descendre « Finances »' })).toBeVisible();
        await snap(page, 'coquille--barre-laterale--survol');

        // Rail replié (burger de la colonne) : icônes seules.
        const burger = rail.getByRole('button', { name: 'Ouvrir ou fermer le menu', exact: true });
        await burger.click();
        await expect(burger).toHaveAttribute('aria-expanded', 'false');
        await page.mouse.move(640, 400);
        await snap(page, 'coquille--barre-laterale--repliee');
    });

    test('barre latérale : finances, récurrences, planification', async ({ page }) => {
        await snapGroups(page, ['finances', 'recurrences', 'planification']);
    });

    test('barre latérale : patrimoine, référentiels', async ({ page }) => {
        await snapGroups(page, ['patrimoine', 'referentiels']);
    });

    test('barre latérale : réseau, paramètres', async ({ page }) => {
        await snapGroups(page, ['reseau', 'parametres']);
    });

    test('en-tête : nouveau, ajout d’un ami par QR', async ({ page }) => {
        test.skip(isNarrow(page), '« + Nouveau » est masqué sur mobile : l’ajout passe par la barre du bas.');
        await openDemo(page, '/', 'Tableau de bord');

        await page.getByRole('banner').getByRole('button', { name: 'Nouveau', exact: true }).click();
        const addFriend = page.getByRole('button', { name: 'Amis Ajouter un ami via QR', exact: true });
        await expect(addFriend).toBeVisible();
        await snap(page, 'coquille--nouveau');

        // « Amis » : modale QR (mon code), puis l'onglet de scan (caméra non activée).
        await addFriend.click();
        const qr = page.getByRole('dialog', { name: 'Ajouter via QR' });
        await expect(qr.getByRole('img', { name: 'Ajouter via QR' })).toBeVisible();
        await snap(page, 'coquille--nouveau--qr');
        await qr.getByRole('button', { name: 'Ajouter', exact: true }).click();
        await expect(qr.getByRole('button', { name: 'Activer la caméra' })).toBeVisible();
        await snap(page, 'coquille--nouveau--qr-scanner');
        await qr.getByRole('button', { name: 'Fermer' }).last().click();
        await expect(qr).toBeHidden();
    });

    test('en-tête : raccourcis, profil', async ({ page }) => {
        await openDemo(page, '/', 'Tableau de bord');
        const header = page.getByRole('banner');
        const shortcuts = header.getByRole('navigation', { name: 'Raccourcis' });

        // Raccourcis (liens directs, sans menu) : focus clavier puis survol.
        const release = await forceState(shortcuts.getByRole('link', { name: 'Échanges' }), ['focus', 'focus-visible']);
        await snapElement(header, 'coquille--raccourcis--focus');
        await release();
        await shortcuts.getByRole('link', { name: 'Calendrier' }).hover();
        await snapElement(header, 'coquille--raccourcis--survol');

        await header.getByRole('button', { name: 'Profil utilisateur' }).click();
        const backHome = page.getByRole('button', { name: "Revenir à l'accueil" });
        await expect(backHome).toBeVisible();
        await snap(page, 'coquille--profil');
        await closeMenu(page, backHome);
    });

    test('en-tête : notifications @breakpoints', async ({ page }) => {
        await openDemo(page, '/', 'Tableau de bord');
        const bell = page.getByRole('banner').getByRole('button', { name: /^Notifications/ });
        await bell.click();
        const viewAll = page.getByRole('link', { name: 'Toutes les notifications' });
        await expect(viewAll).toBeVisible();
        await expect(page.getByText('Bienvenue dans la démo', { exact: true })).toBeVisible();
        await menuAtRest(page);
        await snap(page, 'coquille--notifications');

        // Sous 400 px, le menu (380 px de large) déborde de l'écran : « Tout lire » n'est plus atteignable (bogue signalé).
        if ((page.viewportSize()?.width ?? 1280) >= 400) {
            await page.getByRole('button', { name: 'Tout lire' }).click();
            await expect(page.getByText('2 nouvelles', { exact: true })).toBeHidden();
            // Pastille partie (fin de sa transition de sortie) : l'anti-crénelage de la cloche varie encore d'un
            // passage à l'autre sur ce PC (mesuré le 2026-12-16), d'où le masque ; son nom sans compteur reste dans
            // l'instantané ARIA.
            await expect(bell.locator('.app-badge__badge')).toBeHidden();
            await snap(page, 'coquille--notifications--lues', { mask: [bell] });
        }
        await closeMenu(page, viewAll);
    });

    test('recherche : focus, saisie, un caractère, aucun résultat', async ({ page }) => {
        await openDemo(page, '/', 'Tableau de bord');
        const search = page.getByRole('searchbox', { name: 'Rechercher une page…' });

        if (page.viewportSize()?.width === 768) {
            // Bug de l'application relevé tel quel (2026-12-17) : à 768 px, menu latéral ouvert, l'en-tête manque de place ;
            // le champ de recherche tombe à 0 px de large (seule la loupe reste : recherche inutilisable) et l'avatar du
            // profil est coupé à droite. On fige cet état.
            expect((await search.boundingBox())?.width ?? 0, 'champ de recherche réduit à 0 px').toBeLessThan(1);
            await snap(page, 'coquille--recherche--champ-ecrase');
            return;
        }

        // Focus : suggestions (sous 480 px, le champ réduit à l'icône s'ouvre sur toute la barre).
        await search.click();
        await expect(page.getByText('Dans l’application', { exact: true })).toBeVisible();
        await snap(page, 'coquille--recherche--suggestions');

        // Saisie : pages et personnes trouvées (recherche des personnes après 300 ms).
        await search.fill('am');
        await expect(page.getByText('@adam · Ami', { exact: true })).toBeVisible();
        await snap(page, 'coquille--recherche--saisie');

        // Un seul caractère sans page trouvée : invitation à saisir 2 caractères.
        await search.fill('z');
        await expect(page.getByText('Saisissez au moins 2 caractères pour chercher des personnes.')).toBeVisible();
        await snap(page, 'coquille--recherche--un-caractere');

        await search.fill('zzz');
        await expect(page.getByText('Aucun résultat', { exact: true })).toBeVisible();
        await snap(page, 'coquille--recherche--aucun-resultat');

        await page.keyboard.press('Escape');
        await expect(page.getByText('Aucun résultat', { exact: true })).toBeHidden();
    });

    test('barre du bas : ajout rapide, pages d’une section', async ({ page }) => {
        test.skip(!isNarrow(page), 'Barre du bas : mobile seulement (≤ 767 px).');
        await openDemo(page, '/', 'Tableau de bord');
        const tabbar = page.getByRole('navigation', { name: 'Navigation principale' });
        await snapElement(tabbar, 'coquille--barre-du-bas');

        // « + » : ajout rapide (panneau du bas), puis « Ami » : modale QR.
        await tabbar.getByRole('button', { name: 'Ajouter' }).click();
        const sheet = page.getByRole('dialog', { name: 'Ajouter' });
        await expect(sheet.getByRole('button', { name: 'Ami', exact: true })).toBeVisible();
        await snap(page, 'coquille--ajout-rapide');
        await sheet.getByRole('button', { name: 'Ami', exact: true }).click();
        const qr = page.getByRole('dialog', { name: 'Ajouter via QR' });
        await expect(qr.getByRole('img', { name: 'Ajouter via QR' })).toBeVisible();
        await snap(page, 'coquille--ajout-rapide--qr');
        await qr.getByRole('button', { name: 'Fermer' }).last().click();
        await expect(qr).toBeHidden();

        // Onglet de la section courante touché à nouveau : liste de ses pages.
        await openDemo(page, '/finances/transactions');
        await tabbar.getByRole('button', { name: 'Finances' }).click();
        const pages = page.getByRole('dialog', { name: 'Pages de la section Finances' });
        await expect(pages.getByRole('button', { name: 'Transactions' })).toBeVisible();
        await snap(page, 'coquille--barre-du-bas--pages-finances');
        await pages.getByRole('button', { name: 'Fermer' }).click();
        await expect(pages).toBeHidden();
    });

    test('bannière démo, lien d’évitement', async ({ page }) => {
        await openDemo(page, '/', 'Tableau de bord');

        // Premier arrêt au clavier : le lien d'évitement apparaît en haut à gauche.
        await page.keyboard.press('Tab');
        await expect(page.getByRole('link', { name: 'Aller au contenu' })).toBeFocused();
        await snap(page, 'coquille--lien-evitement');

        const banner = page.getByRole('status').filter({ hasText: 'Démo — rien n’est enregistré' });
        await snapElement(banner, 'coquille--banniere-demo');

        // Pages d'import : la bannière rappelle que le relevé reste dans le navigateur.
        await openDemo(page, '/finances/imports');
        await expect(banner).toContainText('jamais envoyé à nos serveurs');
        await snapElement(banner, 'coquille--banniere-demo--import');
    });

    test('page introuvable', async ({ page }) => {
        await openDemo(page, '/inexistant', 'Oups !');
        await snapScrolled(page, 'coquille--page-introuvable');
    });
});
