import type { Locator, Page } from '@playwright/test';
import { benchOutput, benchStage, expect, openBench, test } from '../support/bench';

/**
 * Caractérisation du comportement des boutons et petits éléments (AppButton, AppChip, AppAlert, AppBadge,
 * AppProgress…, AppDivider, AppImage, AppAvatar, AppBreadcrumb) : clavier, souris, toucher,
 * focus, ARIA, événements émis. Ces tests décrivent ce qui se passe aujourd'hui, même quand c'est étrange ; la version
 * maison devra les passer tels quels.
 */

const SECTION = 'BoutonsBench';

interface Journal {
    evenements: string[];
}

async function output<T = Journal>(page: Page, id: string): Promise<T> {
    return JSON.parse((await benchOutput(page, id).textContent()) ?? 'null') as T;
}

function isPhone(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) < 768;
}

/** Appui au doigt sur écran tactile (320 px), clic sinon. */
async function press(page: Page, target: Locator): Promise<void> {
    if (isPhone(page)) await target.tap();
    else await target.click();
}

/** Focus pris au clavier : focus posé, puis Maj+Tab et Tab (`:focus-visible` comme après une vraie tabulation). */
async function focusByKeyboard(page: Page, target: Locator): Promise<void> {
    await target.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(target).toBeFocused();
}

const matchesFocusVisible = (target: Locator) => target.evaluate((el) => el.matches(':focus-visible'));

/** Onde de clic (v-ripple) terminée : l'élément est retiré à la fin de l'animation. */
async function rippleDone(page: Page): Promise<void> {
    await expect(page.locator('.kit-ripple__animation')).toHaveCount(0);
}

/** Compte les ondes créées dans `root` (observateur posé avant l'action, lu après la fin de l'onde). */
async function watchRipples(root: Locator): Promise<() => Promise<number>> {
    await root.evaluate((el) => {
        const holder = el as HTMLElement & { __ondes?: number; __observateur?: MutationObserver };
        holder.__ondes = 0;
        holder.__observateur = new MutationObserver((records) => {
            for (const record of records) {
                record.addedNodes.forEach((node) => {
                    // L'onde est insérée dans son conteneur (.kit-ripple__container), ajouté ensuite au bouton.
                    if (node instanceof HTMLElement)
                        holder.__ondes! += node.matches('.kit-ripple__animation')
                            ? 1
                            : node.querySelectorAll('.kit-ripple__animation').length;
                });
            }
        });
        holder.__observateur.observe(el, { childList: true, subtree: true });
    });
    return async () => {
        await rippleDone(root.page());
        return root.evaluate((el) => {
            const holder = el as HTMLElement & { __ondes?: number; __observateur?: MutationObserver };
            holder.__observateur?.disconnect();
            return holder.__ondes ?? 0;
        });
    };
}

test.beforeEach(async ({ page }) => {
    await openBench(page, SECTION);
});

