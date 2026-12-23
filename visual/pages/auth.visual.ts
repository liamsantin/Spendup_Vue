import type { Locator, Page } from '@playwright/test';
import { expect, settle, snap, snapScrolled, test } from '../support/bench';

/**
 * Connexion (src/router/AuthRoutes.ts, `/auth`) : onglets connexion et inscription, Google, Infomaniak, deuxième
 * facteur (`/auth/two-step`, atteint par la connexion). Hors démo : l'API (http://localhost:5124) répond 401 par
 * défaut ; les réponses utiles (refus, deuxième facteur demandé, inscription acceptée…) sont simulées ici avec
 * `page.route`, dans l'enveloppe et avec les messages de l'API.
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
/** Hauteur de l'en-tête fixe du site public, repris par les pages de connexion (`Header.vue`). */
const HEADER_HEIGHT = 80;
const LOGIN_TITLE = 'Bon retour';
const REGISTER_TITLE = 'Créer votre espace';

type Reply = {
    status?: number;
    message?: string | null;
    result?: unknown;
    /** La réponse attend cette promesse : état « envoi en cours » capturable. */
    hold?: Promise<void>;
};

/**
 * Simule `method <API>path` : réponses successives dans l'enveloppe de l'API (`{ success, message, result }`), la
 * dernière se répète. Enregistré après la fixture `page` : prioritaire sur le 401 par défaut.
 */
async function mockApi(page: Page, method: string, path: string, ...replies: Reply[]): Promise<void> {
    let calls = 0;
    await page.route(`${API_ORIGIN}${path}`, async (route) => {
        if (route.request().method() !== method) return route.fallback();
        const reply = replies[Math.min(calls, replies.length - 1)];
        calls += 1;
        if (reply.hold) await reply.hold;
        const status = reply.status ?? 200;
        await route.fulfill({
            status,
            contentType: 'application/json',
            body: JSON.stringify({
                success: status < 400,
                message: reply.message ?? null,
                code: null,
                details: null,
                result: reply.result ?? null
            })
        });
    });
}

/** Porte : la réponse simulée attend `open()`. */
function gate(): { wait: Promise<void>; open: () => void } {
    let open: () => void = () => undefined;
    const wait = new Promise<void>((resolve) => {
        open = resolve;
    });
    return { wait, open };
}

/** Panneau du formulaire (onglets, titre, champs). */
function authPanel(page: Page): Locator {
    return page.locator('.auth-page__panel');
}

/** Ouvre `/auth` et attend le titre du panneau. */
async function openLogin(page: Page): Promise<Locator> {
    await page.goto('/auth');
    const panel = authPanel(page);
    await expect(panel.getByRole('heading', { name: LOGIN_TITLE })).toBeVisible();
    await settle(page);
    return panel;
}

/** Ouvre `/auth` sur l'onglet Inscription. */
async function openRegister(page: Page): Promise<Locator> {
    const panel = await openLogin(page);
    await panel.getByRole('button', { name: 'Inscription' }).click();
    await expect(panel.getByRole('heading', { name: REGISTER_TITLE })).toBeVisible();
    return panel;
}

