import type { Locator, Page } from '@playwright/test';
import {
    benchCaseIds,
    benchStage,
    expect,
    forceState,
    openBench,
    scrollLikeApp,
    snap,
    snapElement,
    sweepSection,
    test,
    type ForcedState
} from '../support/bench';

/**
 * Banc — choix et dates : AppCheckboxField, AppCheckbox, AppSwitch, AppRadioButton, AppDatePicker, AppCalendar à plat,
 * AppColorPicker (section `src/views/dev/visual-bench/sections/ChoixDatesBench.vue`).
 *
 * - Survol des cases, interrupteurs et boutons radio : forcé (protocole de Chromium) sur `.kit-selection-control__input`,
 *   cible de la règle `:hover::before` du composant. Champs date et couleur : vrai survol de la souris (l'icône « Vider »
 *   d'un champ apparaît sur un état posé par le composant en JavaScript, pas sur `:hover`).
 * - Focus clavier : le composant pose `kit-selection-control--focus-visible` (et `kit-field--focused`) en JavaScript à
 *   l'événement `focus` ; le focus est donc réellement amené au clavier (Maj+Tab puis Tab), forcer `:focus` ne suffit pas.
 * - États ouverts (calendrier, panneau de couleur) : contenu téléporté dans `body`, capture de la page. La section
 *   défile dans `<main>` comme les pages de l'application (voir `scrollLikeApp`), et le cas est amené en haut de
 *   l'écran : la surcouche s'ouvre dessous, cadrage identique d'un passage à l'autre.
 * - Horloge figée au 15.12.2026 : « aujourd'hui » (contour) est le 15 décembre 2026.
 */

const SECTION = 'ChoixDatesBench';

/** Cercle (ou piste) d'un contrôle de sélection : cible du survol. */
function controlInput(page: Page, id: string, index = 0): Locator {
    return benchStage(page, id).locator('.kit-selection-control__input').nth(index);
}

/** Surcouche ouverte (menu). */
function openOverlay(page: Page): Locator {
    return page.locator('.app-overlay--active .app-overlay__content');
}

/** Banc ouvert pour les états ouverts (voir `scrollLikeApp`). */
async function openForOverlays(page: Page, options: { theme?: 'BLUE_THEME' | 'DARK_BLUE_THEME' } = {}): Promise<void> {
    await openBench(page, SECTION, options);
    await scrollLikeApp(page, { space: 'after' });
}

/** Amène un cas en haut (ou au centre) de l'écran et renvoie sa scène. */
async function showCase(page: Page, id: string, block: 'start' | 'center' = 'start'): Promise<Locator> {
    await page.locator(`[data-bench="${id}"]`).evaluate((el, where) => el.scrollIntoView({ block: where }), block);
    return benchStage(page, id);
}

/** Onde de clic (v-ripple) terminée : l'élément est retiré à la fin de l'animation. */
async function rippleDone(page: Page): Promise<void> {
    await expect(page.locator('.kit-ripple__animation')).toHaveCount(0);
}

/** Focus amené au clavier (Maj+Tab puis Tab) : `:focus-visible` et les classes de focus du composant. */
async function keyboardFocus(page: Page, target: Locator): Promise<void> {
    await target.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(target).toBeFocused();
}

/** Survol forcé sur `target`, capture de la scène du cas. */
async function snapForced(page: Page, id: string, target: Locator, name: string, states: ForcedState[][]): Promise<void> {
    for (const forced of states) {
        const release = await forceState(target, forced);
        await snapElement(benchStage(page, id), `${name}--${forced.at(-1)}`, { aria: false });
        await release();
    }
}

/** Ouvre le calendrier d'un AppDatePicker par un clic sur son champ. */
async function openDatePicker(page: Page, stage: Locator): Promise<Locator> {
    const field = stage.getByRole('combobox');
    await field.click();
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    const overlay = openOverlay(page);
    await expect(overlay.locator('.app-calendar')).toBeVisible();
    // Flèches du calendrier : un bouton qui devient désactivé (borne atteinte, vue des années) passe son opacité
    // par une transition de 0,28 s ; Chromium la compose à part, et l'icône finale variait d'un niveau de gris
    // d'un passage à l'autre (mesuré, --repeat-each=2). Sans transition, l'état final est le même, rendu à plat.
    await page.addStyleTag({
        content: '.kit-calendar-controls .app-button, .kit-calendar-controls .app-button * { transition: none !important; }'
    });
    await page.mouse.move(0, 0);
    await rippleDone(page);
    return overlay;
}

