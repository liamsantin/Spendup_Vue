import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, settle, snap, test } from '../support/bench';

/**
 * Banc visuel — zone « parametres » : profil, préférences, calendrier, notifications, confidentialité, sécurité
 * (accès techniques, transparence) et abonnement, avec les fenêtres globales qu'ils ouvrent (confirmation
 * d'identité, sélecteur de plan, Coffre). Pages verrouillées dans la démo (sauf préférences et calendrier),
 * ouvertes par le banc. Réponses simulées : `src/features/demo/visual-bench/routes/parametres.ts`.
 * Voir docs/runbooks/visual-bench.md.
 *
 * Écarts aux aides partagées, signalés au rapport de la phase 0 :
 * - captures après le retour au repos des rails perfect-scrollbar (visibles une seconde après chaque défilement,
 *   sur une minuterie) : `shot` et `snapScreens` (reprise de `snapScrolled`, mêmes noms d'écrans) attendent ce repos ;
 * - calendrier d'un champ date ouvert au clavier (Flèche bas), comme les zones accueil et finances.
 */

/* ───────────────────────────── Aides ───────────────────────────── */

function main(page: Page): Locator {
    return page.getByRole('main');
}

/** Attend que perfect-scrollbar ait retiré son état « en défilement » (rail visible une seconde). */
async function railsAtRest(page: Page): Promise<void> {
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(page.locator('.ps--scrolling-x, .ps--scrolling-y')).toHaveCount(0);
}

/** `snap` une fois les rails au repos. */
async function shot(page: Page, name: string): Promise<void> {
    await railsAtRest(page);
    await snap(page, name);
}

/** Éloigne la souris (aucun survol hérité du dernier clic). */
async function moveMouseAway(page: Page): Promise<void> {
    await page.mouse.move(0, 0);
}

const SCROLLER = 'data-parametres-scroller';

/**
 * Comme `snapScrolled` (mêmes écrans, mêmes noms `<name>`, `<name>--defile-N`, ARIA et axe sur le premier) :
 * souris écartée, défile `container` ou le conteneur qui défile ayant la plus grande surface visible (sous 960 px,
 * le rail de navigation fermé, hors écran, défile aussi), attend après chaque défilement le repos des rails.
 */
async function snapScreens(page: Page, name: string, container?: Locator): Promise<void> {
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
            await railsAtRest(page);
            await snap(page, index === 0 ? name : `${name}--defile-${index}`, { aria: index === 0 });
            const done = await scroller.evaluate((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
            if (done) break;
        }
    } finally {
        await scroller.evaluate((el, attribute) => {
            el.scrollTop = 0;
            el.removeAttribute(attribute);
        }, SCROLLER);
        await railsAtRest(page);
    }
    expect.soft(screens, `écrans de ${name}`).toBeGreaterThan(0);
}

/** Modale (AppModalBase) capturée écran par écran quand son corps défile, sinon l'écran visible. */
async function snapDialog(page: Page, dialog: Locator, name: string): Promise<void> {
    await expect(dialog).toBeVisible();
    await snapScreens(page, name, dialog.locator('.app-modal-base__body').first());
}

/** Amène un élément au milieu de l'écran (défilement de ses conteneurs) pour une capture de l'écran visible. */
async function center(page: Page, locator: Locator): Promise<void> {
    await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
    await railsAtRest(page);
}

/** Liste déroulante (AppSelect) par son libellé ; `index` quand plusieurs champs portent le même. */
function combo(scope: Locator, label: string, index = 0): Locator {
    return scope.getByRole('combobox', { name: label, exact: true }).nth(index);
}

/** Ouvre une liste déroulante (AppSelect) et renvoie sa liste d'options (`aria-controls`). */
async function openSelect(page: Page, combobox: Locator): Promise<Locator> {
    await combobox.click();
    await expect(combobox).toHaveAttribute('aria-expanded', 'true');
    const listbox = page.locator(`[id="${await combobox.getAttribute('aria-controls')}"]`);
    await expect(listbox).toBeVisible();
    return listbox;
}

/** Ouvre une liste déroulante, capture, puis la referme (Échap). */
async function snapSelect(page: Page, combobox: Locator, name: string): Promise<void> {
    await openSelect(page, combobox);
    await shot(page, name);
    await page.keyboard.press('Escape');
    await expect(combobox).toHaveAttribute('aria-expanded', 'false');
}