test.describe('AppButton', () => {
    test('bouton : balise button type="button", nom = texte ; clic, Entrée et Espace émettent click', async ({ page }) => {
        const id = 'btn--texte-petit';
        const button = benchStage(page, id).getByRole('button', { name: 'Annuler', exact: true });
        await expect(button).toHaveJSProperty('tagName', 'BUTTON');
        await expect(button).toHaveAttribute('type', 'button');
        await button.click();
        expect(await output(page, id)).toEqual({ evenements: ['click'] });
        await focusByKeyboard(page, button);
        await page.keyboard.press('Enter');
        await page.keyboard.press(' ');
        expect(await output(page, id)).toEqual({ evenements: ['click', 'click', 'click'] });
        await rippleDone(page);
    });

    test('type="submit" passé en attribut : remplace type="button"', async ({ page }) => {
        const id = 'btn--envoi-xl';
        const button = benchStage(page, id).getByRole('button', { name: 'Envoyer le message' });
        await expect(button).toHaveAttribute('type', 'submit');
        await button.click();
        expect(await output(page, id)).toEqual({ evenements: ['click'] });
    });

    test('désactivé : attribut disabled, hors de la tabulation, aucun clic émis', async ({ page }) => {
        const id = 'btn--texte-petit-desactive';
        const button = benchStage(page, id).getByRole('button', { name: 'Annuler' });
        await expect(button).toBeDisabled();
        await expect(button).toHaveClass(/app-button--disabled/);
        await button.click({ force: true });
        expect(await output(page, id)).toEqual({ evenements: [] });
        // Tab depuis le bouton précédent : le bouton désactivé est sauté.
        await focusByKeyboard(page, benchStage(page, 'btn--texte-petit').getByRole('button'));
        await page.keyboard.press('Tab');
        await expect(benchStage(page, 'btn--contour-grand').getByRole('button')).toBeFocused();
    });

    test('chargement : disabled, aria-busy, tabindex -1, roue de progression sans valeur, nom gardé', async ({ page }) => {
        const id = 'btn--envoi-xl-chargement';
        const button = benchStage(page, id).getByRole('button');
        await expect(button).toHaveAccessibleName('Envoyer le message');
        await expect(button).toBeDisabled();
        await expect(button).toHaveAttribute('aria-busy', 'true');
        await expect(button).toHaveAttribute('tabindex', '-1');
        await expect(button).toHaveClass(/app-button--loading/);
        const spinner = button.locator('.app-button__loader').getByRole('progressbar');
        await expect(spinner).toHaveCount(1);
        await expect(spinner).not.toHaveAttribute('aria-valuenow', /.*/);
        await expect(spinner).toHaveAttribute('aria-valuemin', '0');
        await expect(spinner).toHaveAttribute('aria-valuemax', '100');
        await button.click({ force: true });
        expect(await output(page, id)).toEqual({ evenements: [] });
    });

    test('lien (href) : balise a, rôle link, sans type ; download et target _blank conservés', async ({ page }) => {
        const link = benchStage(page, 'btn--plat-xl-href').getByRole('link', { name: 'Créer mon compte' });
        await expect(link).toHaveJSProperty('tagName', 'A');
        await expect(link).toHaveAttribute('href', '/auth?tab=register');
        await expect(link).not.toHaveAttribute('type', /.*/);
        await expect(benchStage(page, 'btn--plat-xl-href').getByRole('button')).toHaveCount(0);
        const download = benchStage(page, 'btn--telechargement').getByRole('link', { name: 'Télécharger pour Windows' });
        await expect(download).toHaveAttribute('download', '');
        await expect(download).toHaveAttribute('href', '/downloads/Spendup-Setup.exe');
        const external = benchStage(page, 'btn--bloc-forfaits').getByRole('link', { name: 'Héberger chez Infomaniak' });
        await expect(external).toHaveAttribute('target', '_blank');
        await expect(external).toHaveAttribute('rel', 'noopener noreferrer');
    });

    test('lien du routeur (to) : href résolu, clic → navigation dans l’application, sans rechargement', async ({ page }) => {
        const stage = benchStage(page, 'btn--legal-paire');
        await expect(stage.getByRole('link', { name: 'Retour au site' })).toHaveAttribute('href', '/');
        const link = stage.getByRole('link', { name: 'Conditions d’utilisation' });
        await expect(link).toHaveAttribute('href', '/conditions-utilisation');
        await page.evaluate(() => ((window as Window & { __bancMarqueur?: number }).__bancMarqueur = 1));
        await link.click();
        await expect(page).toHaveURL(/\/conditions-utilisation$/);
        expect(await page.evaluate(() => (window as Window & { __bancMarqueur?: number }).__bancMarqueur)).toBe(1);
    });

    test('lien du routeur (to) : Entrée au clavier navigue aussi', async ({ page }) => {
        const link = benchStage(page, 'btn--contour-xl-to').getByRole('link', { name: 'Voir les tarifs' });
        await expect(link).toHaveAttribute('href', '/tarifs');
        await focusByKeyboard(page, link);
        await page.evaluate(() => ((window as Window & { __bancMarqueur?: number }).__bancMarqueur = 1));
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/tarifs$/);
        expect(await page.evaluate(() => (window as Window & { __bancMarqueur?: number }).__bancMarqueur)).toBe(1);
    });

    test('icônes seules (sélecteur de dates) : nom = aria-label, icône masquée, ordre de tabulation, désactivé sauté', async ({ page }) => {
        const id = 'btn--date-controles';
        const stage = benchStage(page, id);
        const buttons = stage.getByRole('button');
        await expect(buttons).toHaveCount(6);
        const previous = stage.getByRole('button', { name: 'Mois précédent' });
        await expect(previous).toHaveClass(/app-button--icon/);
        await expect(previous.locator('.app-icon')).toHaveAttribute('aria-hidden', 'true');
        // Le nom vient d'aria-label, même quand le bouton affiche un texte (« déc. »).
        const month = stage.getByRole('button', { name: 'Sélectionner un mois, déc.' });
        await expect(month).toHaveText('déc.');
        await expect(stage.getByRole('button', { name: 'Année suivante' })).toBeDisabled();

        await focusByKeyboard(page, previous);
        const order: string[] = [];
        for (let step = 0; step < 5; step += 1) {
            order.push(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? ''));
            await page.keyboard.press('Tab');
        }
        expect(order).toEqual([
            'Mois précédent',
            'Sélectionner un mois, déc.',
            'Mois suivant',
            'Année précédente',
            'Sélectionner une année, 2026'
        ]);
        expect(await stage.evaluate((el) => el.contains(document.activeElement))).toBe(false);
        await month.click();
        await stage.getByRole('button', { name: 'Année précédente' }).click();
        expect(await output(page, id)).toEqual({ evenements: ['mois', 'annee-precedente'] });
    });

    test('bouton du menu : aria-expanded bascule, nom selon l’état, aria-controls ; clic, Entrée, Espace', async ({ page }) => {
        const id = 'btn--burger';
        const button = benchStage(page, id).getByRole('button');
        await expect(button).toHaveAccessibleName('Ouvrir le menu');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(button).toHaveAttribute('aria-controls', 'banc-menu-mobile');
        await button.click();
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await expect(button).toHaveAccessibleName('Fermer le menu');
        expect(await output<{ ouvert: boolean }>(page, id)).toEqual({ ouvert: true });
        await page.keyboard.press('Enter');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await page.keyboard.press(' ');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        expect(await output<{ ouvert: boolean }>(page, id)).toEqual({ ouvert: true });
    });

    test('focus visible : au clavier, :focus-visible et calque .app-button__overlay à 12 % ; au clic, focus sans :focus-visible', async ({
        page
    }) => {
        const button = benchStage(page, 'btn--primaire').getByRole('button');
        const overlay = button.locator('.app-button__overlay');
        await expect(overlay).toHaveCSS('opacity', '0');
        await focusByKeyboard(page, button);
        expect(await matchesFocusVisible(button)).toBe(true);
        await expect(overlay).toHaveCSS('opacity', '0.12');
        await page.keyboard.press('Tab');
        await expect(overlay).toHaveCSS('opacity', '0');

        await button.click();
        await expect(button).toBeFocused();
        expect(await matchesFocusVisible(button)).toBe(false);
        await rippleDone(page);
        await page.mouse.move(0, 0);
        await expect(overlay).toHaveCSS('opacity', '0');
    });

    test('survol : calque .app-button__overlay à 4 % sous la souris', async ({ page }) => {
        const button = benchStage(page, 'btn--texte-petit').getByRole('button');
        const overlay = button.locator('.app-button__overlay');
        await button.hover();
        await expect(overlay).toHaveCSS('opacity', '0.04');
        await page.mouse.move(0, 0);
        await expect(overlay).toHaveCSS('opacity', '0');
    });

    test('onde : un clic et Entrée créent une onde (.kit-ripple__animation), retirée ensuite ; Espace et désactivé, aucune', async ({
        page
    }) => {
        const button = benchStage(page, 'btn--primaire').getByRole('button');
        let count = await watchRipples(button);
        await button.click();
        expect(await count()).toBe(1);
        await page.mouse.move(0, 0);

        count = await watchRipples(button);
        await focusByKeyboard(page, button);
        await page.keyboard.press('Enter');
        expect(await count()).toBe(1);

        // Espace : clic émis mais aucune onde (le composant compare `event.key` à « Space », alors que la touche vaut « »).
        count = await watchRipples(button);
        await page.keyboard.press(' ');
        expect(await count()).toBe(0);

        const disabled = benchStage(page, 'btn--texte-petit-desactive');
        count = await watchRipples(disabled);
        await disabled.getByRole('button').click({ force: true });
        expect(await count()).toBe(0);
        expect(await output(page, 'btn--primaire')).toEqual({ evenements: ['click', 'click', 'click'] });
    });

    test('@mobile toucher : un appui émet un seul click', async ({ page }) => {
        const id = 'btn--texte-petit';
        const button = benchStage(page, id).getByRole('button');
        await button.scrollIntoViewIfNeeded();
        await press(page, button);
        await rippleDone(page);
        expect(await output(page, id)).toEqual({ evenements: ['click'] });
    });

    test('@mobile bouton du menu du site public : masqué dès 1280 px, affiché et basculé au toucher en dessous', async ({ page }) => {
        const id = 'btn--public-burger';
        const button = benchStage(page, id).getByRole('button', { includeHidden: true });
        if (!isPhone(page)) {
            await expect(button).toBeHidden();
            await expect(button).toHaveCSS('display', 'none');
            return;
        }
        await expect(button).toBeVisible();
        await button.scrollIntoViewIfNeeded();
        await press(page, button);
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await expect(button).toHaveAccessibleName('Fermer le menu');
        expect(await output<{ ouvert: boolean }>(page, id)).toEqual({ ouvert: true });
    });
});

