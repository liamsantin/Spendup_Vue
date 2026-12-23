import type { Locator, Page } from '@playwright/test';
import {
    ALL_THEMES,
    benchCaseIds,
    benchStage,
    expect,
    forceState,
    openBench,
    snap,
    snapElement,
    sweepSection,
    test,
    type ForcedState
} from '../support/bench';

/**
 * Banc — champs texte : AppTextField, AppTextarea, AppForm, AppLabel, AppAmountRangeFields, AuthPasswordField,
 * OtpDigitsInput (section `src/views/dev/visual-bench/sections/ChampsTexteBench.vue`).
 *
 * - Survol : forcé (protocole de Chromium) sur l'enveloppe `.kit-field` (cible des règles `.kit-field:hover …`) et sur
 *   le contrôle lui-même (flèches d'un champ nombre, icône d'un champ date).
 * - Focus : le champ pose `kit-field--focused` en JavaScript à l'événement `focus` ; on focalise donc réellement le champ
 *   (`locator.focus()`), forcer `:focus` ne suffirait pas.
 * - État ouvert : le filtre « Montant » (AppDropdownFilter + AppAmountRangeFields), contenu téléporté dans `body`
 *   (capture de la page). Les sélecteurs à surcouche (AppDatePicker, AppColorPicker) sont dans leurs familles.
 */

const SECTION = 'ChampsTexteBench';

/** Contrôle de saisie d'un cas : le premier `input` ou `textarea` (une zone auto-grow a une copie cachée après elle). */
function control(page: Page, id: string): Locator {
    return benchStage(page, id).locator('input, textarea').first();
}

/** Racine du premier champ du cas. */
function fieldBox(page: Page, id: string): Locator {
    return benchStage(page, id).locator('.kit-field').first();
}

function themeSlug(theme: string): string {
    return theme.toLowerCase().replace(/_/g, '-');
}

/** Force un état sur plusieurs éléments ; renvoie la fonction qui les rend tous normaux. */
async function forceAll(targets: Locator[], states: ForcedState[]): Promise<() => Promise<void>> {
    const releases: Array<() => Promise<void>> = [];
    for (const target of targets) releases.push(await forceState(target, states));
    return async () => {
        for (const release of releases.reverse()) await release();
    };
}

/** Focalise le contrôle du cas, capture la scène, rend le focus. */
async function snapFocused(page: Page, id: string, name = `${id}--focus`): Promise<void> {
    const input = control(page, id);
    await input.focus();
    await expect(input).toBeFocused();
    await snapElement(benchStage(page, id), name, { aria: false });
    await input.blur();
    await expect(input).not.toBeFocused();
}

/**
 * Cas survolés : contours (gris dans les pages), icône « Vider », flèches du champ nombre, enveloppes maison.
 * Pas de champ désactivé : `.kit-field--disabled` a `pointer-events: none`, il ne reçoit jamais le survol.
 */
const HOVER = [
    'text-field--vide',
    'text-field--rempli',
    'text-field--libelle',
    'text-field--suffixe',
    'text-field--erreur',
    'text-field--lecture-seule',
    'text-field--date',
    'text-field--recherche-remplie',
    'text-field--page-vide',
    'text-field--page-rempli',
    'text-field--page-erreur',
    'text-field--page-recherche-remplie',
    'text-field--tax-form-placeholder',
    'text-field--public-vide',
    'textarea--vide',
    'textarea--page-vide',
    'textarea--public-compteur',
    'label--champ-mot-de-passe',
    'text-field--auth-identifiant',
    'auth-password-field--vide',
    'otp-digits-input--vide',
    'amount-range-fields--vide'
] as const;