/** Choisit une option (nom exact, ou rang) d'une liste déroulante. */
async function choose(page: Page, combobox: Locator, option: string | number): Promise<void> {
    const listbox = await openSelect(page, combobox);
    const options = listbox.getByRole('option');
    await (typeof option === 'number' ? options.nth(option) : listbox.getByRole('option', { name: option, exact: true })).click();
    await expect(combobox).toHaveAttribute('aria-expanded', 'false');
}

/** Liste à choix multiple (v-select) : ouverte au clic, capturée, refermée (Échap). */
async function snapMultiSelect(page: Page, field: Locator, name: string): Promise<void> {
    await field.click();
    await expect(page.getByRole('option').first()).toBeVisible();
    await shot(page, name);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('option')).toHaveCount(0);
}

/** Ouvre le calendrier d'un champ date au clavier (Flèche bas : le clic n'atteint pas l'activateur sous l'horloge figée). */
async function snapDatePicker(page: Page, field: Locator, name: string): Promise<void> {
    await field.focus();
    await page.keyboard.press('ArrowDown');
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(`[id="${await field.getAttribute('aria-controls')}"]`)).toBeVisible();
    await shot(page, name);
    await page.keyboard.press('Escape');
    await expect(field).toHaveAttribute('aria-expanded', 'false');
}

/** Attend le chargement et l'affichage des images (v-img) d'un bloc. */
async function imagesShown(scope: Locator, count: number): Promise<void> {
    const images = scope.locator('img');
    await expect(images).toHaveCount(count);
    await expect
        .poll(() =>
            images.evaluateAll((list) =>
                list.every((img) => {
                    const image = img as HTMLImageElement;
                    return image.complete && image.naturalWidth > 0 && getComputedStyle(image).display !== 'none';
                })
            )
        )
        .toBe(true);
}

/** Ferme une modale par un bouton de son pied (« Annuler » par défaut). */
async function closeDialog(dialog: Locator, button = 'Annuler'): Promise<void> {
    await dialog.getByRole('button', { name: button, exact: true }).click();
    await expect(dialog).toBeHidden();
}

/** Bouton de la barre d'actions de la page (« Annuler », « Enregistrer »). */
function pageAction(page: Page, label: string): Locator {
    return main(page).getByRole('button', { name: label, exact: true }).filter({ visible: true }).first();
}

/** Section de réglages repérée par son titre de niveau 2 (la plus profonde). */
function settingsSection(page: Page, title: string): Locator {
    return main(page)
        .locator('section')
        .filter({ has: page.getByRole('heading', { name: title, level: 2, exact: true }) })
        .last();
}

/** Alerte de la page dont le texte contient `text`. */
function pageAlert(page: Page, text: string): Locator {
    return main(page).getByRole('alert').filter({ hasText: text });
}

/* ───────────────────────────── Ouverture des pages ───────────────────────────── */

/** Profil : `GET /api/auth/me` bloqué en démo (alerte), identité de Sacha conservée. */
async function openAccount(page: Page, path = '/parametres/compte'): Promise<void> {
    await openDemo(page, path, 'Profil');
    await expect(pageAlert(page, 'GET /api/auth/me')).toBeVisible();
    await expect(main(page).getByRole('textbox', { name: 'Prénom' })).toHaveValue('Sacha');
    await settle(page);
}

async function openPreferences(page: Page): Promise<void> {
    await openDemo(page, '/parametres/preferences', 'Préférences');
    await expect(combo(main(page), 'Langue')).toHaveValue('Français (Suisse)');
    await expect(main(page).getByRole('checkbox', { name: 'Patrimoine' })).toBeVisible();
    await settle(page);
}

/** Calendrier : chaque section charge ses données ; on attend la dernière de chacune. */
async function openCalendarSettings(page: Page): Promise<void> {
    await openDemo(page, '/parametres/calendrier', 'Calendrier');
    const content = main(page);
    await expect(combo(content, 'Vue par défaut')).toHaveValue('Mois');
    await expect(combo(content, 'Profil de départ')).toBeVisible();
    await expect(content.getByRole('heading', { name: 'Calendriers Famille', level: 3 })).toBeVisible();
    await expect(content.getByText('Aucun flux actif.')).toBeVisible();
    await expect(content.getByText('Aucun abonnement.')).toBeVisible();
    await expect(combo(content, 'Calendrier cible')).toHaveValue('Personnel');
    await expect(content.getByText('Aucun élément masqué.')).toBeVisible();
    await settle(page);
}

async function openNotifications(page: Page): Promise<void> {
    await openDemo(page, '/parametres/notifications', 'Notifications');
    await expect(combo(main(page), 'Fréquence du résumé')).toHaveValue('Désactivé');
    await settle(page);
}

