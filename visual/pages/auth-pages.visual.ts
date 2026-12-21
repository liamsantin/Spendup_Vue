import type { Locator, Page } from '@playwright/test';
import { expect, settle, snap, snapScrolled, test } from '../support/bench';

/**
 * Pages de connexion hors formulaire principal (src/router/AuthRoutes.ts) : mot de passe oublié et lien de
 * réinitialisation, confirmation d'e-mail, confirmation d'un nouvel e-mail, invitation d'un invité sans compte,
 * retour Infomaniak, page introuvable, maintenance ; plus la page introuvable hors `/auth` (`/inexistant`).
 * Hors démo : l'API (http://localhost:5124) répond 401 par défaut ; les réponses utiles sont simulées ici avec
 * `page.route`, dans l'enveloppe et avec les messages de l'API.
 */

/**
 * Pages non thémées : rendu identique en clair et en sombre (vérifié le 2026-12-15 sur /, /contact, /auth,
 * /auth/maintenance et /inexistant, schéma de couleurs et thème du banc sombres). 1280 sombre est donc sauté ;
 * 320 sombre est gardé, seule capture à 320 px.
 */
test.skip(
    ({ benchTheme, viewport }) => benchTheme === 'dark' && (viewport?.width ?? 0) >= 1280,
    'Pages non thémées : 1280 sombre identique à 1280 clair.'
);

const API_ORIGIN = 'http://localhost:5124';
/** Hauteur de l'en-tête fixe du site public, repris par les pages de connexion (`Header.vue`). */
const HEADER_HEIGHT = 80;
const FORGOT_TITLE = 'Mot de passe oublié ?';