test.describe('AppChip', () => {
    test('puce simple : ni focalisable, ni rôle, ni bouton', async ({ page }) => {
        for (const id of ['chip--tonal-arrondi', 'chip--petit-label', 'chip--aide-impots', 'app-chip--tonal-succes']) {
            const chip = benchStage(page, id).locator('.kit-chip');
            await expect(chip, id).not.toHaveAttribute('tabindex', /.*/);
            await expect(chip, id).not.toHaveAttribute('role', /.*/);
            await expect(chip, id).toHaveJSProperty('tagName', 'SPAN');
            await expect(benchStage(page, id).getByRole('button'), id).toHaveCount(0);
        }
    });

    test('AppChip cliquable (notification d’ami) : tabindex 0 sans rôle ; clic, Entrée et Espace émettent click', async ({ page }) => {
        const id = 'app-chip--ami';
        const chip = benchStage(page, id).locator('.kit-chip');
        await expect(chip).toHaveAttribute('tabindex', '0');
        await expect(chip).not.toHaveAttribute('role', /.*/);
        await expect(chip).toHaveClass(/kit-chip--link/);
        await chip.locator('.kit-chip__content').click();
        await rippleDone(page);
        await focusByKeyboard(page, chip);
        expect(await matchesFocusVisible(chip)).toBe(true);
        await page.keyboard.press('Enter');
        await page.keyboard.press(' ');
        await rippleDone(page);
        expect(await output(page, id)).toEqual({ evenements: ['click', 'click', 'click'] });
        await expect(chip).toBeVisible();
    });

    test('AppChip : croix « Fermer » (bouton) ; clic → click:close, update:visible false, dismiss, sans click ; puce retirée', async ({
        page
    }) => {
        const id = 'app-chip--ami';
        const stage = benchStage(page, id);
        const close = stage.getByRole('button', { name: 'Fermer' });
        await expect(close).toHaveAttribute('type', 'button');
        await expect(close.locator('.app-icon')).toHaveAttribute('aria-hidden', 'true');
        await close.click();
        await expect(stage.locator('.kit-chip')).toHaveCount(0);
        expect(await output(page, id)).toEqual({ evenements: ['click:close', 'update:visible false', 'dismiss'] });
    });

    test('AppChip cliquable : Entrée sur la croix émet click (la puce intercepte la touche) et ne ferme pas', async ({ page }) => {
        const id = 'app-chip--ami';
        const stage = benchStage(page, id);
        const chip = stage.locator('.kit-chip');
        const close = stage.getByRole('button', { name: 'Fermer' });
        await focusByKeyboard(page, chip);
        await page.keyboard.press('Tab');
        await expect(close).toBeFocused();
        await page.keyboard.press('Enter');
        await rippleDone(page);
        await expect(chip).toBeVisible();
        expect(await output(page, id)).toEqual({ evenements: ['click'] });
        await page.keyboard.press(' ');
        await rippleDone(page);
        await expect(chip).toBeVisible();
        expect(await output(page, id)).toEqual({ evenements: ['click', 'click'] });
    });

    test('AppChip fermable non cliquable : seule la croix reçoit le focus ; Entrée la ferme, le focus retombe sur body', async ({
        page
    }) => {
        const id = 'app-chip--fermable';
        const stage = benchStage(page, id);
        const chip = stage.locator('.kit-chip');
        await expect(chip).not.toHaveAttribute('tabindex', /.*/);
        const close = stage.getByRole('button', { name: 'Fermer' });
        await focusByKeyboard(page, close);
        expect(await matchesFocusVisible(close)).toBe(true);
        await page.keyboard.press('Enter');
        await expect(chip).toHaveCount(0);
        expect(await output(page, id)).toEqual({ evenements: ['click:close', 'update:visible false', 'dismiss'] });
        expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    });

    test('AppChip contrôlé (v-model:visible) : fermeture → visible false ; réaffichage → nouvelle puce', async ({ page }) => {
        const id = 'app-chip--fermable-controle';
        const stage = benchStage(page, id);
        await stage.getByRole('button', { name: 'Fermer' }).click();
        await expect(stage.locator('.kit-chip')).toHaveCount(0);
        expect(await output<Journal & { visible: boolean }>(page, id)).toEqual({
            visible: false,
            evenements: ['click:close', 'update:visible false', 'dismiss']
        });
        await stage.getByRole('button', { name: 'Réafficher le filtre' }).click();
        await expect(stage.locator('.kit-chip')).toHaveCount(1);
        await expect(stage.getByRole('button', { name: 'Réafficher le filtre' })).toHaveCount(0);
        expect(await output<Journal & { visible: boolean }>(page, id)).toEqual({
            visible: true,
            evenements: ['click:close', 'update:visible false', 'dismiss']
        });
    });

    test('@mobile toucher : un appui sur la croix ferme la puce', async ({ page }) => {
        const id = 'app-chip--fermable';
        const stage = benchStage(page, id);
        const close = stage.getByRole('button', { name: 'Fermer' });
        await close.scrollIntoViewIfNeeded();
        await press(page, close);
        await expect(stage.locator('.kit-chip')).toHaveCount(0);
        expect(await output(page, id)).toEqual({ evenements: ['click:close', 'update:visible false', 'dismiss'] });
    });
});