async function openPrivacy(page: Page): Promise<void> {
    await openDemo(page, '/parametres/confidentialite', 'Confidentialité');
    await expect(combo(main(page), 'Visibilité du profil')).toHaveValue('Amis');
    await expect(main(page).getByRole('button', { name: 'Télécharger mes données' })).toBeVisible();
    await settle(page);
}

/** Sécurité : appareils et code d'assistance bloqués en démo (alertes), Coffre absent. */
async function openSecurity(page: Page): Promise<void> {
    await openDemo(page, '/parametres/securite', 'Sécurité');
    await expect(pageAlert(page, 'GET /api/auth/devices')).toBeVisible();
    await expect(pageAlert(page, 'GET /api/auth/security/support-code')).toBeVisible();
    await expect(main(page).getByRole('button', { name: 'Définir une phrase de Coffre' })).toBeVisible();
    await settle(page);
}

async function openSubscription(page: Page): Promise<void> {
    await openDemo(page, '/parametres/abonnement', 'Abonnement');
    await expect(main(page).getByText('15 janvier 2026')).toBeVisible();
    await settle(page);
}

/* ───────────────────────────── Profil ───────────────────────────── */

test.describe('Paramètres — profil', () => {
    test('page, ouverte par /parametres @breakpoints', async ({ page }) => {
        await openAccount(page, '/parametres');
        await expect(page).toHaveURL(/\/demo\/parametres\/compte$/);
        await snapScreens(page, 'compte');
    });

    test('date de naissance, pays, photo refusée et modifications', async ({ page }) => {
        await openAccount(page);
        const content = main(page);
        await snapDatePicker(page, content.getByRole('combobox', { name: 'Date de naissance' }), 'compte--date-naissance');

        // Pays : liste vide en démo (GET /api/countries servi vide) ; le canton n'apparaît qu'avec la Suisse.
        const country = content.getByRole('combobox', { name: 'Pays', exact: true });
        await country.click();
        await expect(page.getByText('Aucun pays disponible')).toBeVisible();
        await shot(page, 'compte--pays');
        await page.keyboard.press('Escape');
        await expect(page.getByText('Aucun pays disponible')).toBeHidden();

        // Téléversement d'un fichier qui n'est pas une image : refusé avant tout envoi.
        await content
            .locator('input[type="file"]')
            .setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') });
        await expect(pageAlert(page, 'Formats autorisés')).toBeVisible();
        await center(page, content.getByRole('heading', { name: 'Photo de profil', level: 2 }));
        await shot(page, 'compte--photo-refusee');

        await content.getByRole('textbox', { name: 'Téléphone' }).fill('+41 79 123 45 67');
        await expect(pageAction(page, 'Enregistrer')).toBeEnabled();
        await center(page, content.getByRole('textbox', { name: 'Téléphone' }));
        await shot(page, 'compte--modifie');

        await pageAction(page, 'Enregistrer').click();
        const save = page.getByRole('dialog', { name: 'Enregistrer les modifications ?' });
        await expect(save).toBeVisible();
        await shot(page, 'compte--confirmation-enregistrement');
        await closeDialog(save, 'Retour');

        await pageAction(page, 'Annuler').click();
        const cancel = page.getByRole('dialog', { name: 'Annuler les modifications ?' });
        await expect(cancel).toBeVisible();
        await shot(page, 'compte--confirmation-annulation');
        await closeDialog(cancel, 'Retour');
    });

    test('catalogue d’avatars et photo agrandie', async ({ page }) => {
        await openAccount(page);
        await main(page).getByRole('button', { name: 'Avatar', exact: true }).click();
        const catalog = page.getByRole('dialog', { name: 'Choisir un avatar' });
        await expect(catalog).toBeVisible();
        await imagesShown(catalog, 8);
        await snapDialog(page, catalog, 'compte--avatars');
        const avatar = catalog.getByRole('button', { name: '/avatar/user-3', exact: true });
        await avatar.click();
        await expect(avatar).toHaveAttribute('aria-pressed', 'true');
        await expect(catalog.getByRole('button', { name: 'Appliquer' })).toBeEnabled();
        await snapDialog(page, catalog, 'compte--avatars--selection');
        await closeDialog(catalog);

        await main(page).getByRole('button', { name: 'Agrandir la photo de profil' }).click();
        const lightbox = page.getByRole('dialog', { name: 'Photo de profil' });
        await expect(lightbox).toBeVisible();
        await imagesShown(lightbox, 1);
        await shot(page, 'compte--photo-agrandie');
        await closeDialog(lightbox, 'Fermer');
    });

    test('identifiants : nom d’utilisateur, mot de passe, e-mail', async ({ page }) => {
        await openAccount(page);
        const content = main(page);

        await content.getByRole('button', { name: 'Nom d’utilisateur', exact: true }).click();
        const username = page.getByRole('dialog', { name: 'Modifier le nom d’utilisateur' });
        await expect(username).toBeVisible();
        await shot(page, 'compte--nom-utilisateur');
        await username.getByRole('textbox').first().fill('');
        await username.getByRole('button', { name: 'Enregistrer', exact: true }).click();
        await expect(username.getByRole('alert')).toContainText('Le nom d’utilisateur doit faire 3–30 caractères');
        await shot(page, 'compte--nom-utilisateur--erreur');
        await closeDialog(username);

        await content.getByRole('button', { name: 'Mot de passe', exact: true }).click();
        const password = page.getByRole('dialog', { name: 'Définir un mot de passe' });
        await expect(password).toBeVisible();
        await shot(page, 'compte--mot-de-passe');
        await password.getByRole('button', { name: 'Enregistrer', exact: true }).click();
        await expect(password.getByRole('alert')).toContainText('Le nouveau mot de passe doit contenir au moins 8 caractères');
        await shot(page, 'compte--mot-de-passe--erreur');
        await closeDialog(password);

        // Compte sans mot de passe : l'e-mail se change par Google (bouton), sans envoi possible ici.
        await content.getByRole('button', { name: 'E-mail', exact: true }).click();
        const email = page.getByRole('dialog', { name: 'Changer l’e-mail' });
        await expect(email).toBeVisible();
        await shot(page, 'compte--email');
        await closeDialog(email);
    });

    test('suppression du compte', async ({ page }) => {
        await openAccount(page);
        await main(page).getByRole('button', { name: 'Supprimer mon compte' }).click();
        const dialog = page.getByRole('dialog', { name: 'Supprimer définitivement le compte' });
        await expect(dialog).toBeVisible();
        await shot(page, 'compte--suppression');
        await closeDialog(dialog);
    });
});