type Reply = {
    status?: number;
    message?: string | null;
    result?: unknown;
    /** La réponse attend cette promesse : état « chargement » ou « envoi en cours » capturable. */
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

/** Panneau du formulaire (titre, champs). */
function authPanel(page: Page): Locator {
    return page.locator('.auth-page__panel');
}

/** Ouvre une page de connexion et attend le titre de son panneau. */
async function openAuth(page: Page, path: string, title: string): Promise<Locator> {
    await page.goto(path);
    const panel = authPanel(page);
    await expect(panel.getByRole('heading', { name: title })).toBeVisible();
    await settle(page);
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

/** Session ouverte (jetons Bearer de l'onglet), valable au-delà de l'heure figée du banc. */
async function signIn(page: Page): Promise<void> {
    await page.addInitScript(() => {
        sessionStorage.setItem('spendup_access_token', 'jeton-acces-banc');
        sessionStorage.setItem('spendup_refresh_token', 'jeton-renouvellement-banc');
        sessionStorage.setItem('spendup_access_expires_at', '2026-12-16T09:00:00.000Z');
    });
}

/** Paramètres du Coffre renvoyés pour le jeton : compte sans Coffre. */
const NO_VAULT = {
    exists: false,
    hasRecovery: false,
    kdf: null,
    iterations: null,
    memoryKiB: null,
    parallelism: null,
    salt: null,
    recoverySalt: null,
    dekWrappedRecovery: null
};

/**
 * Ouvre le formulaire de nouveau mot de passe (`ResetPasswordForm.vue`), paramètres du Coffre simulés.
 * Bug de l'application (rapport) : le formulaire efface le jeton de l'adresse et la page revient alors au
 * formulaire « mot de passe oublié ». Sans toucher l'application, le banc garde le jeton dans la barre d'adresse :
 * `history.replaceState` remet le fragment `#token=` quand il vise `/auth/reset-password` sans fragment. La page,
 * qui relit `window.location.hash`, garde le formulaire, comme le ferait l'application corrigée.
 */
async function openResetForm(page: Page, vault: typeof NO_VAULT): Promise<Locator> {
    await mockApi(page, 'POST', '/api/auth/reset-password/vault', { result: vault });
    await page.addInitScript((hash) => {
        const replaceState = History.prototype.replaceState;
        History.prototype.replaceState = function (data: unknown, unused: string, url?: string | URL | null) {
            if (url != null) {
                const target = new URL(String(url), window.location.href);
                if (target.pathname === '/auth/reset-password' && !target.hash) {
                    target.hash = hash;
                    return replaceState.call(this, data, unused, target.href);
                }
            }
            return replaceState.call(this, data, unused, url);
        };
    }, RESET_HASH);
    await page.goto(`/auth/reset-password${RESET_HASH}`);
    const panel = authPanel(page);
    await expect(panel.getByRole('heading', { name: 'Réinitialiser le mot de passe' })).toBeVisible();
    await expect(panel.getByRole('textbox', { name: 'Nouveau mot de passe' })).toBeVisible();
    // Paramètres du Coffre lus : le bouton n'attend plus que les règles du formulaire.
    await expect(panel.getByRole('button', { name: 'Réinitialiser' })).toBeVisible();
    if (!vault.exists) await expect(panel.getByRole('button', { name: 'Réinitialiser' })).toBeEnabled();
    await settle(page);
    return panel;
}

const RESET_HASH = '#token=jeton-reinitialisation-banc';

test.describe('Mot de passe oublié', () => {
    test('mot de passe oublié', async ({ page }) => {
        await openAuth(page, '/auth/forgot-password', FORGOT_TITLE);
        await snapScrolled(page, 'mot-de-passe-oublie');
    });

    test('mot de passe oublié : adresse invalide, envoi en cours, refus, lien envoyé', async ({ page }) => {
        const pending = gate();
        await mockApi(
            page,
            'POST',
            '/api/auth/forgot-password',
            { status: 400, message: "Trop d'emails de réinitialisation de mot de passe envoyés. Réessayez plus tard.", hold: pending.wait },
            { result: null }
        );
        const panel = await openAuth(page, '/auth/forgot-password', FORGOT_TITLE);
        const email = panel.getByRole('textbox', { name: 'Adresse e-mail' });
        const submit = panel.getByRole('button', { name: 'Envoyer le lien' });

        await email.fill('sacha@');
        await expect(panel.getByText('Adresse e-mail invalide.')).toBeVisible();
        await expect(submit).toBeDisabled();
        await blur(page);
        await snapPanel(page, 'mot-de-passe-oublie--adresse-invalide');

        await email.fill('');
        await expect(panel.getByText('Champ requis.')).toBeVisible();
        await blur(page);
        await snapPanel(page, 'mot-de-passe-oublie--champ-requis');

        await email.fill('sacha@example.ch');
        await expect(submit).toBeEnabled();
        await submit.click();
        await expect(submit).toBeDisabled();
        await snapPanel(page, 'mot-de-passe-oublie--envoi-en-cours');

        pending.open();
        await expect(panel.getByText("Trop d'emails de réinitialisation de mot de passe envoyés. Réessayez plus tard.")).toBeVisible();
        await snapPanel(page, 'mot-de-passe-oublie--refus');

        await submit.click();
        await expect(
            panel.getByText('Si un compte avec e-mail vérifié existe, vous recevrez bientôt un lien de réinitialisation.')
        ).toBeVisible();
        await snapPanel(page, 'mot-de-passe-oublie--lien-envoye');
    });

    test('réinitialisation : lien avec jeton (formulaire « mot de passe oublié » affiché)', async ({ page }) => {
        // Bug de l'application (rapport) : le formulaire de réinitialisation lit le jeton puis l'efface de l'adresse ;
        // la page, qui choisit son formulaire d'après l'adresse, revient alors au formulaire « mot de passe oublié ».
        await mockApi(page, 'POST', '/api/auth/reset-password/vault', {
            result: { exists: false, hasRecovery: false }
        });
        await page.goto('/auth/reset-password#token=jeton-reinitialisation-banc');
        await expect(page).toHaveURL(/\/auth\/reset-password$/);
        const panel = authPanel(page);
        await expect(panel.getByRole('heading', { name: FORGOT_TITLE })).toBeVisible();
        await expect(panel.getByRole('textbox', { name: 'Nouveau mot de passe' })).toHaveCount(0);
        await settle(page);
        await snapPanel(page, 'reinitialisation--lien-avec-jeton');

        // Lien sans jeton : même formulaire.
        await page.goto('/auth/reset-password');
        await expect(panel.getByRole('heading', { name: FORGOT_TITLE })).toBeVisible();
    });

    test('réinitialisation : nouveau mot de passe, vide, erreurs, envoi en cours, refus, mot de passe changé', async ({ page }) => {
        const pending = gate();
        await mockApi(
            page,
            'POST',
            '/api/auth/reset-password',
            { status: 400, message: 'Jeton de réinitialisation invalide ou expiré.', hold: pending.wait },
            { result: null }
        );
        const panel = await openResetForm(page, NO_VAULT);
        await snapPanel(page, 'reinitialisation--formulaire');

        const password = panel.getByRole('textbox', { name: 'Nouveau mot de passe' });
        const confirm = panel.getByRole('textbox', { name: 'Confirmer le mot de passe' });
        const submit = panel.getByRole('button', { name: 'Réinitialiser' });

        await password.fill('sacha');
        await confirm.fill('sacha2026');
        await expect(panel.getByText('Au moins 8 caractères.')).toBeVisible();
        await expect(panel.getByText('Les mots de passe ne correspondent pas.')).toBeVisible();
        await blur(page);
        await snapPanel(page, 'reinitialisation--longueur-et-confirmation');

        await password.fill('');
        await confirm.fill('');
        await expect(panel.getByText('Champ requis.')).toHaveCount(2);
        await blur(page);
        await snapPanel(page, 'reinitialisation--champs-requis');

        await password.fill('motdepasse');
        await expect(panel.getByText('Au moins un chiffre.')).toBeVisible();
        await password.fill('12345678');
        await expect(panel.getByText('Au moins une lettre.')).toBeVisible();
        await blur(page);
        await snapPanel(page, 'reinitialisation--lettre-manquante');

        await password.fill('Sacha-2026');
        await confirm.fill('Sacha-2026');
        await blur(page);
        await submit.click();
        await expect(submit).toBeDisabled();
        await snapPanel(page, 'reinitialisation--envoi-en-cours');

        pending.open();
        await expect(panel.getByText('Jeton de réinitialisation invalide ou expiré.')).toBeVisible();
        await snapPanel(page, 'reinitialisation--refus');

        // Réussite : retour à la connexion avec l'avis « mot de passe mis à jour ».
        await submit.click();
        await expect(page).toHaveURL(/\/auth$/);
        await expect(panel.getByRole('heading', { name: 'Réinitialiser le mot de passe' })).toHaveCount(0);
        await settle(page);
        await snapPanel(page, 'reinitialisation--mot-de-passe-change');
    });

    test('réinitialisation : Coffre sans code de récupération', async ({ page }) => {
        const panel = await openResetForm(page, { ...NO_VAULT, exists: true });
        await expect(panel.locator('[data-test="reset-vault-warning"]')).toBeVisible();
        await expect(panel.getByRole('button', { name: 'Réinitialiser' })).toBeDisabled();
        await snapPanel(page, 'reinitialisation--coffre-sans-code');

        await panel.getByText('Je comprends que les champs du Coffre seront perdus.').click();
        await expect(panel.getByRole('button', { name: 'Réinitialiser' })).toBeEnabled();
        await blur(page);
        await snapPanel(page, 'reinitialisation--coffre-sans-code--perte-acceptee');
    });

    test('réinitialisation : Coffre avec code de récupération, code saisi, code invalide', async ({ page }) => {
        const panel = await openResetForm(page, { ...NO_VAULT, exists: true, hasRecovery: true });
        await expect(panel.locator('[data-test="reset-vault-recovery"]')).toBeVisible();
        await expect(panel.locator('[data-test="reset-vault-warning"]')).toBeVisible();
        await snapPanel(page, 'reinitialisation--coffre-avec-code');

        await panel.getByRole('textbox', { name: 'Nouveau mot de passe' }).fill('Sacha-2026');
        await panel.getByRole('textbox', { name: 'Confirmer le mot de passe' }).fill('Sacha-2026');
        await panel.getByRole('textbox', { name: 'Code de récupération du Coffre (facultatif)' }).fill('abcd-efgh');
        // Code saisi : plus d'avertissement ni de case à cocher.
        await expect(panel.locator('[data-test="reset-vault-warning"]')).toHaveCount(0);
        await blur(page);
        await snapPanel(page, 'reinitialisation--coffre-avec-code--code-saisi');

        await panel.getByRole('button', { name: 'Réinitialiser' }).click();
        await expect(panel.getByText('Le code doit comporter 32 caractères (8 groupes de 4).')).toBeVisible();
        await blur(page);
        await snapPanel(page, 'reinitialisation--coffre-avec-code--code-invalide');
    });
});

test.describe('Confirmation de l’e-mail', () => {
    test('confirmation de l’e-mail sans adresse', async ({ page }) => {
        const panel = await openAuth(page, '/auth/confirm-email', 'Vérifiez votre e-mail');
        await expect(panel.getByText('Aucun e-mail d’inscription trouvé. Reprenez l’inscription ou connectez-vous.')).toBeVisible();
        await snapScrolled(page, 'confirmation-email--sans-adresse');
    });

    test('confirmation de l’e-mail depuis le lien : code vide, code renvoyé, mot de passe manquant, code refusé', async ({ page }) => {
        await mockApi(page, 'POST', '/api/auth/resend-verification', { result: null });
        await mockApi(page, 'POST', '/api/auth/confirm-email', { status: 401, message: 'Code de vérification invalide ou expiré.' });
        const panel = await openAuth(page, '/auth/confirm-email?email=sacha%40example.ch', 'Vérifiez votre e-mail');
        await expect(panel.getByRole('textbox', { name: 'Mot de passe du compte' })).toBeVisible();
        await snapScrolled(page, 'confirmation-email');

        const confirm = panel.getByRole('button', { name: 'Confirmer l’e-mail' });
        await confirm.click();
        await expect(panel.getByText('Saisissez le code à 6 chiffres.')).toBeVisible();
        await snapPanel(page, 'confirmation-email--code-vide');

        await panel.getByRole('button', { name: 'Renvoyer le code' }).click();
        await expect(panel.getByText('Si un compte existe pour cet e-mail, un nouveau code a été envoyé.')).toBeVisible();
        await snapPanel(page, 'confirmation-email--code-renvoye');

        await fillOtp(panel, '305718');
        await expect(panel.getByText('Saisissez le mot de passe du compte.')).toBeVisible();
        await blur(page);
        await snapPanel(page, 'confirmation-email--mot-de-passe-manquant');

        await panel.getByRole('textbox', { name: 'Mot de passe du compte' }).fill('Banc-2026!');
        await confirm.click();
        await expect(panel.getByText('Code de vérification invalide ou expiré.')).toBeVisible();
        await blur(page);
        await snapPanel(page, 'confirmation-email--code-refuse');
    });
});

test.describe('Confirmation du nouvel e-mail', () => {
    test('nouvel e-mail : code vide, reconnexion requise, code refusé, e-mail confirmé', async ({ page }) => {
        await mockApi(
            page,
            'POST',
            '/api/auth/email/confirm-change',
            { status: 401, message: 'Code de vérification invalide ou expiré.' },
            { result: null }
        );
        const panel = await openAuth(page, '/auth/confirm-email-change', 'Confirmer le nouvel e-mail');
        await snapScrolled(page, 'changement-email');

        const confirm = panel.getByRole('button', { name: 'Confirmer', exact: true });
        await confirm.click();
        await expect(panel.getByText('Saisissez le code à 6 chiffres.')).toBeVisible();
        await snapPanel(page, 'changement-email--code-vide');

        await panel.getByRole('button', { name: 'Renvoyer le code' }).click();
        await expect(panel.getByText('Reconnectez-vous pour renvoyer un code.')).toBeVisible();
        await snapPanel(page, 'changement-email--reconnexion-requise');

        await panel.getByRole('textbox', { name: 'Nouvel e-mail' }).fill('sacha.nouveau@example.ch');
        await fillOtp(panel, '730264');
        await expect(panel.getByText('Code de vérification invalide ou expiré.')).toBeVisible();
        await blur(page);
        await snapPanel(page, 'changement-email--code-refuse');

        // Code accepté : la session est fermée, la connexion annonce l'e-mail mis à jour.
        await confirm.click();
        await expect(page).toHaveURL(/\/auth$/);
        await expect(panel.getByRole('heading', { name: 'Bon retour' })).toBeVisible();
        await expect(panel.getByText('E-mail mis à jour. Veuillez vous reconnecter.')).toBeVisible();
        await settle(page);
        await snapPanel(page, 'changement-email--confirme');
    });

    test('nouvel e-mail, session ouverte : renvoi du code avec le mot de passe', async ({ page }) => {
        await signIn(page);
        await mockApi(page, 'POST', '/api/auth/email/change', { result: null });
        await mockApi(page, 'GET', '/api/auth/me', {
            result: {
                userPublicId: 'BANC001',
                email: 'sacha@example.ch',
                username: 'sacha',
                firstName: 'Sacha',
                name: 'Banc',
                emailVerified: true,
                twoFactorEnabled: false,
                pendingEmail: 'sacha.nouveau@example.ch',
                phone: null,
                birthDate: null,
                street: null,
                streetNumber: null,
                countryId: null,
                canton: null,
                profilePicture: null,
                hasPassword: true,
                hasGoogle: false,
                hasInfomaniak: false
            }
        });
        const panel = await openAuth(page, '/auth/confirm-email-change?email=sacha.nouveau%40example.ch', 'Confirmer le nouvel e-mail');
        await expect(panel.getByRole('link', { name: 'Retour à l’application' })).toBeVisible();
        await snapScrolled(page, 'changement-email--session-ouverte');

        await panel.getByRole('button', { name: 'Renvoyer le code' }).click();
        const send = panel.getByRole('button', { name: 'Envoyer un nouveau code' });
        await expect(send).toBeVisible();
        await snapPanel(page, 'changement-email--renvoi');

        await send.click();
        await expect(panel.getByText('Saisissez votre mot de passe pour renvoyer le code.')).toBeVisible();
        await snapPanel(page, 'changement-email--renvoi-mot-de-passe-manquant');

        await panel.getByRole('textbox', { name: 'Mot de passe actuel' }).fill('Banc-2026!');
        await send.click();
        await expect(panel.getByText('Un nouveau code a été envoyé à votre adresse.')).toBeVisible();
        await expect(send).toBeHidden();
        await snapPanel(page, 'changement-email--code-renvoye');
    });
});

test.describe('Invitation d’un invité sans compte', () => {
    const TOKEN = 'jeton-invitation-banc';
    const INVITATION_PATH = `/api/calendar/guest-invitations/${TOKEN}`;
    /** Invitation au format de l'API : soirée du 19 décembre 2026 (heure de Zurich), sondage de trois créneaux. */
    const invitation = {
        eventTitle: 'Apéro de fin d’année',
        organizerName: 'Marc Dubois',
        isFullDay: false,
        startUtc: '2026-12-19T17:30:00Z',
        endUtc: '2026-12-19T20:00:00Z',
        startDate: null,
        endDate: null,
        timezone: 'Europe/Zurich',
        location: 'Café du Commerce, Lausanne',
        isRecurring: true,
        status: 'invite',
        isCanceled: false,
        pollOptions: [
            {
                publicId: 'OPT001',
                startUtc: '2026-12-18T17:30:00Z',
                endUtc: '2026-12-18T20:00:00Z',
                startDate: null,
                endDate: null,
                myAnswer: null
            },
            {
                publicId: 'OPT002',
                startUtc: '2026-12-19T17:30:00Z',
                endUtc: '2026-12-19T20:00:00Z',
                startDate: null,
                endDate: null,
                myAnswer: null
            },
            {
                publicId: 'OPT003',
                startUtc: '2026-12-22T17:30:00Z',
                endUtc: '2026-12-22T20:00:00Z',
                startDate: null,
                endDate: null,
                myAnswer: null
            }
        ]
    };

    test('invitation : lien incomplet', async ({ page }) => {
        const panel = await openAuth(page, '/auth/calendar-invitation', 'Invitation');
        await expect(panel.getByText('Lien d’invitation incomplet. Ouvrez à nouveau le lien reçu par e-mail.')).toBeVisible();
        await snapScrolled(page, 'invitation--lien-incomplet');
    });

    test('invitation : chargement, réponse enregistrée, sondage de dates', async ({ page }) => {
        const pending = gate();
        await mockApi(page, 'GET', INVITATION_PATH, { result: invitation, hold: pending.wait });
        await mockApi(page, 'PUT', `${INVITATION_PATH}/response`, { result: { ...invitation, status: 'accepte' } });
        await mockApi(page, 'PUT', `${INVITATION_PATH}/poll`, {
            result: {
                ...invitation,
                status: 'accepte',
                pollOptions: invitation.pollOptions.map((option, index) => ({ ...option, myAnswer: index === 0 ? 'oui' : null }))
            }
        });

        // Chargement capturable : `settle` attend le premier repos du réseau du document, jamais atteint si la lecture
        // de l'invitation (retenue) part au chargement. La page est donc ouverte par une navigation interne (popstate),
        // une fois une autre page de connexion chargée et posée.
        await page.goto('/auth/404');
        await expect(page.getByRole('heading', { level: 1, name: 'Oups !' })).toBeVisible();
        await settle(page);
        await page.evaluate((url) => {
            window.history.pushState(null, '', url);
            window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
        }, `/auth/calendar-invitation#token=${TOKEN}`);
        const panel = authPanel(page);
        await expect(panel.getByRole('heading', { name: 'Invitation' })).toBeVisible();
        await expect(panel.locator('.su-loading')).toBeVisible();
        // Le jeton est retiré de l'adresse dès la lecture.
        await expect(page).toHaveURL(/\/auth\/calendar-invitation$/);
        await snapPanel(page, 'invitation--chargement');

        pending.open();
        const details = panel.locator('[data-test="guest-invitation"]');
        await expect(details.getByRole('heading', { name: 'Apéro de fin d’année' })).toBeVisible();
        await expect(panel.locator('.su-loading')).toBeHidden();
        await settle(page);
        await snapScrolled(page, 'invitation');

        await details.getByRole('button', { name: 'Accepter' }).click();
        await expect(details.getByText('Réponse enregistrée. L’organisateur est prévenu.')).toBeVisible();
        await expect(details.getByRole('button', { name: 'Accepter' })).toHaveAttribute('aria-pressed', 'true');
        await snapPanel(page, 'invitation--reponse-enregistree');

        const firstOption = details.locator('[data-test="guest-poll-option"]').first();
        await firstOption.getByRole('button', { name: 'Oui' }).click();
        await expect(firstOption.getByRole('button', { name: 'Oui' })).toHaveAttribute('aria-pressed', 'true');
        await snapPanel(page, 'invitation--sondage-repondu');
    });

    test('invitation : événement annulé (journée entière)', async ({ page }) => {
        await mockApi(page, 'GET', INVITATION_PATH, {
            result: {
                ...invitation,
                eventTitle: 'Week-end au Tessin',
                isFullDay: true,
                startUtc: null,
                endUtc: null,
                startDate: '2027-01-15',
                endDate: '2027-01-17',
                location: null,
                isRecurring: false,
                isCanceled: true,
                pollOptions: []
            }
        });
        await page.goto(`/auth/calendar-invitation#token=${TOKEN}`);
        const panel = authPanel(page);
        await expect(panel.getByText('Cet événement a été annulé.')).toBeVisible();
        await settle(page);
        await snapPanel(page, 'invitation--annulee');
    });

    test('invitation : lien expiré (introuvable)', async ({ page }) => {
        await mockApi(page, 'GET', INVITATION_PATH, { status: 404, message: 'Invitation introuvable.' });
        await page.goto(`/auth/calendar-invitation#token=${TOKEN}`);
        const panel = authPanel(page);
        await expect(panel.getByText('Invitation introuvable.')).toBeVisible();
        await settle(page);
        await snapPanel(page, 'invitation--introuvable');
    });
});

test.describe('Pages techniques', () => {
    test('retour de la fenêtre Infomaniak', async ({ page }) => {
        // Page ouverte d'abord ailleurs : la fenêtre de retour tente de se fermer (`window.close()`), ce que le
        // navigateur n'accepte que pour un onglet sans historique.
        await page.goto('/auth/404');
        await expect(page.getByRole('heading', { level: 1, name: 'Oups !' })).toBeVisible();
        await page.goto('/auth/infomaniak/callback?code=code-banc&state=etat-banc');
        await expect(page.getByText('Connexion transmise. Vous pouvez fermer cette fenêtre.')).toBeVisible();
        // Le code est retiré de l'adresse.
        await expect(page).toHaveURL(/\/auth\/infomaniak\/callback$/);
        await settle(page);
        await snap(page, 'infomaniak-retour');
    });

    test('page introuvable (/auth/404)', async ({ page }) => {
        await page.goto('/auth/404');
        await expect(page.getByRole('heading', { level: 1, name: 'Oups !' })).toBeVisible();
        await expect(page.getByText('La page que vous recherchez est introuvable.')).toBeVisible();
        await settle(page);
        await snap(page, 'page-introuvable');
    });

    test('page introuvable hors application (/inexistant)', async ({ page }) => {
        await page.goto('/inexistant');
        await expect(page.getByRole('heading', { level: 1, name: 'Oups !' })).toBeVisible();
        await expect(page.getByText('La page que vous recherchez est introuvable.')).toBeVisible();
        await settle(page);
        await snap(page, 'page-inexistante');
    });

    test('maintenance', async ({ page }) => {
        await page.goto('/auth/maintenance');
        await expect(page.getByRole('heading', { level: 1, name: 'Oups !' })).toBeVisible();
        await expect(page.getByText('Le site est en maintenance. Revenez un peu plus tard.')).toBeVisible();
        await settle(page);
        await snap(page, 'maintenance');
    });

    test('maintenance, session ouverte (réessayer)', async ({ page }) => {
        await signIn(page);
        await page.goto('/auth/maintenance');
        await expect(page.getByRole('heading', { level: 1, name: 'Oups !' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Réessayer' })).toBeVisible();
        await settle(page);
        await snap(page, 'maintenance--session-ouverte');
    });
});
