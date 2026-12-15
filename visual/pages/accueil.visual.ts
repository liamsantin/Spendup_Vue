import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, settle, snap, snapScrolled, test } from '../support/bench';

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
 * on attend donc la barre et les événements de la démo.
 */
async function openCalendar(page: Page): Promise<void> {
    await page.goto('/demo/calendrier');
    await expect(page.getByRole('navigation', { name: 'Vue du calendrier' })).toBeVisible();
    await expect(page.getByText('Cours de natation').first()).toBeVisible();
    await settle(page);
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
 * Cloche de l'en-tête une fois sa pastille partie (tout lu, tout supprimé) : attend la fin de la transition
 * de sortie et renvoie la cloche, à masquer. Son anti-crénelage varie alors d'un passage à l'autre
 * (quelques pixels là où était la pastille, signalé) ; son nom, sans compteur, reste dans l'instantané ARIA.
 */
async function bellWithoutBadge(page: Page): Promise<Locator> {
    const bell = page.getByRole('banner').getByRole('button', { name: /^Notifications/ });
    await expect(bell.locator('.v-badge__badge')).toBeHidden();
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
    return dialog;
}

/** Modale « Nouvel événement » ouverte depuis la barre du calendrier. */
async function openNewEvent(page: Page): Promise<Locator> {
    await openCalendar(page);
    await page.getByRole('button', { name: 'Nouvel événement' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouvel événement' });
    await expect(dialog.getByRole('textbox', { name: 'Titre *' })).toBeVisible();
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

        // Sous 768 px, le pied de la modale déborde à gauche et « Supprimer » sort de l'écran (anomalie signalée) :
        // il n'est joignable qu'au clavier.
        const remove = dialog.getByRole('button', { name: 'Supprimer', exact: true });
        if (isNarrow(page)) {
            await remove.focus();
            await page.keyboard.press('Enter');
        } else {
            await remove.click();
        }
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