/* ───────────────────────────── Préférences ───────────────────────────── */

test.describe('Paramètres — préférences', () => {
    test('page', async ({ page }) => {
        await openPreferences(page);
        await snapScreens(page, 'preferences');
    });

    test('listes région, thème et tableau de bord', async ({ page }) => {
        await openPreferences(page);
        const content = main(page);
        await snapSelect(page, combo(content, 'Langue'), 'preferences--langue');
        await snapSelect(page, combo(content, 'Fuseau horaire'), 'preferences--fuseau');
        await snapSelect(page, combo(content, 'Devise par défaut'), 'preferences--devise');
        await snapSelect(page, combo(content, 'Premier jour de la semaine'), 'preferences--premier-jour');
        await snapSelect(page, combo(content, 'Mode d’affichage'), 'preferences--mode-affichage');
        await snapSelect(page, combo(content, 'Vue par défaut'), 'preferences--vue-defaut');
        await snapSelect(page, combo(content, 'Page d’accueil'), 'preferences--page-accueil');
    });

    test('listes de saisie, couleur, réglages avancés et valeurs hors limites', async ({ page }) => {
        await openPreferences(page);
        const content = main(page);
        await snapSelect(page, combo(content, 'Catégorie d’une dépense'), 'preferences--categorie-depense');
        await snapSelect(page, combo(content, 'Moyen de paiement'), 'preferences--moyen-paiement');
        await snapSelect(page, combo(content, 'Période d’un nouveau budget'), 'preferences--periode-budget');

        const swatch = content.getByRole('button', { name: 'green', exact: true });
        await swatch.click();
        await expect(swatch).toHaveAttribute('aria-pressed', 'true');
        await expect(pageAction(page, 'Enregistrer')).toBeEnabled();
        await center(page, content.getByRole('heading', { name: 'Couleurs du thème', level: 2 }));
        await shot(page, 'preferences--couleur-jour');

        const advanced = content.getByRole('group', { name: 'Avancé : rapprochement à l’import' });
        await advanced.getByText('Avancé : rapprochement à l’import').click();
        await expect(advanced).toHaveAttribute('open', '');
        await center(page, advanced);
        await shot(page, 'preferences--avance');

        const perList = content.getByRole('spinbutton', { name: 'Éléments par liste' });
        await perList.fill('50');
        await expect(content.getByText('Valeur attendue entre 3 et 20.')).toBeVisible();
        await center(page, perList);
        await shot(page, 'preferences--hors-limites--tableau-de-bord');

        const threshold = content.getByRole('spinbutton', { name: 'Seuil d’alerte des budgets' });
        await threshold.fill('20');
        await expect(content.getByText('Valeur attendue entre 50 et 100.')).toBeVisible();
        await center(page, threshold);
        await shot(page, 'preferences--hors-limites--alertes');
    });
});