/** Cas focalisés : contour épaissi, libellé qui monte, indice, compteur, icône « Vider », défilement d'un texte long. */
const FOCUS = [
    'text-field--vide',
    'text-field--rempli',
    'text-field--placeholder',
    'text-field--libelle',
    'text-field--libelle-placeholder',
    'text-field--libelle-long',
    'text-field--suffixe',
    'text-field--prefixe',
    'text-field--erreur',
    'text-field--erreur-libelle',
    'text-field--indice-au-focus',
    'text-field--compteur',
    'text-field--lecture-seule',
    'text-field--texte-long',
    'text-field--mot-de-passe',
    'text-field--date-vide',
    'text-field--compact',
    'text-field--compact-placeholder',
    'text-field--recherche-remplie',
    'text-field--page-vide',
    'text-field--page-libelle-rempli',
    'text-field--page-erreur',
    'text-field--page-compteur',
    'text-field--page-lecture-seule',
    'text-field--page-recherche-remplie',
    'text-field--tax-form-indice',
    'text-field--tax-form-placeholder',
    'text-field--public-vide',
    'text-field--public-erreur',
    'textarea--vide',
    'textarea--indice-compteur',
    'textarea--compteur-depasse',
    'textarea--page-vide',
    'textarea--page-indice-compteur',
    'textarea--tax-form',
    'textarea--public-compteur',
    'label--champ-mot-de-passe',
    'text-field--auth-identifiant',
    'auth-password-field--vide',
    'otp-digits-input--vide',
    'otp-digits-input--modale',
    'amount-range-fields--vide'
] as const;

/** Focus en sombre : couleurs du contour (primaire, encre claire des pages, erreur). */
const FOCUS_DARK = [
    'text-field--vide',
    'text-field--erreur',
    'text-field--page-vide',
    'textarea--page-vide',
    'otp-digits-input--modale'
] as const;

