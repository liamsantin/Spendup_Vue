import type { Locator, Page } from '@playwright/test';
import { expect, settle, snap, snapScrolled, test } from '../support/bench';

/**
 * Site public (src/router/FrontPagesRoutes.ts) : accueil (et son intro animée), fonctionnalités, à propos,
 * téléchargements, contact, pages légales, langues du pied de page, menu mobile. Hors démo : l'API
 * (http://localhost:5124) répond 401 par défaut, le formulaire de contact reçoit ici des réponses simulées (`page.route`).
 */

/**
 * Pages non thémées : rendu identique en clair et en sombre (vérifié le 2026-12-15 sur /, /contact et /auth, schéma
 * de couleurs et thème du banc sombres). 1280 sombre est donc sauté ; 320 sombre est gardé, seule capture à 320 px.
 */
test.skip(
    ({ benchTheme, viewport }) => benchTheme === 'dark' && (viewport?.width ?? 0) >= 1280,
    'Pages non thémées : 1280 sombre identique à 1280 clair.'
);

const API_ORIGIN = 'http://localhost:5124';
/** Hauteur de l'en-tête fixe du site public (`Header.vue`, `HEADER_HEIGHT`). */
const HEADER_HEIGHT = 80;
const HOME_TITLE = /^La future plateforme de gestion financière/;

/** Largeur de la page : le menu mobile n'existe que sous 1280 px (`d-lg-none`). */
function width(page: Page): number {
    return page.viewportSize()?.width ?? 1280;
}

/** L'intro animée de l'accueil ne se joue qu'une fois par session : marquée vue (capturée dans son propre test). */
async function skipIntro(page: Page): Promise<void> {
    await page.addInitScript(() => {
        try {
            sessionStorage.setItem('su-home-intro-seen', '1');
        } catch {
            // document sans stockage (about:blank) : rien à marquer
        }
    });
}

/** Ouvre une page publique et attend son titre de niveau 1. */
async function openPublic(page: Page, path: string, heading: string | RegExp): Promise<void> {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await settle(page);
}

/** Capture le haut de la page, souris hors de tout survol. */
async function snapTop(page: Page, name: string): Promise<void> {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.mouse.move(0, 0);
    await snap(page, name);
}

/**
 * Capture une partie de la page, placée juste sous l'en-tête fixe : premier écran `<name>`, puis `<name>--suite-1`…
 * jusqu'au bas de l'élément (ou de la page). La souris est d'abord ramenée en (0, 0).
 */
async function snapRegion(page: Page, target: Locator, name: string): Promise<void> {
    await page.mouse.move(0, 0);
    for (let index = 0; index < 10; index += 1) {
        const done = await target.evaluate(
            (el, { step, header }) => {
                const top = el.getBoundingClientRect().top + window.scrollY - header;
                window.scrollTo(0, Math.max(0, top + step * (window.innerHeight - header)));
                const end = document.documentElement.scrollHeight - window.innerHeight;
                return el.getBoundingClientRect().bottom <= window.innerHeight || window.scrollY >= end - 1;
            },
            { step: index, header: HEADER_HEIGHT }
        );
        await snap(page, index === 0 ? name : `${name}--suite-${index}`, { aria: index === 0 });
        if (done) return;
    }
}

/**
 * Miniatures du produit de l'accueil (section 03, images 780 × 1688 réduites à ~240 px) : masquées. Chromium les
 * peint selon deux rendus qui alternent d'un passage à l'autre (mesuré le 2026-12-16 : 2 à 4 échecs sur 5 avec
 * --repeat-each=5, toujours 91, 103, 208 ou 704 pixels sur une ligne de texte de la miniature) ; ni un défilement
 * préalable de toute la page, ni un décodage complet des images avant peinture ne stabilisent le rendu. Images
 * * statiques, sans lien avec les composants : leur emplacement et leur taille restent comparés.
 */
function benefitShots(page: Page): Locator[] {
    return [page.locator('.benefits img')];
}

/** Porte : la réponse simulée attend `open()` (état « envoi en cours »). */
function gate(): { wait: Promise<void>; open: () => void } {
    let open: () => void = () => undefined;
    const wait = new Promise<void>((resolve) => {
        open = resolve;
    });
    return { wait, open };
}