/* ───────────────────────────── Calendrier ───────────────────────────── */

test.describe('Paramètres — calendrier', () => {
    test('page', async ({ page }) => {
        await openCalendarSettings(page);
        await snapScreens(page, 'calendrier');
    });

    test('listes affichage et création', async ({ page }) => {
        await openCalendarSettings(page);
        const content = main(page);
        await snapSelect(page, combo(content, 'Vue par défaut'), 'calendrier--vue-defaut');
        await snapSelect(page, combo(content, 'La semaine commence le'), 'calendrier--debut-semaine');
        await snapSelect(page, combo(content, 'Début de la plage'), 'calendrier--debut-plage');
        await snapSelect(page, combo(content, 'Fin de la plage'), 'calendrier--fin-plage');
        await snapSelect(page, combo(content, 'Calendrier par défaut'), 'calendrier--calendrier-defaut');
        await snapSelect(page, combo(content, 'Durée par défaut'), 'calendrier--duree-defaut');
        await snapSelect(page, combo(content, 'Visibilité par défaut'), 'calendrier--visibilite-defaut');
        await snapSelect(page, combo(content, 'Rappel par défaut'), 'calendrier--rappel-defaut');
    });

    test('listes finance, invitations, résumé et fuseaux', async ({ page }) => {
        await openCalendarSettings(page);
        const content = main(page);
        await content.getByRole('checkbox', { name: 'Solde projeté' }).click();
        await expect(combo(content, 'Compte de référence')).toBeEnabled();
        await snapSelect(page, combo(content, 'Compte de référence'), 'calendrier--compte-reference');
        await snapSelect(page, combo(content, "Qui peut m'inviter"), 'calendrier--invitations');
        await snapSelect(page, combo(content, 'Résumé du calendrier'), 'calendrier--resume');
        await snapSelect(page, combo(content, 'Fuseau horaire'), 'calendrier--fuseau');
        await snapSelect(page, combo(content, 'Second fuseau'), 'calendrier--second-fuseau');
    });

    test('plage horaire invalide', async ({ page }) => {
        await openCalendarSettings(page);
        const content = main(page);
        await choose(page, combo(content, 'Fin de la plage'), await combo(content, 'Début de la plage').inputValue());
        await pageAction(page, 'Enregistrer').click();
        const error = content.getByRole('alert').filter({ hasText: 'La fin de la plage doit être après le début.' });
        await expect(error).toBeVisible();
        await center(page, error);
        await shot(page, 'calendrier--plage-invalide');
    });

    test('sources', async ({ page }) => {
        await openCalendarSettings(page);
        const content = main(page);
        await snapSelect(page, combo(content, 'Profil de départ'), 'calendrier--sources--profil');
        const source = content.getByRole('article').first();
        await snapSelect(page, combo(source, 'Affichage'), 'calendrier--sources--affichage');
        await snapSelect(page, combo(source, 'Rappel'), 'calendrier--sources--rappel');
        await snapMultiSelect(page, source.getByRole('combobox', { name: 'Comptes', exact: true }), 'calendrier--sources--comptes');
        await snapMultiSelect(page, source.getByRole('combobox', { name: 'Catégories', exact: true }), 'calendrier--sources--categories');
        await source.getByRole('button', { name: 'Aperçu des 30 prochains jours →' }).click();
        await expect(source.locator('[data-test^="cal-source-preview-count-"]')).toBeVisible();
        await center(page, source.getByRole('button', { name: 'Aperçu des 30 prochains jours →' }));
        await shot(page, 'calendrier--sources--apercu');
    });

    test('partage et calendrier Famille', async ({ page }) => {
        await openCalendarSettings(page);
        const sharing = settingsSection(page, 'Partage');
        await snapSelect(page, combo(sharing, 'Niveau'), 'calendrier--partage--famille');
        await snapSelect(page, combo(sharing, 'Ami'), 'calendrier--partage--ami');
        await snapSelect(page, combo(sharing, 'Niveau', 1), 'calendrier--partage--niveau');

        // Partage à un ami : verrouillé en démo (message de la démo).
        await choose(page, combo(sharing, 'Ami'), 0);
        await sharing.getByRole('button', { name: 'Partager', exact: true }).click();
        const error = sharing.getByRole('alert').filter({ hasText: 'Disponible avec un compte.' });
        await expect(error).toBeVisible();
        await center(page, error);
        await shot(page, 'calendrier--partage--erreur');

        // Calendrier Famille : création simulée par le banc.
        await sharing.getByRole('textbox', { name: 'Nom du calendrier' }).fill('Vacances');
        await sharing.getByRole('button', { name: 'Créer', exact: true }).click();
        const created = sharing.getByRole('listitem').filter({ hasText: 'Vacances' });
        await expect(created).toBeVisible();
        await center(page, created);
        await shot(page, 'calendrier--partage--calendrier-famille');
    });

    test('flux d’abonnement', async ({ page }) => {
        await openCalendarSettings(page);
        const feeds = settingsSection(page, 'Flux d’abonnement');
        await feeds.getByRole('textbox', { name: 'Nom du flux' }).fill('Téléphone');
        await feeds.getByRole('checkbox', { name: 'Afficher les montants' }).click();
        await feeds.getByRole('button', { name: 'Créer un flux' }).click();
        const created = feeds.locator('[data-test="feed-created"]');
        await expect(created).toBeVisible();
        await center(page, created);
        await shot(page, 'calendrier--flux--cree');

        await created.getByRole('button', { name: 'J’ai copié l’adresse' }).click();
        await expect(created).toBeHidden();
        const feed = feeds.getByRole('listitem').filter({ hasText: 'Téléphone' });
        await expect(feed).toBeVisible();
        await center(page, feed);
        await shot(page, 'calendrier--flux--liste');

        await feed.getByRole('button', { name: 'Révoquer' }).click();
        const confirm = page.getByRole('dialog', { name: 'Révoquer ce flux ?' });
        await expect(confirm).toBeVisible();
        await shot(page, 'calendrier--flux--revocation');
        await closeDialog(confirm);
    });

    test('abonnements à d’autres calendriers', async ({ page }) => {
        await openCalendarSettings(page);
        const subscriptions = settingsSection(page, 'Abonnements à d’autres calendriers');
        await snapSelect(page, combo(subscriptions, 'Type'), 'calendrier--abonnements--type');
        await snapSelect(page, combo(subscriptions, 'Canton'), 'calendrier--abonnements--canton');

        // Calendrier externe : adresse invalide, fréquence d'actualisation.
        await choose(page, combo(subscriptions, 'Type'), 'Calendrier externe (.ics)');
        const url = subscriptions.getByRole('textbox', { name: 'Adresse du calendrier' });
        await url.fill('agenda-ecole');
        await expect(url).toHaveAttribute('aria-invalid', 'true');
        await center(page, url);
        await shot(page, 'calendrier--abonnements--externe');
        await snapSelect(page, combo(subscriptions, 'Actualisation'), 'calendrier--abonnements--actualisation');

        // Jours fériés : refusés en démo (message de la démo).
        await choose(page, combo(subscriptions, 'Type'), 'Jours fériés d’un canton');
        await choose(page, combo(subscriptions, 'Canton'), 0);
        await subscriptions.getByRole('button', { name: 'S’abonner' }).click();
        const error = subscriptions.getByRole('alert').filter({ hasText: 'pas disponibles en mode démo' });
        await expect(error).toBeVisible();
        await center(page, error);
        await shot(page, 'calendrier--abonnements--erreur');
    });

    test('export et import .ics', async ({ page }) => {
        await openCalendarSettings(page);
        const ics = settingsSection(page, 'Importer et exporter');
        await snapSelect(page, combo(ics, 'Calendrier'), 'calendrier--ics--calendrier');

        // Export : verrouillé en démo.
        await ics.getByRole('button', { name: 'Télécharger (.ics)' }).click();
        const error = ics.getByRole('alert').filter({ hasText: 'Disponible avec un compte.' });
        await expect(error).toBeVisible();
        await center(page, error);
        await shot(page, 'calendrier--ics--export-verrouille');

        // Import : compte rendu simulé par le banc (importés, déjà présents, non lus).
        const icsFile =
            'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:ecole-1\r\nSUMMARY:Rentrée\r\nDTSTART;VALUE=DATE:20260824\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
        await ics.getByLabel('Fichier .ics').setInputFiles({ name: 'ecole.ics', mimeType: 'text/calendar', buffer: Buffer.from(icsFile) });
        await ics.getByRole('button', { name: 'Importer', exact: true }).click();
        const result = ics.locator('[data-test="ics-result"]');
        await expect(result).toBeVisible();
        await center(page, result);
        await shot(page, 'calendrier--ics--import');
    });
});