/**
 * Préréglages du panneau de couleur repeints d'un bloc. Après un choix (préréglage, teinte), Chromium ne repeignait
 * qu'une partie des pastilles et le bord anticrénelé de l'une d'elles changeait d'un passage à l'autre (mesuré :
 * --repeat-each=5, deux rendus en alternance). Masquée puis réaffichée, la rangée est repeinte entière : même rendu,
 * état inchangé (le focus, ailleurs dans le panneau, reste en place).
 */
async function repaintPresets(panel: Locator): Promise<void> {
    await panel.locator('.app-color-picker__presets').evaluate(async (el) => {
        const element = el as HTMLElement;
        const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        element.style.visibility = 'hidden';
        await frame();
        await frame();
        element.style.visibility = '';
    });
}

/**
 * Vue des années posée : KitCalendarYears centre l'année choisie par un défilement unique, lancé par un
 * IntersectionObserver quand la liste entre à l'écran. Ce rappel arrive dans une tâche à part, de quelques
 * dizaines de millisecondes à près d'une demi-seconde après l'insertion de la vue (mesuré sous ralentissement du
 * processeur ×6) : sur une machine chargée, il pouvait tomber après que `settle` eut constaté le repos (deux images
 * sans défilement), et la capture partait avant le défilement ou pendant la fin du fondu de la vue. On attend donc
 * l'état final lui-même : liste défilée, année choisie centrée (ou liste en butée, année en bout de liste).
 */
async function yearsSettled(overlay: Locator): Promise<void> {
    const years = overlay.locator('.kit-calendar-years');
    await expect
        .poll(
            () =>
                years.evaluate((el) => {
                    const active = el.querySelector('.app-button--active');
                    if (!active || el.scrollTop === 0) return false;
                    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) return true;
                    const box = el.getBoundingClientRect();
                    const target = active.getBoundingClientRect();
                    return Math.abs(target.top + target.height / 2 - (box.top + box.height / 2)) <= 1;
                }),
            { message: 'année choisie centrée dans la vue des années' }
        )
        .toBe(true);
}

/** Calendrier d'un champ AppDatePicker posé dans une vraie modale : seul le menu (au-dessus de la modale) est visé. */
async function openModalCalendar(page: Page, field: Locator): Promise<Locator> {
    await field.click();
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    const calendar = page.locator('.app-menu.app-overlay--active .app-overlay__content');
    await expect(calendar.locator('.app-calendar')).toBeVisible();
    await page.addStyleTag({
        content: '.kit-calendar-controls .app-button, .kit-calendar-controls .app-button * { transition: none !important; }'
    });
    await page.mouse.move(0, 0);
    await rippleDone(page);
    return calendar;
}

/** Retour à la seule modale : menu refermé, sa sortie finie. */
async function onlyModalLeft(page: Page): Promise<void> {
    await expect(page.locator('.app-overlay--active')).toHaveCount(1);
    await expect(page.locator('.app-menu .app-overlay__content:visible')).toHaveCount(0);
}

async function closeWithEscape(page: Page): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(page.locator('.app-overlay--active')).toHaveCount(0);
    // Panneau effacé : encore à l'écran, il ferait un second dialogue du même nom au cas suivant.
    await expect(page.locator('.app-overlay__content:visible')).toHaveCount(0);
}

/** Cases, interrupteurs et radios survolés (les désactivés ont `pointer-events: none`). */
const HOVER_SELECTION = [
    'checkbox--compact',
    'checkbox--compact-coche',
    'checkbox--auth-conditions',
    'checkbox--public-consentement',
    'checkbox--public-consentement-erreur',
    'app-checkbox--non-coche',
    'app-checkbox--coche',
    'app-checkbox--indetermine',
    'app-checkbox--sans-libelle',
    'app-checkbox--erreur',
    'app-checkbox--modale-liste',
    'app-switch--ligne-reglage',
    'app-switch--ligne-reglage-inactif',
    'app-switch--libelle',
    'app-switch--sans-libelle',
    'app-switch--modale',
    'app-radio--modale',
    'app-radio--hors-modale',
    'app-radio--sans-selection'
] as const;