test.describe('AppAlert', () => {
    test('types : rôle alert, couleur du type, icône masquée ; pas de bouton sans closable', async ({ page }) => {
        const types = [
            ['app-alert--erreur', 'text-error'],
            ['app-alert--avertissement', 'text-warning'],
            ['app-alert--info', 'text-info'],
            ['app-alert--succes', 'text-success']
        ] as const;
        for (const [id, color] of types) {
            const alert = benchStage(page, id).getByRole('alert');
            await expect(alert, id).toHaveCount(1);
            await expect(alert, id).toHaveClass(new RegExp(`\\b${color}\\b`));
            await expect(alert, id).toHaveClass(/kit-alert--variant-tonal/);
            await expect(alert.locator('.kit-alert__prepend .app-icon'), id).toHaveAttribute('aria-hidden', 'true');
            await expect(benchStage(page, id).getByRole('button'), id).toHaveCount(0);
        }
    });

    test('role="note" passé en attribut : remplace le rôle alert (LegacyDisclaimer)', async ({ page }) => {
        const stage = benchStage(page, 'app-alert--note-titre');
        await expect(stage.getByRole('alert')).toHaveCount(0);
        const note = stage.getByRole('note');
        await expect(note).toHaveCount(1);
        await expect(note).toHaveAttribute('data-test', 'legacy-disclaimer');
        await expect(note.locator('strong')).toHaveText('Ce dossier n’est pas un testament');
    });

    test('fermable : croix « Fermer » (AppButton icône x-small) ; clic → update:modelValue false, dismiss ; alerte retirée', async ({
        page
    }) => {
        const id = 'app-alert--fermable';
        const stage = benchStage(page, id);
        const close = stage.getByRole('button', { name: 'Fermer' });
        await expect(close).toHaveClass(/app-button--icon/);
        await expect(close).toHaveClass(/app-button--size-x-small/);
        await expect(close).toHaveClass(/app-button--variant-text/);
        await close.click();
        await expect(stage.getByRole('alert')).toHaveCount(0);
        await expect(stage.locator('.app-alert-wrap')).toHaveCount(0);
        expect(await output(page, id)).toEqual({ evenements: ['update:modelValue false', 'dismiss'] });
    });

    test('fermable au clavier : le lien d’action puis la croix dans l’ordre de tabulation ; Espace ferme', async ({ page }) => {
        const id = 'app-alert--page-fermable';
        const stage = benchStage(page, id);
        const retry = stage.getByRole('button', { name: 'Réessayer' });
        await focusByKeyboard(page, retry);
        await page.keyboard.press('Enter');
        expect(await output(page, id)).toEqual({ evenements: ['reessayer'] });
        await page.keyboard.press('Tab');
        const close = stage.getByRole('button', { name: 'Fermer' });
        await expect(close).toBeFocused();
        expect(await matchesFocusVisible(close)).toBe(true);
        await page.keyboard.press(' ');
        await expect(stage.getByRole('alert')).toHaveCount(0);
        expect(await output(page, id)).toEqual({ evenements: ['reessayer', 'update:modelValue false', 'dismiss'] });
    });

    test('fermeture automatique (dismiss-ms 3000) : barre animée 3 s, puis update:modelValue false et dismiss, alerte retirée', async ({
        page
    }) => {
        const id = 'app-alert--declenchee';
        const stage = benchStage(page, id);
        await expect(stage.getByRole('alert')).toHaveCount(0);
        await stage.getByRole('button', { name: 'Envoyer l’invitation' }).click();
        const alert = stage.getByRole('alert');
        await expect(alert).toBeVisible();
        const bar = stage.locator('.app-alert-wrap__progress');
        await expect(bar).toHaveCSS('animation-duration', '3s');
        await expect(bar).toHaveCSS('animation-name', /app-alert-progress/);
        expect(await output<Journal & { affichee: boolean }>(page, id)).toEqual({ affichee: true, evenements: [] });
        await expect(alert).toHaveCount(0);
        expect(await output<Journal & { affichee: boolean }>(page, id)).toEqual({
            affichee: false,
            evenements: ['update:modelValue false', 'dismiss']
        });
    });

    test('fermeture automatique, visibilité gardée par le parent (model-value) : événements émis, alerte affichée', async ({ page }) => {
        const id = 'app-alert--fermeture-auto';
        await expect
            .poll(async () => (await output(page, id)).evenements, { message: 'événements après 3 s' })
            .toEqual(['update:modelValue false', 'dismiss']);
        await expect(benchStage(page, id).getByRole('alert')).toBeVisible();
        await expect(benchStage(page, id).locator('.app-alert-wrap__progress')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
    });
});

test.describe('AppBadge, progressions, séparateurs', () => {
    test('AppBadge : pastille role status, aria-live polite, aria-atomic, aria-label « Badge » ; nom porté par le bouton', async ({
        page
    }) => {
        const stage = benchStage(page, 'badge--notifications');
        await expect(stage.getByRole('button')).toHaveAccessibleName('Notifications, 3 non lues');
        const badge = stage.getByRole('status');
        await expect(badge).toHaveText('3');
        await expect(badge).toHaveAttribute('aria-live', 'polite');
        await expect(badge).toHaveAttribute('aria-atomic', 'true');
        await expect(badge).toHaveAttribute('aria-label', 'Badge');
        await expect(benchStage(page, 'badge--notifications-nombreuses').getByRole('status')).toHaveText('128');
    });

    test('AppBadge model-value false : pastille présente mais masquée (display none), sans contenu', async ({ page }) => {
        const badge = benchStage(page, 'badge--aucune').locator('.app-badge__badge');
        await expect(badge).toHaveCount(1);
        await expect(badge).toBeHidden();
        await expect(badge).toHaveCSS('display', 'none');
        await expect(badge).toHaveText('');
    });

    test('AppProgressLinear : progressbar 0–100 avec valeur et nom ; indéterminée sans aria-valuenow', async ({ page }) => {
        const values = [
            ['progress-linear--valeur', '45', '5 / 11 parties remplies'],
            ['progress-linear--vide', '0', '0 / 11 parties remplies'],
            ['progress-linear--complete', '100', '11 / 11 parties remplies']
        ] as const;
        for (const [id, now, name] of values) {
            const bar = benchStage(page, id).getByRole('progressbar');
            await expect(bar, id).toHaveAttribute('aria-valuemin', '0');
            await expect(bar, id).toHaveAttribute('aria-valuemax', '100');
            await expect(bar, id).toHaveAttribute('aria-valuenow', now);
            await expect(bar, id).toHaveAttribute('aria-hidden', 'false');
            await expect(bar, id).toHaveAccessibleName(name);
            await expect(bar.locator('.app-progress-linear__determinate'), id).toHaveAttribute('style', new RegExp(`width: ${now}%`));
        }
        const indeterminate = benchStage(page, 'progress-linear--indeterminee').getByRole('progressbar');
        await expect(indeterminate).not.toHaveAttribute('aria-valuenow', /.*/);
        await expect(indeterminate).toHaveAttribute('aria-hidden', 'false');
        await expect(indeterminate).toHaveAccessibleName('');
    });

    test('AppProgressCircular indéterminée : progressbar sans valeur ni nom', async ({ page }) => {
        const spinner = benchStage(page, 'progress-circular--indeterminee').getByRole('progressbar');
        await expect(spinner).not.toHaveAttribute('aria-valuenow', /.*/);
        await expect(spinner).toHaveAccessibleName('');
        await expect(spinner).toHaveCSS('width', '22px');
    });

    test('AppDivider : hr, rôle separator, aria-orientation horizontal', async ({ page }) => {
        const separators = benchStage(page, 'divider--colonne-flexible').getByRole('separator');
        await expect(separators).toHaveCount(2);
        for (const separator of await separators.all()) {
            await expect(separator).toHaveJSProperty('tagName', 'HR');
            await expect(separator).toHaveAttribute('aria-orientation', 'horizontal');
        }
    });
});

test.describe('AppImage, AppAvatar, AppBreadcrumb', () => {
    test('AppImage : enveloppe role img nommée par alt, <img alt> chargée', async ({ page }) => {
        const image = benchStage(page, 'avatar--ami').getByRole('img', { name: 'Marc Dubois' }).first();
        await expect(image).toHaveClass(/app-image/);
        const img = benchStage(page, 'avatar--ami').locator('img');
        await expect(img).toHaveAttribute('alt', 'Marc Dubois');
        expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
        await expect(benchStage(page, 'avatar--catalogue').locator('img')).toHaveCount(1);
        await expect(benchStage(page, 'img--photo-agrandie').getByRole('img', { name: 'Photo de profil' }).first()).toBeVisible();
    });

    test('UserPhotoAvatar : sans user-public-id (notification d’ami), image par défaut quelle que soit la photo', async ({ page }) => {
        const chipImage = benchStage(page, 'app-chip--ami').locator('img');
        await expect(chipImage).toHaveAttribute('src', /user-1-/);
        const withId = benchStage(page, 'avatar--photo').locator('img');
        await expect(withId).toHaveCount(2);
        await expect(withId.first()).toHaveAttribute('src', /user-3-/);
    });

    test('AppBreadcrumb : liste de liens, dernier élément désactivé (aria-disabled, hors tabulation), séparateurs masqués', async ({
        page
    }) => {
        const stage = benchStage(page, 'base-breadcrumb--page');
        await expect(stage.getByRole('heading', { level: 3 })).toHaveText('Comptes');
        const items = stage.getByRole('listitem');
        await expect(items).toHaveCount(3);
        await expect(stage.locator('.kit-breadcrumbs-divider')).toHaveCount(2);
        await expect(stage.locator('.kit-breadcrumbs-divider').first()).toHaveAttribute('aria-hidden', 'true');
        const links = stage.getByRole('link');
        await expect(links).toHaveCount(3);
        await expect(links).toHaveText(['Accueil', 'Finances', 'Comptes']);
        await expect(links.last()).toHaveAttribute('aria-disabled', 'true');
        await expect(links.last()).toHaveAttribute('tabindex', '-1');
        await expect(links.last()).not.toHaveAttribute('aria-current', /.*/);
        // Champ `text` des éléments, inconnu de AppBreadcrumb : recopié tel quel en attribut des <li>.
        await expect(stage.locator('.kit-breadcrumbs-item').first()).toHaveAttribute('text', 'Accueil');
        await focusByKeyboard(page, links.first());
        await page.keyboard.press('Tab');
        await expect(links.nth(1)).toBeFocused();
        await page.keyboard.press('Tab');
        expect(await stage.evaluate((el) => el.contains(document.activeElement))).toBe(false);
    });
});