/* ───────────────────────────── Notifications et confidentialité ───────────────────────────── */

test.describe('Paramètres — notifications', () => {
    test('page', async ({ page }) => {
        await openNotifications(page);
        await snapScreens(page, 'notifications');
    });

    test('listes et heures calmes', async ({ page }) => {
        await openNotifications(page);
        const content = main(page);
        await snapSelect(page, combo(content, 'Rappel de résiliation des contrats'), 'notifications--rappel-contrats');
        await snapSelect(page, combo(content, 'Fréquence du résumé'), 'notifications--resume');

        await content.getByRole('checkbox', { name: 'Heures calmes' }).click();
        const start = combo(content, 'Début');
        const end = combo(content, 'Fin');
        await expect(start).toBeVisible();
        await center(page, start);
        await shot(page, 'notifications--heures-calmes');
        await snapSelect(page, start, 'notifications--heures-calmes--debut');

        await choose(page, end, await start.inputValue());
        await expect(content.getByText('Le début et la fin doivent être différents.')).toBeVisible();
        await center(page, start);
        await shot(page, 'notifications--heures-calmes--identiques');
    });
});

test.describe('Paramètres — confidentialité', () => {
    test('page', async ({ page }) => {
        await openPrivacy(page);
        await snapScreens(page, 'confidentialite');
    });

    test('listes et export des données', async ({ page }) => {
        await openPrivacy(page);
        const content = main(page);
        await snapSelect(page, combo(content, 'Visibilité du profil'), 'confidentialite--visibilite-profil');
        await snapSelect(page, combo(content, 'Visibilité de la photo'), 'confidentialite--visibilite-photo');
        await snapSelect(page, combo(content, 'Demandes d’amis'), 'confidentialite--demandes-amis');

        // Export : construit dans le navigateur en démo, puis téléchargé.
        await content.getByRole('button', { name: 'Télécharger mes données' }).click();
        const done = pageAlert(page, 'Export téléchargé.');
        await expect(done).toBeVisible();
        await center(page, done);
        await shot(page, 'confidentialite--export-termine');
    });
});