/** Contrôles focalisés au clavier : premier contrôle de chaque cas (radio : l'option cochée, porte d'entrée du groupe). */
const FOCUS_SELECTION = [
    'checkbox--compact',
    'checkbox--compact-coche',
    'checkbox--modale-liste',
    'checkbox--auth-conditions',
    'checkbox--public-consentement',
    'checkbox--public-consentement-erreur',
    'app-checkbox--non-coche',
    'app-checkbox--coche',
    'app-checkbox--indetermine',
    'app-checkbox--sans-libelle',
    'app-checkbox--erreur',
    'app-checkbox--modale-liste',
    'app-checkbox--auth-perte',
    'app-switch--ligne-reglage',
    'app-switch--ligne-reglage-inactif',
    'app-switch--libelle',
    'app-switch--sans-libelle',
    'app-switch--modale',
    'app-radio--option-desactivee',
    'app-radio--modale',
    'app-radio--inline',
    'app-radio--hors-modale'
] as const;

/** Champs survolés et focalisés : date et couleur, dans chaque contexte. */
const FIELDS = [
    'app-date-picker--libelle',
    'app-date-picker--placeholder',
    'app-date-picker--rempli',
    'app-date-picker--rempli-effacable',
    'app-date-picker--erreur',
    'app-date-picker--modale',
    'app-date-picker--modale-vide',
    'app-date-picker--page-filtre',
    'app-color-picker--vide',
    'app-color-picker--rempli',
    'app-color-picker--libelle',
    'app-color-picker--modale'
] as const;

/** Focus en sombre : anneau des contrôles, contour du champ. */
const FOCUS_DARK = [
    'checkbox--compact',
    'app-checkbox--coche',
    'app-switch--ligne-reglage',
    'app-radio--modale',
    'app-date-picker--libelle',
    'app-color-picker--modale'
] as const;

/** Premier contrôle focalisable d'un cas (case, interrupteur, radio coché, champ). */
function firstControl(page: Page, id: string): Locator {
    const stage = benchStage(page, id);
    if (id.startsWith('app-radio')) return stage.locator('input:checked');
    return stage.locator('input').first();
}