test.describe('Site public', () => {
    test.beforeEach(async ({ page }) => {
        await skipIntro(page);
    });

    test('accueil @breakpoints', async ({ page }) => {
        await openPublic(page, '/', HOME_TITLE);
        await snapScrolled(page, 'accueil', { mask: benefitShots(page) });
    });

    test('accueil : menu mobile', async ({ page }) => {
        test.skip(width(page) >= 1280, 'Menu mobile : sous 1280 px seulement (navigation affichée dans l’en-tête au-delà).');
        await openPublic(page, '/', HOME_TITLE);
        await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
        const menu = page.getByRole('navigation', { name: 'Menu principal' });
        await expect(menu).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'accueil--menu-mobile');
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
    });

    test('accueil en allemand (langue choisie lors d’une visite précédente)', async ({ page }) => {
        // Page chargée d'emblée en allemand (choix gardé dans localStorage), comme l'accueil en français : après un
        // changement de langue au pied de page, les captures d'écran du produit (images réduites, section 03)
        // variaient d'une ligne de pixels d'un passage à l'autre (mesuré : 7 échecs sur 10 avec --repeat-each=5).
        await page.addInitScript(() => localStorage.setItem('spendup_public_locale', 'de-CH'));
        await openPublic(page, '/', /^Die künftige Plattform für Ihre Finanzen/);
        const languages = page.locator('[data-test="footer-languages"]');
        await expect(languages.getByRole('button', { name: 'Deutsch' })).toHaveAttribute('aria-pressed', 'true');
        await snapScrolled(page, 'accueil--allemand', { mask: benefitShots(page) });
    });

    test('accueil : langues du pied de page (italien, anglais)', async ({ page }) => {
        await openPublic(page, '/', HOME_TITLE);
        const languages = page.locator('[data-test="footer-languages"]');

        for (const [label, title, slug] of [
            ['Italiano', /^La futura piattaforma per le Sue finanze/, 'italien'],
            ['English', /^The upcoming personal finance platform/, 'anglais']
        ] as const) {
            await languages.getByRole('button', { name: label }).click();
            await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
            await expect(languages.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true');
            await snapTop(page, `accueil--${slug}`);
        }
    });

    test('fonctionnalités @breakpoints', async ({ page }) => {
        await openPublic(page, '/fonctionnalites', /^Tout ce qu’il faut pour piloter/);
        // Schéma SVG de l'en-tête (`FeaturesHeroVisual.vue`) masqué : à 960 px, le bord haut et le bord bas des
        // nœuds extrêmes alternent entre deux rendus (mesuré le 2026-12-16 : 2 échecs sur 5 avec --repeat-each=5,
        // 105 ou 210 pixels). Illustration sans lien avec les composants ; son emplacement et sa taille restent comparés.
        await snapScrolled(page, 'fonctionnalites', { mask: [page.locator('.features-hero-visual')] });
    });

    test('à propos', async ({ page }) => {
        await openPublic(page, '/a-propos', /^Construire l’outil financier/);
        await snapScrolled(page, 'a-propos');
    });

    test('téléchargements', async ({ page }) => {
        await openPublic(page, '/telechargements', 'Téléchargements');
        await snapScrolled(page, 'telechargements');
    });

    test('tarifs : page désactivée dans ce build (introuvable)', async ({ page }) => {
        // VITE_PRICING_PAGE n'est pas activé par .env.visual : la route n'existe pas, la page introuvable s'affiche.
        await openPublic(page, '/tarifs', 'Oups !');
        await snap(page, 'tarifs--introuvable');
    });

    test('conditions d’utilisation', async ({ page }) => {
        await openPublic(page, '/conditions-utilisation', 'Conditions d’utilisation');
        await snapScrolled(page, 'conditions-utilisation');
    });

    test('conditions d’utilisation en allemand (avis de langue)', async ({ page }) => {
        // Langue choisie lors d'une visite précédente : en-tête traduit, texte juridique en français avec un avis.
        await page.addInitScript(() => localStorage.setItem('spendup_public_locale', 'de-CH'));
        await openPublic(page, '/conditions-utilisation', 'Conditions d’utilisation');
        await expect(page.locator('[data-test="legal-language-notice"]')).toBeVisible();
        await settle(page);
        await snap(page, 'conditions-utilisation--allemand');
    });

    test('protection des données', async ({ page }) => {
        await openPublic(page, '/protection-des-donnees', 'Protection des données');
        await snapScrolled(page, 'protection-des-donnees');
    });

    test('politique de confidentialité : redirection vers la protection des données', async ({ page }) => {
        await page.goto('/politique-confidentialite');
        await expect(page).toHaveURL(/\/protection-des-donnees$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Protection des données' })).toBeVisible();
        await settle(page);
        await snap(page, 'politique-confidentialite');
    });

    test('mentions légales', async ({ page }) => {
        await openPublic(page, '/mentions-legales', 'Mentions légales');
        await snapScrolled(page, 'mentions-legales');
    });
});

test.describe('Site public — contact', () => {
    test.beforeEach(async ({ page }) => {
        await skipIntro(page);
    });

    /** Carte du formulaire de contact. */
    function contactCard(page: Page): Locator {
        return page.locator('.contact-card');
    }

    async function openContact(page: Page): Promise<Locator> {
        await openPublic(page, '/contact', /^Une question/);
        return contactCard(page);
    }

    /** Remplit le formulaire (objet « Aide à l’utilisation »), puis retire le focus. */
    async function fillContact(page: Page, card: Locator): Promise<void> {
        await card.locator('label.contact-subject', { hasText: 'Aide à l’utilisation' }).click();
        await card.getByLabel('Nom et prénom').fill('Sacha Démo');
        await card.getByLabel('Adresse e-mail').fill('sacha@example.ch');
        await card.getByLabel('Votre message').fill('Bonjour, comment importer le relevé CSV de ma banque cantonale ? Merci d’avance.');
        await card.getByRole('checkbox', { name: /J’accepte que ces informations/ }).check();
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    }

    /** `POST /api/contact` : réponse au format de l'API, après ouverture de la porte. */
    async function routeContact(page: Page, reply: () => Promise<{ status: number; message: string | null }>): Promise<void> {
        await page.route(`${API_ORIGIN}/api/contact`, async (route) => {
            if (route.request().method() !== 'POST') return route.fallback();
            const { status, message } = await reply();
            await route.fulfill({
                status,
                contentType: 'application/json',
                body: JSON.stringify({ success: status < 400, message, code: null, details: null, result: null })
            });
        });
    }

    test('contact @breakpoints', async ({ page }) => {
        await openContact(page);
        await snapScrolled(page, 'contact');
    });

    test('contact : envoi vide (erreurs), puis formulaire rempli', async ({ page }) => {
        const card = await openContact(page);
        await card.getByRole('button', { name: 'Envoyer le message' }).click();
        await expect(card.getByText('Indiquez votre nom.')).toBeVisible();
        await expect(card.getByText('Votre accord est nécessaire pour que nous puissions vous répondre.')).toBeVisible();
        await snapRegion(page, card, 'contact--erreurs');

        await fillContact(page, card);
        await expect(card.getByText('Indiquez votre nom.')).toBeHidden();
        await snapRegion(page, card, 'contact--rempli');
    });

    test('contact : envoi en cours, échec, message envoyé', async ({ page }) => {
        const pending = gate();
        const replies = [
            async () => {
                await pending.wait;
                return { status: 500, message: 'Une erreur interne est survenue.' };
            },
            async () => ({ status: 200, message: null })
        ];
        await routeContact(page, () => (replies.shift() ?? replies[0])());

        const card = await openContact(page);
        await fillContact(page, card);
        const send = card.getByRole('button', { name: 'Envoyer le message' });
        await send.click();
        await expect(send).toBeDisabled();
        await snapRegion(page, card, 'contact--envoi-en-cours');

        pending.open();
        const failure = card.locator('.contact-form__error');
        await expect(failure).toContainText('L’envoi n’a pas abouti.');
        await snapRegion(page, card, 'contact--echec');

        await send.click();
        await expect(card.getByRole('heading', { name: 'Message envoyé' })).toBeVisible();
        await snapRegion(page, card, 'contact--envoye');
    });
});

test.describe('Site public — intro de l’accueil', () => {
    test('accueil : intro animée', async ({ page }) => {
        // Première visite de la session : l'intro se joue. Son envol vers l'en-tête part d'une minuterie de 4,8 s
        // (temps réel, `FLY_AT` de HomeIntro.vue) : neutralisée ici, l'intro reste à sa composition finale.
        await page.addInitScript(() => {
            const original = window.setTimeout;
            window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) =>
                timeout === 4800 ? 0 : original(handler, timeout, ...args)) as typeof window.setTimeout;
        });
        await page.goto('/');
        const intro = page.locator('.su-intro');
        await expect(intro).toBeVisible();
        await expect(intro.locator('.su-intro__mark-clip--ready')).toBeVisible();
        await settle(page);
        await snap(page, 'accueil--intro');
        await expect(intro).toBeVisible();
    });
});
