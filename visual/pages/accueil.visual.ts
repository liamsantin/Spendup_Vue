import type { Locator, Page } from '@playwright/test';
import { expect, menuAtRest, openDemo, settle, snap, snapScrolled, test } from '../support/bench';

/** Tableau de bord, notifications et calendrier (zone « accueil »). */

/** Largeur « mobile » (media queries à 767 px) : vue Agenda par défaut, détail du jour sous la grille. */
function isNarrow(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) <= 767;
}

/** Corps défilant d'une modale (AppModalBase). */
function modalBody(dialog: Locator): Locator {
    return dialog.locator('.app-modal-base__body').first();
}

/**
 * Calendrier : dès 768 px le titre de page est masqué (la barre du calendrier en tient lieu),
 * le repère d'ouverture est donc un événement de la démo (affiché dans toutes les vues par défaut).
 */
async function openCalendar(page: Page): Promise<void> {
    await openDemo(page, '/calendrier', page.getByText('Cours de natation'));
}

/** Amène un élément en haut de son conteneur qui défile (section d'une longue fenêtre), une fois la page posée. */
async function scrollToTop(page: Page, locator: Locator): Promise<void> {
    await settle(page);
    await locator.evaluate((el) => el.scrollIntoView({ block: 'start' }));
}

/** Bascule sur une vue du calendrier (boutons à bascule de la barre). */
async function showView(page: Page, label: string): Promise<void> {
    const button = page.getByRole('navigation', { name: 'Vue du calendrier' }).getByRole('button', { name: label, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
}

/** Vue Mois puis clic sur un jour : panneau flottant (desktop) ou détail sous la grille (mobile). */
async function selectDay(page: Page, cell: RegExp, title: string): Promise<Locator> {
    if (isNarrow(page)) await showView(page, 'Mois');
    await page.getByRole('gridcell', { name: cell }).click();
    const heading = page.getByRole('heading', { level: 2, name: title });
    await expect(heading).toBeVisible();
    await settle(page);
    await heading.scrollIntoViewIfNeeded();
    return heading;
}

/**
 * Cloche de l'en-tête une fois sa pastille partie (tout lu, tout supprimé) : attend la fin de la transition de sortie
 * et renvoie la cloche, à masquer. Son anti-crénelage varie encore d'un passage à l'autre sur ce PC (mesuré le
 * 2026-12-16 : 3 écarts sur 7 passages, quelques pixels du contour de la cloche) ; son nom, sans compteur, reste dans
 * l'instantané ARIA.
 */
async function bellWithoutBadge(page: Page): Promise<Locator> {
    const bell = page.getByRole('banner').getByRole('button', { name: /^Notifications/ });
    await expect(bell.locator('.app-badge__badge')).toBeHidden();
    return bell;
}

/** Modale de l'événement « Week-end au Tessin » (20 décembre), budget simulé par le banc. */
async function openTrip(page: Page): Promise<Locator> {
    await openCalendar(page);
    await selectDay(page, /^20 · /, 'Dimanche 20 décembre');
    await page
        .getByRole('button', { name: /^Week-end au Tessin/ })
        .first()
        .click();
    const dialog = page.getByRole('dialog', { name: 'Modifier l’événement' });
    // Budget simulé par le banc (src/features/demo/visual-bench/routes/accueil-social.ts).
    await expect(dialog.getByText('Logement', { exact: true }).first()).toBeVisible();
    // Sections chargées (invités, partage, objectif) et ouverture animée finie avant toute action : un clic sur un élément qui
    // bouge encore est retenté par Playwright, et chaque essai fait défiler la modale autrement (fin, centre, début).
    await expect(dialog.getByRole('region', { name: 'Invités' }).getByRole('button', { name: 'Envoyer l’invitation' })).toBeVisible();
    await expect(dialog.getByRole('combobox', { name: 'Rôle', exact: true }).first()).toBeVisible();
    await expect(dialog.getByRole('combobox', { name: 'Lier un objectif existant', exact: true }).first()).toBeVisible();
    await settle(page);
    return dialog;
}

/** Modale « Nouvel événement » ouverte depuis la barre du calendrier. */
async function openNewEvent(page: Page): Promise<Locator> {
    await openCalendar(page);
    await page.getByRole('button', { name: 'Nouvel événement' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouvel événement' });
    await expect(dialog.getByRole('textbox', { name: 'Titre *' })).toBeVisible();
    // Ouverture animée finie avant toute action (voir openTrip).
    await settle(page);
    return dialog;
}

test.describe('Accueil', () => {
    test('tableau de bord @breakpoints', async ({ page }) => {
        await openDemo(page, '/', 'Tableau de bord');
        await snapScrolled(page, 'tableau-de-bord');
    });

    test('tableau de bord : périmètres personnel et foyer', async ({ page }) => {
        await openDemo(page, '/', 'Tableau de bord');
        const scopes = page.getByRole('group', { name: 'Périmètre' });
        for (const [label, slug] of [
            ['Personnel', 'personnel'],
            ['Foyer', 'foyer']
        ] as const) {
            const button = scopes.getByRole('button', { name: label, exact: true });
            await button.click();
            await expect(button).toHaveAttribute('aria-pressed', 'true');
            // Souris hors du corps de page : son rail perfect-scrollbar, affiché au survol, garde parfois une
            // hauteur périmée (mise à jour sautée par AppPageBodyScroll pendant le rechargement).
            await page.mouse.move(0, 0);
            await snap(page, `tableau-de-bord--${slug}`);
        }
    });

    test('notifications : liste, confirmation de suppression, tout lu', async ({ page }) => {
        await openDemo(page, '/notifications', 'Notifications');
        const main = page.getByRole('main');
        await expect(main.getByText('2 non lues', { exact: true })).toBeVisible();
        await snapScrolled(page, 'notifications');

        await main.getByRole('button', { name: 'Tout supprimer' }).click();
        const confirm = page.getByRole('dialog', { name: 'Supprimer toutes les notifications ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'notifications--confirmation-suppression');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();

        await main.getByRole('button', { name: 'Tout lire' }).click();
        await expect(main.getByText('2 non lues', { exact: true })).toBeHidden();
        const bell = await bellWithoutBadge(page);
        await snap(page, 'notifications--lues', { mask: [bell] });
    });

    test('notifications : reporter, liste des reportées @breakpoints', async ({ page }) => {
        await openDemo(page, '/notifications', 'Notifications');
        const main = page.getByRole('main');
        await main
            .getByRole('button', { name: /^Reporter : / })
            .first()
            .click();
        const tomorrow = page.getByRole('button', { name: 'Demain', exact: true });
        await expect(tomorrow).toBeVisible();
        await menuAtRest(page);
        await snap(page, 'notifications--reporter');

        await tomorrow.click();
        await main.getByRole('button', { name: '1 notification reportée' }).click();
        await expect(main.getByRole('button', { name: /^Remettre dans la boîte/ })).toBeVisible();
        // Survolé, le bandeau « Annuler » reste le temps de la capture.
        await page.locator('.undo-bar__text').hover();
        await snap(page, 'notifications--reportees');
    });

    test('notifications : vide', async ({ page }) => {
        // Démo : la suppression ne touche que ce navigateur (contexte neuf à chaque test).
        await openDemo(page, '/notifications', 'Notifications');
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Tout supprimer' }).click();
        const confirm = page.getByRole('dialog', { name: 'Supprimer toutes les notifications ?' });
        await confirm.getByRole('button', { name: 'Tout supprimer' }).click();
        await expect(confirm).toBeHidden();
        await expect(main.getByText('Aucune notification', { exact: true })).toBeVisible();
        const bell = await bellWithoutBadge(page);
        await snap(page, 'notifications--vide', { mask: [bell] });
    });

    test('calendrier @breakpoints', async ({ page }) => {
        await openCalendar(page);
        await snapScrolled(page, 'calendrier');
    });

    test('calendrier : vues jour, semaine, mois ou agenda, année', async ({ page }) => {
        await openCalendar(page);
        const views = [
            ['Jour', 'jour'],
            ['Semaine', 'semaine'],
            // Vue par défaut : Mois sur desktop, Agenda sur mobile ; l'autre est capturée ici.
            isNarrow(page) ? ['Mois', 'mois'] : ['Agenda', 'agenda'],
            ['Année', 'annee']
        ] as const;
        for (const [label, slug] of views) {
            await showView(page, label);
            await snap(page, `calendrier--vue-${slug}`);
        }
    });

    test('calendrier : jour sélectionné, journée complète, filtres', async ({ page }) => {
        await openCalendar(page);
        await selectDay(page, /^2 · 2 événements/, 'Mercredi 2 décembre');
        await snap(page, 'calendrier--jour');

        await page.getByRole('button', { name: 'Voir tout le jour' }).click();
        const day = page.getByRole('dialog', { name: 'Mercredi 2 décembre' });
        await expect(day).toBeVisible();
        await snap(page, 'calendrier--jour--modale');
        await day.getByRole('button', { name: 'Fermer' }).last().click();
        await expect(day).toBeHidden();

        await page.getByRole('button', { name: 'Filtres' }).click();
        const layer = page.getByRole('checkbox', { name: /^Événements/ });
        await expect(layer).toBeVisible();
        await snap(page, 'calendrier--filtres');
        await page.keyboard.press('Escape');
        await expect(layer).toBeHidden();
    });

    test('calendrier : nouvel événement (formulaire, erreurs, répétition)', async ({ page }) => {
        const dialog = await openNewEvent(page);
        await snapScrolled(page, 'calendrier--nouvel-evenement', { container: modalBody(dialog) });

        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.getByText('Le titre est obligatoire.')).toBeVisible();
        await snap(page, 'calendrier--nouvel-evenement--erreurs');

        await dialog.getByRole('combobox', { name: 'Répétition' }).click();
        const repeat = page.getByRole('listbox', { name: 'Répétition' });
        await expect(repeat).toBeVisible();
        await snap(page, 'calendrier--nouvel-evenement--repetition');
        await page.keyboard.press('Escape');
        await expect(repeat).toBeHidden();

        await dialog.getByRole('button', { name: 'Annuler' }).click();
        await expect(dialog).toBeHidden();
    });

    test('calendrier : nouvel événement (date, rappel, budget)', async ({ page }) => {
        const dialog = await openNewEvent(page);

        // Calendrier ouvert au clavier : sous l'horloge figée du banc, le clic n'atteint pas l'activateur du menu.
        // Son dialogue n'a pas de nom (libellé externe au champ) : on le suit par aria-controls.
        const start = dialog.getByRole('combobox', { name: 'Début *' });
        await start.focus();
        await page.keyboard.press('ArrowDown');
        await expect(start).toHaveAttribute('aria-expanded', 'true');
        const picker = page.locator(`[id="${await start.getAttribute('aria-controls')}"]`);
        await expect(picker).toBeVisible();
        await snap(page, 'calendrier--nouvel-evenement--date-debut');
        await page.keyboard.press('Escape');
        await expect(start).toHaveAttribute('aria-expanded', 'false');

        await dialog.getByRole('combobox', { name: 'Ajouter un rappel' }).click();
        const reminders = page.getByRole('listbox', { name: 'Ajouter un rappel' });
        await expect(reminders).toBeVisible();
        await snap(page, 'calendrier--nouvel-evenement--rappel');
        await page.keyboard.press('Escape');
        await expect(reminders).toBeHidden();

        await dialog.getByRole('button', { name: /^Ajouter un budget/ }).click();
        const planned = dialog.getByRole('textbox', { name: /Budget prévu/ });
        await expect(planned).toBeVisible();
        await settle(page);
        await planned.scrollIntoViewIfNeeded();
        await snap(page, 'calendrier--nouvel-evenement--budget');

        await dialog.getByRole('button', { name: 'Annuler' }).click();
        await expect(dialog).toBeHidden();
    });

    test('calendrier : événement avec budget, confirmation de suppression @breakpoints', async ({ page }) => {
        const dialog = await openTrip(page);
        await snapScrolled(page, 'calendrier--evenement', { container: modalBody(dialog) });

        await dialog.getByRole('button', { name: 'Supprimer', exact: true }).click();
        const confirm = page.getByRole('dialog', { name: 'Supprimer l’événement ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'calendrier--evenement--confirmation-suppression');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();

        await dialog.getByRole('button', { name: 'Annuler' }).click();
        await expect(dialog).toBeHidden();
    });

    test('calendrier : listes du budget d’un événement (rôle, objectif)', async ({ page }) => {
        // « Poste de la dépense » et « Part » sont des <select> natifs : leur liste n'apparaît pas sur une capture.
        const dialog = await openTrip(page);
        for (const [label, slug] of [
            ['Rôle', 'role'],
            ['Lier un objectif existant', 'objectif']
        ] as const) {
            await dialog.getByRole('combobox', { name: label, exact: true }).first().click();
            const list = page.getByRole('listbox', { name: label, exact: true });
            await expect(list).toBeVisible();
            await snap(page, `calendrier--evenement--${slug}`);
            await page.keyboard.press('Escape');
            await expect(list).toBeHidden();
        }
        await expect(dialog).toBeVisible();
    });
});

/*
 * Invitations du calendrier : la démo n'a ni invitation reçue, ni invité, ni sondage de dates (listes vides).
 * Jeu de données du banc `accueil-calendrier-invitations` (src/features/demo/visual-bench/routes/accueil-social.ts) :
 * trois invitations reçues, les invités de l'anniversaire de Marc et du voyage (chaque réponse), deux sondages.
 */
test.describe('Accueil — invitations du calendrier', () => {
    test.use({ benchData: ['accueil-calendrier-invitations'] });

    /** Ligne d'une invitation du bandeau, par titre d'événement. */
    function invitation(page: Page, title: string): Locator {
        return page.getByRole('listitem').filter({ hasText: title });
    }

    test('calendrier : invitations reçues (bandeau, réponses)', async ({ page }) => {
        await openCalendar(page);
        await expect(page.getByText('Vous avez 3 invitations', { exact: true })).toBeVisible();
        // Bandeau seul (le calendrier sous lui est déjà photographié) : un écran ; sous 768 px, il en prend deux.
        await snap(page, 'calendrier--invitations');
        if (isNarrow(page)) {
            await scrollToTop(page, invitation(page, 'Marché de Noël de Montreux'));
            await snap(page, 'calendrier--invitations--suite');
        }

        // Réponses enregistrées : chaque invitation quitte le bandeau, le titre passe au singulier.
        await invitation(page, 'Marché de Noël de Montreux').getByRole('button', { name: 'Accepter' }).click();
        await expect(page.getByText('Vous avez 2 invitations', { exact: true })).toBeVisible();
        await invitation(page, 'Journée ski à Villars').getByRole('button', { name: 'Refuser' }).click();
        const one = page.getByText('Vous avez une invitation', { exact: true });
        await expect(one).toBeVisible();
        // À 320 px, les clics ont fait défiler la page sous le titre du bandeau : on le ramène à l'écran.
        await one.scrollIntoViewIfNeeded();
        await page.mouse.move(0, 0);
        await snap(page, 'calendrier--invitations--une');
    });

    test('calendrier : invitation reçue (lecture seule, réponse, sondage de dates)', async ({ page }) => {
        await openCalendar(page);
        await invitation(page, 'Anniversaire de Marc').getByRole('button', { name: 'Voir' }).click();
        // Calendrier de Marc : formulaire en lecture seule, réponse attendue, vote du sondage.
        const dialog = page.getByRole('dialog', { name: 'Modifier l’événement' });
        await expect(dialog.getByText('Inès Barbosa', { exact: true })).toBeVisible();
        await expect(dialog.getByRole('group', { name: 'Votre disponibilité' }).first()).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Supprimer', exact: true })).toBeHidden();
        await snapScrolled(page, 'calendrier--invitation', { container: modalBody(dialog) });

        const answer = dialog.getByRole('group', { name: 'Votre réponse' });
        const maybe = answer.getByRole('button', { name: 'Peut-être' });
        await maybe.click();
        await expect(maybe).toHaveAttribute('aria-pressed', 'true');
        await page.mouse.move(0, 0);
        await scrollToTop(page, dialog.getByRole('region', { name: 'Invités' }));
        await snap(page, 'calendrier--invitation--reponse');

        await dialog.getByRole('button', { name: 'Annuler' }).click();
        await expect(dialog).toBeHidden();
    });

    test('calendrier : invités et sondage de dates d’un événement organisé', async ({ page }) => {
        const dialog = await openTrip(page);
        const guests = dialog.getByRole('region', { name: 'Invités' });
        await expect(guests.getByText('lea.morel@exemple.ch')).toBeVisible();
        await scrollToTop(page, guests);
        await snap(page, 'calendrier--evenement--invites');

        const poll = dialog.getByRole('region', { name: 'Sondage de dates' });
        await expect(poll.getByText('2 oui · 1 peut-être · 0 non', { exact: true })).toBeVisible();
        await scrollToTop(page, poll);
        await snap(page, 'calendrier--evenement--sondage');

        await poll.getByRole('button', { name: 'Modifier les créneaux' }).click();
        const send = poll.getByRole('button', { name: 'Envoyer le sondage' });
        await expect(send).toBeVisible();
        await page.mouse.move(0, 0);
        await scrollToTop(page, poll);
        await snap(page, 'calendrier--evenement--sondage--modification');
        await poll.getByRole('button', { name: 'Annuler', exact: true }).click();
        await expect(send).toBeHidden();
    });
});

/*
 * Création rapide : clic sur un créneau vide de la vue Jour (mardi 15 décembre, grille ouverte à 7 h). La démo
 * enregistre l'événement ; le jeu `accueil-calendrier-creation-refusee` (src/features/demo/visual-bench/routes/accueil-social.ts)
 * renvoie une erreur de l'API pour photographier le message.
 */
test.describe('Accueil — création rapide du calendrier', () => {
    test.use({ benchData: ['accueil-calendrier-creation-refusee'] });

    test('calendrier : création rapide sur un créneau (popover, erreur)', async ({ page }) => {
        await openCalendar(page);
        await showView(page, 'Jour');
        await settle(page);
        // Clic sur le créneau de 8 h (repère : son libellé dans la colonne des heures, amené au milieu de l'écran comme le
        // ferait un défilement), souris relâchée sans bouger. Souris plutôt que locator.click : celui-ci ferait d'abord
        // défiler la colonne du jour, plus large que l'écran à 320 px.
        const hour = page.getByText('08:00', { exact: true }).first();
        await hour.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
        await settle(page);
        const column = await page.locator('.cal-week__col').first().boundingBox();
        const label = await hour.boundingBox();
        if (!column || !label) throw new Error('Grille du jour absente');
        // Libellé centré sur la ligne de l'heure : 8 px sous son milieu, le créneau commence à 8 h.
        await page.mouse.click(column.x + 40, label.y + label.height / 2 + 8);
        const quick = page.getByRole('dialog', { name: 'Création rapide' });
        const title = quick.getByRole('textbox', { name: 'Titre' });
        await expect(title).toBeFocused();
        await expect(quick.getByRole('button', { name: 'Créer', exact: true })).toBeDisabled();
        await snap(page, 'calendrier--creation-rapide');

        await title.fill('Café avec Marc');
        await title.press('Enter');
        await expect(quick.getByRole('alert')).toHaveText('Calendrier introuvable.');
        await snap(page, 'calendrier--creation-rapide--erreur');
    });
});