test.describe('Banc — choix et dates', () => {
    test('balayage : cas au repos, 12 thèmes, allemand', async ({ page }) => {
        // 59 cas × 2 thèmes, 12 thèmes de section et l'allemand.
        test.setTimeout(30 * 60_000);
        await sweepSection(page, SECTION);
    });

    test('états forcés : survol des cases, interrupteurs, radios et du calendrier', async ({ page }) => {
        // Une quarantaine de captures d'éléments : environ 3 min, plus sur une machine chargée.
        test.setTimeout(10 * 60_000);
        await openBench(page, SECTION);
        for (const id of HOVER_SELECTION) {
            await snapForced(page, id, controlInput(page, id), id, [['hover']]);
        }
        // Calendrier à plat : jour, jour du jour, jour choisi, contrôles mois / année, mois et année des vues.
        const days = benchStage(page, 'date-picker--selection');
        await snapForced(
            page,
            'date-picker--selection',
            days.getByRole('button', { name: 'mercredi, 9 décembre 2026' }),
            'date-picker--selection--jour',
            [['hover'], ['focus', 'focus-visible'], ['active']]
        );
        await snapForced(
            page,
            'date-picker--selection',
            days.getByRole('button', { name: /^Aujourd/ }),
            'date-picker--selection--aujourdhui',
            [['hover'], ['focus', 'focus-visible']]
        );
        await snapForced(
            page,
            'date-picker--selection',
            days.getByRole('button', { name: 'jeudi, 3 décembre 2026' }),
            'date-picker--selection--choisi',
            [['hover'], ['focus', 'focus-visible']]
        );
        await snapForced(
            page,
            'date-picker--selection',
            days.getByRole('button', { name: /^Sélectionner un mois/ }),
            'date-picker--selection--bouton-mois',
            [['hover'], ['focus', 'focus-visible'], ['active']]
        );
        await snapForced(
            page,
            'date-picker--selection',
            days.getByRole('button', { name: 'Mois suivant' }),
            'date-picker--selection--mois-suivant',
            [['hover'], ['focus', 'focus-visible'], ['active']]
        );
        await snapForced(
            page,
            'date-picker--mois',
            benchStage(page, 'date-picker--mois').getByRole('button', { name: 'mars' }),
            'date-picker--mois--mois',
            [['hover'], ['focus', 'focus-visible']]
        );
        await snapForced(
            page,
            'date-picker--annees',
            benchStage(page, 'date-picker--annees').getByRole('button', { name: '2027' }),
            'date-picker--annees--annee',
            [['hover'], ['focus', 'focus-visible']]
        );
        // Bouton de la palette (règles CSS :hover et :focus-visible de l'application).
        for (const id of ['app-color-picker--vide', 'app-color-picker--rempli']) {
            const button = benchStage(page, id).getByRole('button', { name: 'Couleur' });
            await snapForced(page, id, button, `${id}--bouton`, [['hover'], ['focus', 'focus-visible'], ['active']]);
        }
    });

    test('focus clavier réel : anneau des contrôles, champ date et couleur focalisés', async ({ page }) => {
        // Une quarantaine de captures d'éléments : environ 3 min, plus sur une machine chargée.
        test.setTimeout(10 * 60_000);
        await openBench(page, SECTION);
        for (const id of FOCUS_SELECTION) {
            const control = firstControl(page, id);
            await keyboardFocus(page, control);
            await expect(benchStage(page, id).locator('.kit-selection-control--focus-visible')).toHaveCount(1);
            await snapElement(benchStage(page, id), `${id}--focus-visible`, { aria: false });
            await control.blur();
        }
        for (const id of FIELDS) {
            const input = benchStage(page, id).locator('input').first();
            await keyboardFocus(page, input);
            await expect(benchStage(page, id).locator('.kit-field--focused')).toHaveCount(1);
            await snapElement(benchStage(page, id), `${id}--focus-visible`, { aria: false });
            await input.blur();
        }
        // Jour du calendrier interactif atteint au clavier.
        const day = benchStage(page, 'date-picker--interactif').getByRole('button', { name: 'jeudi, 10 décembre 2026' });
        await keyboardFocus(page, day);
        await snapElement(benchStage(page, 'date-picker--interactif'), 'date-picker--interactif--jour-focus-visible', { aria: false });
        await day.blur();
    });

    test('focus en sombre', async ({ page }) => {
        await openBench(page, SECTION, { theme: 'DARK_BLUE_THEME' });
        for (const id of FOCUS_DARK) {
            const control = id.includes('picker') ? benchStage(page, id).locator('input').first() : firstControl(page, id);
            await keyboardFocus(page, control);
            await snapElement(benchStage(page, id), `${id}--focus-visible--sombre`, { aria: false });
            await control.blur();
        }
    });

    test('survol réel des champs date et couleur (icône Vider)', async ({ page }) => {
        await openBench(page, SECTION);
        for (const id of FIELDS) {
            const field = benchStage(page, id).locator('.kit-field').first();
            await field.scrollIntoViewIfNeeded();
            await field.hover();
            await snapElement(benchStage(page, id), `${id}--hover`, { aria: false });
            await page.mouse.move(0, 0);
        }
    });

    test('états après interaction : cases cochées au clic, conditions refusées, saisie de couleur', async ({ page }) => {
        await openBench(page, SECTION);

        // Clic sur une case : cochée, onde terminée.
        const compact = benchStage(page, 'checkbox--compact');
        await compact.getByRole('checkbox').click();
        await expect(compact.getByRole('checkbox')).toBeChecked();
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await compact.getByRole('checkbox').blur();
        await snapElement(compact, 'checkbox--compact--coche-au-clic', { aria: true });

        // « Tout cocher » cliqué : plus indéterminé, toutes les lignes cochées.
        const all = benchStage(page, 'app-checkbox--indetermine');
        await all.getByRole('checkbox', { name: 'Tout cocher' }).click();
        await expect(all.getByRole('checkbox', { name: 'Netflix Standard' })).toBeChecked();
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await all.getByRole('checkbox', { name: 'Tout cocher' }).blur();
        await snapElement(all, 'app-checkbox--indetermine--tout-coche', { aria: true });

        // Conditions cochées puis décochées : la règle affiche son message.
        const terms = benchStage(page, 'checkbox--auth-conditions');
        const termsBox = terms.getByRole('checkbox');
        await termsBox.check();
        await termsBox.uncheck();
        await expect(terms.getByText('Vous devez accepter les conditions générales d’utilisation pour créer un compte.')).toBeVisible();
        await termsBox.blur();
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await snapElement(terms, 'checkbox--auth-conditions--refusees', { aria: true });

        // Interrupteur basculé au clic : piste grise, curseur à gauche.
        const sw = benchStage(page, 'app-switch--ligne-reglage');
        await sw.getByRole('checkbox').click();
        await expect(sw.getByRole('checkbox')).not.toBeChecked();
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await sw.getByRole('checkbox').blur();
        await snapElement(sw, 'app-switch--ligne-reglage--bascule', { aria: false });

        // Couleur saisie en trois chiffres : appliquée à la sortie du champ (#AA11BB).
        const color = benchStage(page, 'app-color-picker--vide');
        const hex = color.getByRole('textbox');
        await hex.click();
        await page.keyboard.type('a1b');
        await expect(hex).toHaveValue('a1b');
        await snapElement(color, 'app-color-picker--vide--saisie-courte', { aria: false });
        await hex.blur();
        await expect(hex).toHaveValue('AA11BB');
        await snapElement(color, 'app-color-picker--vide--saisie-appliquee', { aria: false });
    });

    test('AppDatePicker ouvert : jours, mois, années, bornes, choix @mobile', async ({ page }) => {
        await openForOverlays(page);

        // Champ vide avec libellé : vue des jours, aujourd'hui entouré.
        let stage = await showCase(page, 'app-date-picker--libelle');
        let overlay = await openDatePicker(page, stage);
        await snap(page, 'app-date-picker--libelle--ouvert');

        // Survol d'un jour et des contrôles du menu.
        const hoverTargets: Array<[string, Locator]> = [
            ['jour', overlay.getByRole('button', { name: 'mercredi, 9 décembre 2026' })],
            ['aujourdhui', overlay.getByRole('button', { name: /^Aujourd/ })],
            ['annee-suivante', overlay.getByRole('button', { name: 'Année suivante' })]
        ];
        for (const [name, target] of hoverTargets) {
            const release = await forceState(target, ['hover']);
            await snap(page, `app-date-picker--libelle--ouvert--survol-${name}`, { aria: false });
            await release();
        }

        // Vue des mois, puis des années ; un choix ramène à la vue des jours.
        await overlay.getByRole('button', { name: /^Sélectionner un mois/ }).click();
        await expect(overlay.locator('.app-calendar--months')).toBeVisible();
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await snap(page, 'app-date-picker--libelle--ouvert--mois');
        await overlay.getByRole('button', { name: 'mars' }).click();
        await expect(overlay.locator('.app-calendar--month')).toBeVisible();
        await overlay.getByRole('button', { name: /^Sélectionner une année/ }).click();
        await expect(overlay.locator('.app-calendar--year')).toBeVisible();
        await yearsSettled(overlay);
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await snap(page, 'app-date-picker--libelle--ouvert--annees');
        await overlay.getByRole('button', { name: '2025' }).click();
        await expect(overlay.getByRole('button', { name: 'Sélectionner une année, 2025' })).toBeVisible();
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await snap(page, 'app-date-picker--libelle--ouvert--mars-2025', { aria: false });

        // Un jour choisi : menu fermé, date affichée dans le champ.
        await overlay.getByRole('button', { name: 'vendredi, 14 mars 2025' }).click();
        await expect(page.locator('.app-overlay--active')).toHaveCount(0);
        await expect(stage.getByRole('combobox')).toHaveValue('14 mars 2025');
        await page.mouse.move(0, 0);
        await snap(page, 'app-date-picker--libelle--choisi', { aria: false });

        // Réouvert : le jour choisi est en couleur, le calendrier montre son mois.
        overlay = await openDatePicker(page, stage);
        await snap(page, 'app-date-picker--libelle--rouvert', { aria: false });
        await closeWithEscape(page);

        // Max = aujourd'hui (date du relevé) : jours suivants, mois et année suivants désactivés.
        stage = await showCase(page, 'app-date-picker--rempli');
        overlay = await openDatePicker(page, stage);
        await snap(page, 'app-date-picker--rempli--ouvert');
        await overlay.getByRole('button', { name: /^Sélectionner une année/ }).click();
        await expect(overlay.locator('.app-calendar--year')).toBeVisible();
        await yearsSettled(overlay);
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await snap(page, 'app-date-picker--rempli--ouvert--annees', { aria: false });
        await closeWithEscape(page);

        // Min (fin après le début) : mois de la date choisie, puis décembre 2026 et ses jours avant le 10 désactivés.
        stage = await showCase(page, 'app-date-picker--rempli-effacable');
        overlay = await openDatePicker(page, stage);
        await snap(page, 'app-date-picker--rempli-effacable--ouvert', { aria: false });
        for (let step = 0; step < 3; step += 1) {
            await overlay.getByRole('button', { name: 'Mois précédent' }).click();
        }
        await expect(overlay.getByRole('button', { name: 'Sélectionner un mois, déc.' })).toBeVisible();
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await snap(page, 'app-date-picker--rempli-effacable--ouvert--decembre', { aria: false });
        await overlay.getByRole('button', { name: /^Sélectionner un mois/ }).click();
        await expect(overlay.locator('.app-calendar--months')).toBeVisible();
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await snap(page, 'app-date-picker--rempli-effacable--ouvert--mois', { aria: false });
        await closeWithEscape(page);

        // Dans une modale et dans une page (filtre) : même calendrier, champ des contextes.
        for (const id of ['app-date-picker--modale', 'app-date-picker--page-filtre']) {
            stage = await showCase(page, id);
            await openDatePicker(page, stage);
            await snap(page, `${id}--ouvert`, { aria: false });
            await closeWithEscape(page);
        }
    });

    test('AppDatePicker ouvert au milieu de l’écran : le calendrier recouvre le champ à 320 px @mobile', async ({ page }) => {
        // Défaut connu (capturé tel quel) : à 320 px, le calendrier (328 px de large) déborde de l'écran et, quand
        // le champ est au milieu de l'écran, il est remonté pour tenir dans la hauteur et recouvre le champ.
        await openForOverlays(page);
        const stage = await showCase(page, 'app-date-picker--libelle', 'center');
        const overlay = await openDatePicker(page, stage);
        await snap(page, 'app-date-picker--libelle--ouvert-centre', { aria: false });
        await overlay.getByRole('button', { name: /^Sélectionner une année/ }).click();
        await expect(overlay.locator('.app-calendar--year')).toBeVisible();
        await yearsSettled(overlay);
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await snap(page, 'app-date-picker--libelle--ouvert-centre--annees', { aria: false });
        await closeWithEscape(page);
    });

    test('AppColorPicker ouvert : palette, préréglage choisi, teinte, modale @mobile', async ({ page }) => {
        await openForOverlays(page);

        let stage = await showCase(page, 'app-color-picker--vide');
        await stage.getByRole('button', { name: 'Couleur' }).click();
        const panel = page.getByRole('dialog', { name: 'Couleur' });
        await expect(panel).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'app-color-picker--vide--ouvert');

        // Survol des préréglages, du bouton Sans couleur et de Terminé.
        for (const [name, target] of [
            ['preset', panel.getByRole('button', { name: '#10B981' })],
            ['sans-couleur', panel.getByRole('button', { name: 'Sans couleur' })],
            ['termine', panel.getByRole('button', { name: 'Terminé' })],
            ['fermer', panel.getByRole('button', { name: 'Fermer' })]
        ] as const) {
            const release = await forceState(target, ['hover']);
            await snap(page, `app-color-picker--vide--ouvert--survol-${name}`, { aria: false });
            await release();
        }

        // Préréglage choisi : entouré, aperçu et champ mis à jour, panneau toujours ouvert.
        await panel.getByRole('button', { name: '#10B981' }).click();
        await expect(stage.getByRole('textbox')).toHaveValue('10B981');
        await page.mouse.move(0, 0);
        await repaintPresets(panel);
        await snap(page, 'app-color-picker--vide--ouvert--preset', { aria: false });

        // Teinte décalée au clavier (focus visible sur le curseur).
        const hue = panel.getByRole('slider', { name: 'Teinte' });
        await keyboardFocus(page, hue);
        await page.keyboard.press('ArrowRight');
        await expect(stage.getByRole('textbox')).toHaveValue('10B98F');
        await repaintPresets(panel);
        await snap(page, 'app-color-picker--vide--ouvert--teinte', { aria: false });

        // Code hexadécimal du panneau focalisé.
        await keyboardFocus(page, panel.getByRole('textbox', { name: 'Code hexadécimal' }));
        await snap(page, 'app-color-picker--vide--ouvert--code-focus', { aria: false });
        await closeWithEscape(page);

        // Couleur déjà choisie parmi les préréglages, puis dans une modale.
        for (const id of ['app-color-picker--rempli', 'app-color-picker--modale']) {
            stage = await showCase(page, id);
            await stage.getByRole('button', { name: 'Couleur' }).click();
            await expect(page.getByRole('dialog', { name: 'Couleur' })).toBeVisible();
            await page.mouse.move(0, 0);
            await snap(page, `${id}--ouvert`, { aria: false });
            await closeWithEscape(page);
        }
    });

    test('vraies modales (AppModalBase) : calendrier et palette par-dessus la modale, Échap ne ferme qu’eux @mobile', async ({ page }) => {
        await openForOverlays(page);

        // Entretien (VehicleMaintenanceFormModal) : modale seule, calendrier du premier champ, puis Échap.
        let stage = await showCase(page, 'app-date-picker--vraie-modale');
        await stage.getByRole('button', { name: 'Nouvel entretien' }).click();
        let dialog = page.getByRole('dialog', { name: 'Nouvel entretien' });
        await expect(dialog).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'app-date-picker--vraie-modale--modale');
        const fields = dialog.getByRole('combobox');
        await openModalCalendar(page, fields.first());
        await snap(page, 'app-date-picker--vraie-modale--ouvert');
        await page.keyboard.press('Escape');
        await onlyModalLeft(page);
        await expect(fields.first()).toBeFocused();
        await snap(page, 'app-date-picker--vraie-modale--echap', { aria: false });

        // Second champ (vide, min = date de l'entretien) : calendrier sur le mois courant, plus bas dans la modale.
        await openModalCalendar(page, fields.nth(1));
        await snap(page, 'app-date-picker--vraie-modale--prochaine-ouvert', { aria: false });
        await page.keyboard.press('Escape');
        await onlyModalLeft(page);
        await dialog.getByRole('button', { name: 'Annuler' }).click();
        await expect(page.locator('.app-overlay--active')).toHaveCount(0);
        await expect(dialog).toBeHidden();

        // Catégorie (CategoryFormModal) : palette par-dessus la modale, puis Échap.
        stage = await showCase(page, 'app-color-picker--vraie-modale');
        await stage.getByRole('button', { name: 'Nouvelle catégorie' }).click();
        dialog = page.getByRole('dialog', { name: 'Nouvelle catégorie' });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: 'Couleur' }).click();
        await expect(page.getByRole('dialog', { name: 'Couleur' })).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'app-color-picker--vraie-modale--ouvert');
        await page.keyboard.press('Escape');
        await onlyModalLeft(page);
        await snap(page, 'app-color-picker--vraie-modale--echap', { aria: false });
    });

    test('états ouverts en sombre', async ({ page }) => {
        await openForOverlays(page, { theme: 'DARK_BLUE_THEME' });
        let stage = await showCase(page, 'app-date-picker--rempli');
        const overlay = await openDatePicker(page, stage);
        await snap(page, 'app-date-picker--rempli--ouvert--sombre', { aria: false });
        await overlay.getByRole('button', { name: /^Sélectionner un mois/ }).click();
        await expect(overlay.locator('.app-calendar--months')).toBeVisible();
        await page.mouse.move(0, 0);
        await rippleDone(page);
        await snap(page, 'app-date-picker--rempli--ouvert--mois--sombre', { aria: false });
        await closeWithEscape(page);

        stage = await showCase(page, 'app-color-picker--rempli');
        await stage.getByRole('button', { name: 'Couleur' }).click();
        await expect(page.getByRole('dialog', { name: 'Couleur' })).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'app-color-picker--rempli--ouvert--sombre', { aria: false });
        await closeWithEscape(page);
    });

    test('@mobile cas au repos à 320 px (écran tactile)', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'components-w320', 'À 1280 px, ces cas sont déjà dans le balayage.');
        test.setTimeout(15 * 60_000);
        await openBench(page, SECTION);
        for (const id of await benchCaseIds(page)) {
            await snapElement(benchStage(page, id), `${id}--mobile`, { aria: false });
        }
    });
});