/* ───────────────────────────── Sécurité ───────────────────────────── */

test.describe('Paramètres — sécurité', () => {
    test('page @breakpoints', async ({ page }) => {
        await openSecurity(page);
        await snapScreens(page, 'securite');
    });

    test('double authentification : préparation bloquée en démo', async ({ page }) => {
        await openSecurity(page);
        await main(page).getByRole('button', { name: 'Activer', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Activer la double authentification' });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('alert')).toContainText('Mode démo');
        await expect(dialog.getByRole('button', { name: 'Réessayer' })).toBeEnabled();
        await snapDialog(page, dialog, 'securite--double-authentification');
        await closeDialog(dialog);
    });

    test('phrase de Coffre et confirmation d’identité', async ({ page }) => {
        await openSecurity(page);
        await main(page).getByRole('button', { name: 'Définir une phrase de Coffre' }).click();
        const dialog = page.getByRole('dialog', { name: 'Définir une phrase de Coffre' });
        await expect(dialog).toBeVisible();
        await shot(page, 'securite--coffre');

        const submit = dialog.getByRole('button', { name: 'Créer le Coffre' });
        const phrase = dialog.getByLabel('Phrase de Coffre', { exact: true });
        const confirm = dialog.getByLabel('Confirmer la phrase', { exact: true });
        await submit.click();
        await expect(dialog.getByRole('alert')).toContainText('Saisissez votre');
        await shot(page, 'securite--coffre--erreur-vide');

        await phrase.fill('trop courte');
        await submit.click();
        await expect(dialog.getByRole('alert')).toContainText('au moins 12 caractères');
        await shot(page, 'securite--coffre--erreur-longueur');

        await phrase.fill('le chat dort sur le canapé');
        await confirm.fill('le chien dort sur le canapé');
        await submit.click();
        await expect(dialog.getByRole('alert')).toContainText('ne correspondent pas');
        await shot(page, 'securite--coffre--erreur-confirmation');

        // Phrase valide : l'API (simulée) demande une confirmation d'identité, fenêtre globale du layout.
        await confirm.fill('le chat dort sur le canapé');
        await submit.click();
        const stepUp = page.getByRole('dialog', { name: 'Confirmation requise' });
        await expect(stepUp).toBeVisible();
        await shot(page, 'securite--confirmation-identite');

        await stepUp.locator('input[type="password"]').press('Enter');
        await expect(stepUp.getByRole('alert')).toHaveText('Complétez la vérification demandée.');
        await shot(page, 'securite--confirmation-identite--erreur');

        await closeDialog(stepUp);
        await expect(dialog.getByRole('alert')).toContainText('Action annulée.');
        await closeDialog(dialog);
    });

    test('session modifiée et sortie sans enregistrer', async ({ page }) => {
        await openSecurity(page);
        const content = main(page);
        await content.getByRole('checkbox', { name: 'Déconnexion après inactivité' }).click();
        await expect(content.getByRole('spinbutton', { name: 'Minutes d’inactivité' })).toBeEnabled();
        await expect(pageAction(page, 'Enregistrer')).toBeEnabled();
        await center(page, content.getByRole('heading', { name: 'Session', level: 2 }));
        await shot(page, 'securite--session-modifiee');

        // Lien interne pendant une modification : confirmation avant de quitter la page.
        await content.getByRole('link', { name: 'Ouvrir →' }).first().click();
        const leave = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
        await expect(leave).toBeVisible();
        await shot(page, 'securite--quitter-sans-enregistrer');
        await closeDialog(leave);
        await expect(page).toHaveURL(/\/demo\/parametres\/securite$/);
    });

    test('accès techniques', async ({ page }) => {
        await openDemo(page, '/parametres/securite/acces-techniques', 'Accès techniques');
        await expect(pageAlert(page, '/api/auth/security/access-log')).toBeVisible();
        await settle(page);
        await snapScreens(page, 'acces-techniques');
    });

    test('transparence', async ({ page }) => {
        await openDemo(page, '/parametres/securite/transparence', 'Transparence');
        await expect(pageAlert(page, '/api/auth/security/transparency')).toBeVisible();
        await settle(page);
        await snapScreens(page, 'transparence');
    });
});

/* ───────────────────────────── Abonnement ───────────────────────────── */

test.describe('Paramètres — abonnement', () => {
    test('page', async ({ page }) => {
        await openSubscription(page);
        await snapScreens(page, 'abonnement');
    });

    /** Ouvre le sélecteur de plan (fenêtre globale du layout) et demande le passage au plan Famille. */
    async function chooseFamilyPlan(page: Page, capture: boolean): Promise<{ selector: Locator; confirm: Locator }> {
        await main(page).getByRole('button', { name: 'Changer de plan' }).click();
        const selector = page.getByRole('dialog', { name: 'Choisir un plan' });
        await expect(selector).toBeVisible();
        await expect(selector.getByRole('button', { name: 'Choisir', exact: true })).toHaveCount(2);
        if (capture) await snapDialog(page, selector, 'abonnement--choix-plan');
        await selector
            .getByRole('article')
            .filter({ has: page.getByRole('heading', { name: 'Famille', exact: true }) })
            .getByRole('button', { name: 'Choisir', exact: true })
            .click();
        const confirm = page.getByRole('dialog', { name: 'Passer au plan « Famille » ?' });
        await expect(confirm).toBeVisible();
        return { selector, confirm };
    }

    test('sélecteur de plan et confirmation @breakpoints', async ({ page }) => {
        await openSubscription(page);
        const { selector, confirm } = await chooseFamilyPlan(page, true);
        await shot(page, 'abonnement--choix-plan--confirmation');
        await closeDialog(confirm);
        await expect(selector).toBeVisible();
        await closeDialog(selector, 'Fermer');
    });

    test('plan changé', async ({ page }) => {
        await openSubscription(page);
        const { selector, confirm } = await chooseFamilyPlan(page, false);
        await confirm.getByRole('button', { name: 'Confirmer', exact: true }).click();
        await expect(confirm).toBeHidden();
        await expect(selector).toBeHidden();
        // Message de réussite refermé seul après 6 s (barre de progression animée) : capture du plan une fois parti.
        const success = pageAlert(page, 'Votre plan est maintenant « Famille ».');
        await expect(success).toBeVisible();
        await expect(success).toBeHidden({ timeout: 15_000 });
        await expect(main(page).getByText('Famille', { exact: true })).toBeVisible();
        await snapScreens(page, 'abonnement--plan-famille');
    });
});