test.describe('Banc — champs texte', () => {
    test('balayage : cas au repos, 12 thèmes, allemand', async ({ page }) => {
        // 81 cas × 2 thèmes, 12 thèmes de section et l'allemand.
        test.setTimeout(30 * 60_000);
        await sweepSection(page, SECTION);
    });

    test('états forcés : survol', async ({ page }) => {
        await openBench(page, SECTION);
        for (const id of HOVER) {
            const release = await forceAll([fieldBox(page, id), control(page, id)], ['hover']);
            await snapElement(benchStage(page, id), `${id}--hover`, { aria: false });
            await release();
        }
    });

    test('états forcés : bouton Afficher le mot de passe (survol, focus clavier, appui)', async ({ page }) => {
        await openBench(page, SECTION);
        const id = 'auth-password-field--rempli-indice';
        const toggle = benchStage(page, id).getByRole('button', { name: 'Afficher le mot de passe' });
        const states: Record<string, ForcedState[]> = {
            hover: ['hover'],
            'focus-visible': ['focus', 'focus-visible'],
            active: ['active']
        };
        for (const [state, forced] of Object.entries(states)) {
            const release = await forceState(toggle, forced);
            await snapElement(benchStage(page, id), `${id}--bouton-${state}`, { aria: false });
            await release();
        }
    });

    test('focus réel (classe posée par le composant)', async ({ page }) => {
        await openBench(page, SECTION);
        for (const id of FOCUS) await snapFocused(page, id);
    });

    test('focus en sombre', async ({ page }) => {
        await openBench(page, SECTION, { theme: 'DARK_BLUE_THEME' });
        for (const id of FOCUS_DARK) await snapFocused(page, id, `${id}--focus--sombre`);
    });

    test('focus dans les 12 thèmes : contour et libellé en couleur primaire', async ({ page }) => {
        const id = 'text-field--libelle-rempli';
        for (const theme of ALL_THEMES) {
            await openBench(page, SECTION, { theme });
            await snapFocused(page, id, `${id}--focus--${themeSlug(theme)}`);
        }
    });

    test('états après interaction : envoi vide, mot de passe affiché, saisie, champ autofocus', async ({ page }) => {
        await openBench(page, SECTION);

        // AppForm envoyé vide : messages des règles sous chaque champ.
        const form = benchStage(page, 'form--validation');
        await form.getByRole('button', { name: 'Créer un compte' }).click();
        await expect(form.getByText('Saisissez un nom d’utilisateur ou un e-mail.')).toBeVisible();
        await expect(form.getByText(/^Le mot de passe doit contenir/)).toBeVisible();
        await page.mouse.move(0, 0);
        await snapElement(form, 'form--validation--envoye-vide', { aria: true });

        // AuthPasswordField : mot de passe affiché en clair.
        const password = benchStage(page, 'auth-password-field--rempli-indice');
        await password.getByRole('button', { name: 'Afficher le mot de passe' }).click();
        await expect(password.getByRole('button', { name: 'Masquer le mot de passe' })).toBeVisible();
        await page.mouse.move(0, 0);
        await snapElement(password, 'auth-password-field--rempli-indice--visible', { aria: true });

        // OtpDigitsInput : trois chiffres saisis, focus sur la quatrième case.
        const otp = benchStage(page, 'otp-digits-input--vide');
        await control(page, 'otp-digits-input--vide').focus();
        await page.keyboard.type('482');
        await expect(otp.getByRole('textbox', { name: 'Chiffre 4 sur 6' })).toBeFocused();
        await snapElement(otp, 'otp-digits-input--vide--saisie-partielle', { aria: false });
        await page.keyboard.press('Tab');

        // Zone de texte auto-grow : cinq lignes saisies, la zone a grandi.
        const notes = control(page, 'textarea--vide');
        await notes.focus();
        await page.keyboard.type('Ligne 1\nLigne 2\nLigne 3\nLigne 4\nLigne 5');
        await expect(notes).toHaveValue('Ligne 1\nLigne 2\nLigne 3\nLigne 4\nLigne 5');
        await snapElement(benchStage(page, 'textarea--vide'), 'textarea--vide--cinq-lignes', { aria: false });
        await notes.blur();

        // Champ affiché à la demande avec autofocus : il reçoit le focus.
        const auto = benchStage(page, 'text-field--autofocus');
        // L'autofocus attend que le champ soit à l'écran (IntersectionObserver) : la scène est centrée.
        await auto.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await auto.getByRole('button', { name: 'Afficher le champ' }).click();
        await expect(auto.getByRole('textbox', { name: 'Nom du modèle' })).toBeFocused();
        await page.mouse.move(0, 0);
        await snapElement(auto, 'text-field--autofocus--ouvert', { aria: true });
    });

    test('@mobile état ouvert : filtre Montant (AppDropdownFilter), champ rempli puis focalisé', async ({ page }) => {
        await openBench(page, SECTION);
        const id = 'amount-range-fields--menu';
        // Cas en haut de l'écran : le menu s'ouvre dessous, cadrage identique d'un passage à l'autre.
        await page.locator(`[data-bench="${id}"]`).evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await benchStage(page, id)
            .getByRole('button', { name: /Montant/ })
            .click();
        const menu = page.locator('.app-overlay__content:has(.app-dropdown-filter)');
        const min = menu.getByRole('textbox', { name: 'Montant min.' });
        await expect(min).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, `${id}--ouvert`);
        // Champ rempli et focalisé : contour primaire (règles scopées du menu).
        await min.focus();
        await expect(min).toBeFocused();
        await snap(page, `${id}--ouvert--focus`, { aria: false });
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
    });

    test('@mobile cas au repos et focus à 320 px (police 16 px, écran tactile)', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'components-w320', 'À 1280 px, ces cas sont déjà dans le balayage.');
        test.setTimeout(15 * 60_000);
        await openBench(page, SECTION);
        for (const id of await benchCaseIds(page)) {
            await snapElement(benchStage(page, id), `${id}--mobile`, { aria: false });
        }
        for (const id of [
            'text-field--vide',
            'text-field--libelle',
            'text-field--page-vide',
            'text-field--auth-identifiant',
            'text-field--public-vide',
            'textarea--vide',
            'otp-digits-input--vide'
        ]) {
            await snapFocused(page, id, `${id}--focus--mobile`);
        }
    });
});