/** Retire le focus (champ venant d'être rempli) : capture sans halo de saisie. */
async function blur(page: Page): Promise<void> {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

/**
 * Capture le panneau, placé juste sous l'en-tête fixe : premier écran `<name>`, puis `<name>--suite-1`… jusqu'au bas
 * du panneau (ou de la page). La souris est d'abord ramenée en (0, 0).
 */
async function snapPanel(page: Page, name: string): Promise<void> {
    const panel = authPanel(page);
    await page.mouse.move(0, 0);
    for (let index = 0; index < 10; index += 1) {
        const done = await panel.evaluate(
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

/** Saisit un code à 6 chiffres, case par case (la dernière case envoie le code). */
async function fillOtp(scope: Locator, code: string): Promise<void> {
    for (const [index, digit] of [...code].entries()) {
        await scope.getByRole('textbox', { name: `Chiffre ${index + 1} sur 6` }).fill(digit);
    }
}

test.describe('Connexion', () => {
    test('connexion @breakpoints', async ({ page }) => {
        await openLogin(page);
        await snapScrolled(page, 'connexion');
    });

    test('anciens liens /auth/login et /auth/register', async ({ page }) => {
        await page.goto('/auth/login');
        await expect(page).toHaveURL(/\/auth$/);
        await expect(authPanel(page).getByRole('heading', { name: LOGIN_TITLE })).toBeVisible();

        await page.goto('/auth/register');
        await expect(page).toHaveURL(/\/auth$/);
        await expect(authPanel(page).getByRole('heading', { name: REGISTER_TITLE })).toBeVisible();
        await expect(authPanel(page).getByRole('button', { name: 'Inscription' })).toHaveAttribute('aria-selected', 'true');
    });

    test('connexion : erreurs de saisie', async ({ page }) => {
        const panel = await openLogin(page);
        const submit = panel.locator('form').getByRole('button', { name: 'Connexion' });
        const identifier = panel.getByRole('textbox', { name: /Nom d’utilisateur/ });

        await submit.click();
        await expect(panel.getByText('Saisissez votre nom d’utilisateur ou e-mail.')).toBeVisible();
        await snapPanel(page, 'connexion--envoi-vide');

        // Nom d'utilisateur (sans @) : « Nom d'utilisateur » ressort dans le libellé.
        await identifier.fill('sacha');
        await submit.click();
        await expect(panel.getByText('Saisissez votre mot de passe.')).toBeVisible();
        await snapPanel(page, 'connexion--mot-de-passe-manquant');

        // Champ vidé : règle du champ sous la saisie.
        await identifier.fill('');
        await expect(panel.getByText('Champ requis.')).toBeVisible();
        await snapPanel(page, 'connexion--champ-requis');
    });

    test('connexion : saisie, envoi en cours, identifiants refusés', async ({ page }) => {
        const pending = gate();
        await mockApi(page, 'POST', '/api/auth/login', {
            status: 401,
            message: 'Identifiant ou mot de passe incorrect.',
            hold: pending.wait
        });
        const panel = await openLogin(page);
        await panel.getByRole('textbox', { name: /Nom d’utilisateur/ }).fill('sacha@example.ch');
        const password = panel.getByRole('textbox', { name: 'Mot de passe' });
        await password.fill('Banc-2026!');
        await panel.getByRole('button', { name: 'Afficher le mot de passe' }).click();
        await expect(password).toHaveAttribute('type', 'text');
        await expect(panel.getByRole('button', { name: 'Masquer le mot de passe' })).toBeVisible();
        await blur(page);
        await snapPanel(page, 'connexion--rempli-mot-de-passe-affiche');

        const submit = panel.locator('form').getByRole('button', { name: 'Connexion' });
        await submit.click();
        await expect(submit).toBeDisabled();
        await snapPanel(page, 'connexion--envoi-en-cours');

        pending.open();
        await expect(panel.getByText('Identifiant ou mot de passe incorrect.')).toBeVisible();
        await expect(submit).toBeEnabled();
        await snapPanel(page, 'connexion--refus');
    });

    test('connexion : Google (script Google indisponible)', async ({ page }) => {
        // Le script Google (accounts.google.com) est bloqué par le banc : la page affiche son échec de chargement.
        const panel = await openLogin(page);
        await panel.getByRole('button', { name: 'Se connecter avec Google' }).click();
        await expect(panel.getByText('Échec du chargement du script Google')).toBeVisible();
        await snapPanel(page, 'connexion--google-indisponible');
    });

    test('connexion : Infomaniak (attente, échec, finalisation, refus)', async ({ page }) => {
        // La fenêtre Infomaniak s'ouvre hors de la page (popup) : aucune requête vers Infomaniak ne part, l'adresse
        // demandée est seulement relevée (elle porte le `state` que la page attend en retour).
        const authorizeUrls: string[] = [];
        await page.context().route(
            (url) => url.hostname === 'login.infomaniak.com',
            (route) => {
                authorizeUrls.push(route.request().url());
                return route.abort();
            }
        );
        const pending = gate();
        await mockApi(page, 'POST', '/api/auth/infomaniak', {
            status: 401,
            message: "L'email du compte Infomaniak n'est pas vérifié.",
            hold: pending.wait
        });
        const panel = await openLogin(page);
        const button = panel.getByRole('button', { name: 'Se connecter avec Infomaniak' });
        const waiting = panel.getByRole('status').filter({ hasText: 'Finalisez la connexion dans la fenêtre Infomaniak…' });

        /** Clique le bouton et attend que la fenêtre Infomaniak ait demandé sa page ; rend le `state` attendu. */
        async function start(): Promise<string> {
            const asked = authorizeUrls.length;
            await button.click();
            await expect(waiting).toBeVisible();
            await expect.poll(() => authorizeUrls.length).toBe(asked + 1);
            const state = new URL(authorizeUrls[asked]).searchParams.get('state');
            expect(state).toBeTruthy();
            return state ?? '';
        }

        /** Retour de la fenêtre Infomaniak (`/auth/infomaniak/callback` relaie par message). */
        async function relay(message: { state: string; code: string | null; error: string | null }): Promise<void> {
            await page.evaluate(
                (data) => window.postMessage({ type: 'infomaniak-oauth-callback', ...data }, window.location.origin),
                message
            );
        }

        await start();
        await snapPanel(page, 'connexion--infomaniak-attente');

        // Annuler : retour à l'état initial, sans message.
        await waiting.getByRole('button', { name: 'Annuler' }).click();
        await expect(waiting).toBeHidden();
        await expect(button).toBeEnabled();

        // Refus côté Infomaniak (autre erreur qu'un abandon).
        await relay({ state: await start(), code: null, error: 'server_error' });
        await expect(panel.getByText('La connexion Infomaniak a échoué. Réessayez.')).toBeVisible();
        await snapPanel(page, 'connexion--infomaniak-echec');

        // Code reçu : l'API l'échange (réponse retenue), puis refuse le compte.
        await relay({ state: await start(), code: 'code-banc', error: null });
        const overlay = page.locator('.auth-processing-overlay');
        await expect(overlay.getByText('Connexion en cours…')).toBeVisible();
        await expect(overlay.getByText('Finalisation de votre connexion Infomaniak.')).toBeVisible();
        await snapPanel(page, 'connexion--infomaniak-finalisation');

        pending.open();
        await expect(panel.getByText("L'email du compte Infomaniak n'est pas vérifié.")).toBeVisible();
        await expect(overlay.getByText('Connexion en cours…')).toBeHidden();
        await snapPanel(page, 'connexion--infomaniak-refus');
    });

    test('connexion : Infomaniak, fenêtre bloquée', async ({ page }) => {
        // Bloqueur de fenêtres du navigateur : `window.open` ne rend pas de fenêtre.
        await page.addInitScript(() => {
            window.open = () => null;
        });
        const panel = await openLogin(page);
        await panel.getByRole('button', { name: 'Se connecter avec Infomaniak' }).click();
        await expect(panel.getByText('La fenêtre de connexion Infomaniak a été bloquée.', { exact: false })).toBeVisible();
        await snapPanel(page, 'connexion--infomaniak-fenetre-bloquee');
    });
});

test.describe('Connexion — deuxième facteur', () => {
    test('deux étapes : code vide, code refusé, code de récupération, session expirée', async ({ page }) => {
        await mockApi(page, 'POST', '/api/auth/login', { result: { requiresTwoFactor: true, twoFactorToken: 'defi-2fa-banc' } });
        await mockApi(
            page,
            'POST',
            '/api/auth/2fa/verify',
            { status: 401, message: 'Code de vérification invalide.' },
            { status: 401, message: 'Trop de tentatives de vérification 2FA. Réessayez plus tard.' }
        );
        const login = await openLogin(page);
        await login.getByRole('textbox', { name: /Nom d’utilisateur/ }).fill('sacha@example.ch');
        await login.getByRole('textbox', { name: 'Mot de passe' }).fill('Banc-2026!');
        await login.locator('form').getByRole('button', { name: 'Connexion' }).click();

        await expect(page).toHaveURL(/\/auth\/two-step$/);
        const panel = authPanel(page);
        await expect(panel.getByRole('heading', { name: 'Vérification en deux étapes' })).toBeVisible();
        await settle(page);
        await snapScrolled(page, 'deux-etapes');

        const verify = panel.getByRole('button', { name: 'Vérifier' });
        await verify.click();
        await expect(panel.getByText('Saisissez le code à 6 chiffres.')).toBeVisible();
        await snapPanel(page, 'deux-etapes--code-vide');

        await fillOtp(panel, '482913');
        await expect(panel.getByText('Code de vérification invalide.')).toBeVisible();
        await blur(page);
        await snapPanel(page, 'deux-etapes--code-refuse');

        // Le message du code refusé reste affiché en passant au code de récupération (comportement de la page).
        await panel.getByRole('button', { name: 'Utiliser un code de récupération' }).click();
        const recovery = panel.getByRole('textbox', { name: 'Code de récupération' });
        await expect(recovery).toBeVisible();
        await snapPanel(page, 'deux-etapes--code-de-recuperation');

        // Code de récupération vide : la page demande « le code à 6 chiffres ».
        await verify.click();
        await expect(panel.getByText('Saisissez le code à 6 chiffres.')).toBeVisible();
        await snapPanel(page, 'deux-etapes--code-de-recuperation-vide');

        // Trop de tentatives : le défi est abandonné, puis toute nouvelle vérification annonce la session expirée.
        await recovery.fill('K7Q2-M9XD-4TPA');
        await verify.click();
        await expect(panel.getByText('Trop de tentatives de vérification 2FA. Réessayez plus tard.')).toBeVisible();
        await blur(page);
        await snapPanel(page, 'deux-etapes--trop-de-tentatives');

        await verify.click();
        await expect(panel.getByText('Session 2FA expirée. Veuillez vous reconnecter.')).toBeVisible();
        await snapPanel(page, 'deux-etapes--session-expiree');

        await panel.getByRole('button', { name: 'Retour à la connexion' }).click();
        await expect(page).toHaveURL(/\/auth$/);
        await expect(panel.getByRole('heading', { name: LOGIN_TITLE })).toBeVisible();
    });

    test('deux étapes sans défi en cours : retour à la connexion', async ({ page }) => {
        await page.goto('/auth/two-step');
        await expect(page).toHaveURL(/\/auth$/);
        await expect(authPanel(page).getByRole('heading', { name: LOGIN_TITLE })).toBeVisible();
    });
});

test.describe('Inscription', () => {
    test('inscription', async ({ page }) => {
        await openRegister(page);
        await settle(page);
        await snapScrolled(page, 'inscription');
    });

    test('inscription : envoi vide, formats invalides, caractère spécial manquant', async ({ page }) => {
        const panel = await openRegister(page);
        const submit = panel.getByRole('button', { name: 'Créer un compte' });
        const identifier = panel.getByRole('textbox', { name: /Nom d’utilisateur/ });
        const password = panel.getByRole('textbox', { name: 'Mot de passe', exact: true });
        const confirm = panel.getByRole('textbox', { name: 'Confirmation du mot de passe' });

        await submit.click();
        await expect(panel.locator('.kit-alert').filter({ hasText: 'Saisissez un nom d’utilisateur ou un e-mail.' })).toBeVisible();
        await expect(panel.getByText('Vous devez accepter les conditions générales d’utilisation pour créer un compte.')).toBeVisible();
        await snapPanel(page, 'inscription--envoi-vide');

        await identifier.fill('sa');
        await password.fill('court');
        await confirm.fill('autre');
        await blur(page);
        await submit.click();
        await expect(panel.locator('.kit-alert').filter({ hasText: 'Le nom d’utilisateur doit faire 3–30 caractères' })).toBeVisible();
        await expect(panel.getByText('La confirmation ne correspond pas au mot de passe.')).toBeVisible();
        await snapPanel(page, 'inscription--formats-invalides');

        // Sans caractère spécial : les règles des champs passent, l'envoi refuse (le conseil sous le champ l'exige).
        await identifier.fill('sacha@example.ch');
        await password.fill('Banc2026x');
        await confirm.fill('Banc2026x');
        await panel.getByRole('checkbox', { name: /J’accepte les/ }).check();
        await blur(page);
        await submit.click();
        await expect(
            panel
                .locator('.kit-alert')
                .filter({ hasText: 'Le mot de passe doit contenir au moins 8 caractères, une lettre, un chiffre et un caractère spécial.' })
        ).toBeVisible();
        await snapPanel(page, 'inscription--caractere-special-manquant');
    });

    test('inscription : envoi en cours, refus, puis confirmation de l’e-mail', async ({ page }) => {
        const pending = gate();
        await mockApi(
            page,
            'POST',
            '/api/auth/register',
            { status: 400, message: 'Création de compte impossible.', hold: pending.wait },
            { result: { email: 'sacha@example.ch', username: null } }
        );
        await mockApi(page, 'POST', '/api/auth/confirm-email', { result: null });
        await mockApi(page, 'POST', '/api/auth/login', { status: 500, message: 'Une erreur interne est survenue.' });

        const panel = await openRegister(page);
        await panel.getByRole('textbox', { name: /Nom d’utilisateur/ }).fill('sacha@example.ch');
        await panel.getByRole('textbox', { name: 'Mot de passe', exact: true }).fill('Banc-2026!');
        await panel.getByRole('textbox', { name: 'Confirmation du mot de passe' }).fill('Banc-2026!');
        await panel.getByRole('checkbox', { name: /J’accepte les/ }).check();
        await blur(page);
        await snapPanel(page, 'inscription--rempli');

        const submit = panel.getByRole('button', { name: 'Créer un compte' });
        await submit.click();
        await expect(submit).toBeDisabled();
        await snapPanel(page, 'inscription--envoi-en-cours');

        pending.open();
        await expect(panel.getByText('Création de compte impossible.')).toBeVisible();
        await expect(submit).toBeEnabled();
        await snapPanel(page, 'inscription--refus');

        // Compte créé : saisie du code reçu par e-mail (mot de passe gardé en mémoire, pas de champ à remplir).
        await submit.click();
        await expect(page).toHaveURL(/\/auth\/confirm-email$/);
        await expect(panel.getByRole('heading', { name: 'Vérifiez votre e-mail' })).toBeVisible();
        await expect(panel.getByText('Un code à 6 chiffres a été envoyé à sacha@example.ch.', { exact: false })).toBeVisible();
        await expect(panel.getByRole('textbox', { name: 'Mot de passe du compte' })).toHaveCount(0);
        await settle(page);
        await snapScrolled(page, 'inscription--code-de-confirmation');

        // E-mail confirmé mais connexion automatique en échec : seule la reprise de la connexion est proposée.
        await fillOtp(panel, '305718');
        await expect(panel.getByText('Une erreur interne est survenue.')).toBeVisible();
        await expect(panel.getByRole('button', { name: 'Réessayer la connexion' })).toBeVisible();
        await snapPanel(page, 'inscription--connexion-a-reessayer');
    });
});
