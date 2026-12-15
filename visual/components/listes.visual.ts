import type { Locator, Page } from '@playwright/test';
import {
    benchStage,
    expect,
    forceState,
    openBench,
    snap,
    snapElement,
    snapScrolled,
    sweepSection,
    test,
    type ForcedState
} from '../support/bench';

const SECTION = 'ListesBench';

/** Cas de 272 px : tiennent dans un écran de 320 px (rendus au repos sur téléphone). */
const PHONE_CASES = [
    'v-select--puces-vide',
    'v-select--puces-une',
    'v-select--puces-plusieurs',
    'v-select--puces-desactive',
    'v-autocomplete--vide',
    'v-autocomplete--valeur',
    'v-autocomplete--chargement',
    'v-autocomplete--desactive',
    'app-select--vide',
    'app-select--valeur',
    'app-select--desactive',
    'app-select--erreur',
    'app-select--aide',
    'app-select--libelle-flottant',
    'app-select--recherche',
    'app-select--sans-libelle',
    'app-select--texte-long',
    'app-select--filtre-tous',
    'app-dropdown-filter--panneau',
    'app-choice-list--courte-tous',
    'app-choice-list--courte-choix',
    'app-choice-list--longue',
    'app-board-search--telephone',
    'app-board-search--telephone-valeur'
] as const;

function isPhone(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) < 768;
}

/** Place un cas en haut de l'écran : les menus s'ouvrent dessous, cadrage identique d'un passage à l'autre. */
async function showCase(page: Page, id: string): Promise<Locator> {
    await page.locator(`[data-bench="${id}"]`).evaluate((el) => el.scrollIntoView({ block: 'start' }));
    return benchStage(page, id);
}

/** Onde de clic (v-ripple) terminée : l'élément est retiré à la fin de l'animation. */
async function rippleDone(page: Page): Promise<void> {
    await expect(page.locator('.v-ripple__animation')).toHaveCount(0);
}

/** Survol, focus clavier, appui forcés sur `target`, capture de la scène du cas. */
async function snapForced(page: Page, id: string, target: Locator, name: string, states: ForcedState[][]): Promise<void> {
    for (const forced of states) {
        const release = await forceState(target, forced);
        await snapElement(benchStage(page, id), `${name}--${forced.at(-1)}`, { aria: false });
        await release();
    }
}

/**
 * Parcourt écran par écran la liste qui défile dans `root` (lui-même ou un descendant) : `snapScrolled` avec
 * ce conteneur, repéré par un attribut posé le temps de la capture.
 */
async function snapListScrolled(page: Page, root: Locator, name: string): Promise<void> {
    await root.evaluate((el) => {
        const nodes = [el, ...Array.from(el.querySelectorAll('*'))];
        const target = nodes.find((node) => {
            if (node.scrollHeight <= node.clientHeight + 1) return false;
            if (node.classList.contains('ps')) return true;
            const overflow = getComputedStyle(node).overflowY;
            return overflow === 'auto' || overflow === 'scroll';
        });
        target?.setAttribute('data-listes-defile', '');
    });
    const scroller = page.locator('[data-listes-defile]');
    await expect(scroller).toHaveCount(1);
    await snapScrolled(page, name, { container: scroller });
    await scroller.evaluate((el) => el.removeAttribute('data-listes-defile'));
}

const vSelectMenu = (page: Page) => page.locator('.v-select__content');
const vAutocompleteMenu = (page: Page) => page.locator('.v-autocomplete__content');
const appSelectMenu = (page: Page) => page.locator('.app-select-menu');
const dropdownMenu = (page: Page) => page.locator('.v-overlay__content:has(.app-dropdown-filter)');

async function closeWithEscape(page: Page, menu: Locator): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
}

test.describe('Banc — listes', () => {
    test('balayage : cas au repos, 12 thèmes, allemand', async ({ page }) => {
        test.setTimeout(900_000);
        await sweepSection(page, SECTION);
    });

    test('états forcés : survol, focus clavier, appui', async ({ page }) => {
        test.setTimeout(600_000);
        await openBench(page, SECTION);

        // AppSelect : le contrôle porte le survol et le focus (`:focus-within`), le champ le focus clavier.
        for (const id of ['app-select--vide', 'app-select--valeur', 'app-select--erreur', 'app-select--texte-long']) {
            const stage = benchStage(page, id);
            const control = stage.locator('.app-select__control');
            await snapForced(page, id, control, id, [['hover']]);
            const releaseInput = await forceState(stage.getByRole('combobox'), ['focus', 'focus-visible']);
            const releaseControl = await forceState(control, ['focus-within']);
            await snapElement(stage, `${id}--focus-visible`, { aria: false });
            await releaseControl();
            await releaseInput();
        }

        // v-select / v-autocomplete : survol (CSS) du champ ; le focus Vuetify est une classe posée par JS (test suivant).
        for (const id of [
            'v-select--puces-vide',
            'v-select--puces-une',
            'v-select--libelle-vide',
            'v-select--libelle-valeur',
            'v-select--sans-libelle',
            'v-select--effacable-valeur',
            'v-autocomplete--vide',
            'v-autocomplete--valeur'
        ]) {
            await snapForced(page, id, benchStage(page, id).locator('.v-field'), id, [['hover']]);
        }

        // Croix d'une puce.
        const chipClose = benchStage(page, 'v-select--puces-une').locator('.v-chip__close');
        await snapForced(page, 'v-select--puces-une', chipClose, 'v-select--puces-une--croix', [
            ['hover'],
            ['focus', 'focus-visible'],
            ['active']
        ]);

        // Déclencheurs de filtre : barre d'outils (bouton) et plateau (texte souligné).
        for (const id of ['app-dropdown-filter--defaut', 'app-dropdown-filter--compteur', 'app-dropdown-filter--icone']) {
            const trigger = benchStage(page, id).getByRole('button');
            await snapForced(page, id, trigger, id, [['hover'], ['focus', 'focus-visible'], ['active']]);
        }
        const boardTriggers = benchStage(page, 'app-dropdown-filter--plateau').getByRole('button');
        await snapForced(page, 'app-dropdown-filter--plateau', boardTriggers.first(), 'app-dropdown-filter--plateau--statut', [
            ['hover'],
            ['focus', 'focus-visible'],
            ['active']
        ]);

        // Liste de choix : survol et focus clavier d'une option non choisie.
        for (const id of ['app-choice-list--courte-tous', 'app-choice-list--courte-choix']) {
            const option = benchStage(page, id).getByRole('option').nth(2);
            await snapForced(page, id, option, `${id}--option`, [['hover'], ['focus', 'focus-visible'], ['active']]);
        }

        // Recherche de plateau (≥ 1200 px) : ligne grise au survol, bleue au focus ; bouton d'effacement.
        for (const id of ['app-board-search--vide', 'app-board-search--valeur']) {
            const stage = benchStage(page, id);
            const field = stage.locator('.app-board-search--full');
            await snapForced(page, id, field, id, [['hover']]);
            const releaseInput = await forceState(stage.getByRole('searchbox'), ['focus', 'focus-visible']);
            const releaseField = await forceState(field, ['focus-within']);
            await snapElement(stage, `${id}--focus-visible`, { aria: false });
            await releaseField();
            await releaseInput();
        }
        const clear = benchStage(page, 'app-board-search--valeur').getByRole('button', { name: 'Effacer la recherche' });
        await snapForced(page, 'app-board-search--valeur', clear, 'app-board-search--valeur--effacer', [
            ['hover'],
            ['focus', 'focus-visible'],
            ['active']
        ]);
    });

    test('focus réel : champs Vuetify (classe de focus posée par JS), AppSelect refermé par Échap', async ({ page }) => {
        test.setTimeout(300_000);
        await openBench(page, SECTION);
        for (const id of [
            'v-select--puces-vide',
            'v-select--puces-plusieurs',
            'v-select--libelle-vide',
            'v-select--libelle-valeur',
            'v-select--sans-libelle',
            'v-select--effacable-valeur',
            'v-autocomplete--vide',
            'v-autocomplete--valeur'
        ]) {
            const input = benchStage(page, id).getByRole('combobox');
            await input.focus();
            await expect(benchStage(page, id).locator('.v-field--focused')).toHaveCount(1);
            await snapElement(benchStage(page, id), `${id}--focus`, { aria: false });
            await input.blur();
            await expect(benchStage(page, id).locator('.v-field--focused')).toHaveCount(0);
        }

        // AppSelect : le focus ouvre la liste ; Échap la ferme et laisse le focus dans le champ.
        for (const id of ['app-select--vide', 'app-select--valeur']) {
            const input = benchStage(page, id).getByRole('combobox');
            await input.focus();
            await expect(appSelectMenu(page)).toBeVisible();
            await closeWithEscape(page, appSelectMenu(page));
            await expect(input).toBeFocused();
            await snapElement(benchStage(page, id), `${id}--focus-ferme`, { aria: false });
            await input.blur();
        }
    });

    test('v-select (impôts) : listes ouvertes, survol, choix, liste longue', async ({ page }) => {
        test.setTimeout(600_000);
        await openBench(page, SECTION);
        const menu = vSelectMenu(page);

        // Sans valeur : liste visible, puis un élément survolé.
        let stage = await showCase(page, 'v-select--libelle-vide');
        await stage.locator('.v-field').click();
        await expect(menu.getByRole('option')).toHaveCount(3);
        await snap(page, 'v-select--libelle-vide--ouvert');
        await menu.getByRole('option').nth(1).hover();
        await snap(page, 'v-select--libelle-vide--ouvert--survol');
        await closeWithEscape(page, menu);

        // Avec valeur : élément choisi en surbrillance.
        stage = await showCase(page, 'v-select--libelle-valeur');
        await stage.locator('.v-field').click();
        await expect(menu.getByRole('option', { selected: true })).toBeVisible();
        await snap(page, 'v-select--libelle-valeur--ouvert');
        await closeWithEscape(page, menu);

        // Libellé externe, effaçable.
        for (const id of ['v-select--sans-libelle', 'v-select--effacable-vide', 'v-select--effacable-valeur']) {
            stage = await showCase(page, id);
            await stage.locator('.v-field').click();
            await expect(menu).toBeVisible();
            await snap(page, `${id}--ouvert`);
            await closeWithEscape(page, menu);
        }

        // Après un choix : la liste se ferme, la valeur s'affiche (scène seule).
        stage = await showCase(page, 'v-select--libelle-vide');
        await stage.locator('.v-field').click();
        await menu.getByRole('option').nth(2).click();
        await expect(menu).toHaveCount(0);
        await rippleDone(page);
        await page.mouse.move(0, 0);
        await snapElement(stage, 'v-select--libelle-vide--choisi', { aria: false });

        // Liste longue : ouverte sur l'élément choisi, puis parcourue écran par écran.
        stage = await showCase(page, 'v-select--liste-longue');
        await stage.locator('.v-field').click();
        await expect(menu.getByRole('option', { selected: true })).toBeVisible();
        await snap(page, 'v-select--liste-longue--ouvert');
        await snapListScrolled(page, menu, 'v-select--liste-longue--parcours');
        await closeWithEscape(page, menu);
    });

    test('v-select (puces) : listes ouvertes, cases cochées, choix multiple @mobile', async ({ page }) => {
        test.setTimeout(300_000);
        await openBench(page, SECTION);
        const menu = vSelectMenu(page);

        let stage = await showCase(page, 'v-select--puces-vide');
        await stage.locator('.v-field').click();
        await expect(menu.getByRole('option')).toHaveCount(5);
        await snap(page, 'v-select--puces-vide--ouvert');
        await closeWithEscape(page, menu);

        stage = await showCase(page, 'v-select--puces-plusieurs');
        await stage.locator('.v-field').click();
        await expect(menu.getByRole('option', { selected: true })).toHaveCount(4);
        await snap(page, 'v-select--puces-plusieurs--ouvert');
        await closeWithEscape(page, menu);

        // Choix multiple : la liste reste ouverte, une puce s'ajoute.
        stage = await showCase(page, 'v-select--puces-une');
        await stage.locator('.v-field').click();
        await menu.getByRole('option', { name: 'Compte joint' }).click();
        await expect(stage.locator('.v-chip')).toHaveCount(2);
        await rippleDone(page);
        await snap(page, 'v-select--puces-une--ouvert--choix');
        await closeWithEscape(page, menu);
    });

    test('v-autocomplete : liste, filtre, aucun résultat, chargement @mobile', async ({ page }) => {
        test.setTimeout(300_000);
        await openBench(page, SECTION);
        const menu = vAutocompleteMenu(page);

        let stage = await showCase(page, 'v-autocomplete--vide');
        await stage.locator('.v-field').click();
        await expect(menu.getByRole('option').first()).toBeVisible();
        await snap(page, 'v-autocomplete--vide--ouvert');

        // Saisie : liste filtrée, première proposition en surbrillance (auto-select-first).
        await page.keyboard.type('su');
        await expect(menu.getByRole('option')).toHaveCount(2);
        await snap(page, 'v-autocomplete--vide--filtre');

        await page.keyboard.type('x');
        await expect(menu.getByText('Aucun pays disponible')).toBeVisible();
        await snap(page, 'v-autocomplete--vide--aucun-resultat');
        await closeWithEscape(page, menu);

        stage = await showCase(page, 'v-autocomplete--valeur');
        await stage.locator('.v-field').click();
        await expect(menu.getByRole('option', { selected: true })).toBeVisible();
        await snap(page, 'v-autocomplete--valeur--ouvert');
        await closeWithEscape(page, menu);

        stage = await showCase(page, 'v-autocomplete--chargement');
        await stage.locator('.v-field').click();
        await expect(menu.getByRole('option', { selected: true })).toBeVisible();
        await snap(page, 'v-autocomplete--chargement--ouvert');
        await closeWithEscape(page, menu);

        stage = await showCase(page, 'v-autocomplete--erreur-chargement');
        await stage.locator('.v-field').click();
        await expect(menu.getByText('Impossible de charger la liste des pays.')).toBeVisible();
        await snap(page, 'v-autocomplete--erreur-chargement--ouvert');
        await closeWithEscape(page, menu);
    });

    test('AppSelect : liste ouverte, survol, clavier, choix, recherche, création @mobile', async ({ page }) => {
        test.setTimeout(600_000);
        await openBench(page, SECTION);
        const menu = appSelectMenu(page);

        // Sans valeur : première option active.
        let stage = await showCase(page, 'app-select--vide');
        await stage.locator('.app-select__control').click();
        await expect(menu.getByRole('option')).toHaveCount(6);
        await snap(page, 'app-select--vide--ouvert');
        await menu.getByRole('option').nth(2).hover();
        await snap(page, 'app-select--vide--ouvert--survol');
        await page.mouse.move(0, 0);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        await expect(menu.getByRole('option').nth(2)).toHaveClass(/is-active/);
        await snap(page, 'app-select--vide--ouvert--clavier');
        await closeWithEscape(page, menu);

        // Avec valeur : option choisie (fond bleu + coche).
        stage = await showCase(page, 'app-select--valeur');
        await stage.locator('.app-select__control').click();
        await expect(menu.getByRole('option', { selected: true })).toBeVisible();
        await snap(page, 'app-select--valeur--ouvert');
        await menu.getByRole('option', { name: 'Crypto' }).click();
        await expect(menu).toHaveCount(0);
        await snapElement(stage, 'app-select--valeur--choisi', { aria: false });

        // Libellés longs tronqués.
        stage = await showCase(page, 'app-select--texte-long');
        await stage.locator('.app-select__control').click();
        await expect(menu.getByRole('option')).toHaveCount(3);
        await snap(page, 'app-select--texte-long--ouvert');
        await closeWithEscape(page, menu);

        // Recherche : liste longue (sous-catégories en retrait), défilement, filtre + complétion, création.
        stage = await showCase(page, 'app-select--recherche');
        await stage.locator('.app-select__control').click();
        await expect(menu.getByRole('option')).toHaveCount(16);
        await snap(page, 'app-select--recherche--ouvert');
        await snapListScrolled(page, menu, 'app-select--recherche--parcours');
        await page.keyboard.type('sp');
        await expect(menu.getByRole('option')).toHaveCount(4);
        await expect(stage.locator('.app-select__ghost-rest')).toHaveText('ort');
        await snap(page, 'app-select--recherche--filtre');
        await page.keyboard.type('zzz');
        await expect(menu.getByRole('option')).toHaveCount(0);
        await snap(page, 'app-select--recherche--creation');
        await closeWithEscape(page, menu);

        // Aucun résultat (sans création).
        stage = await showCase(page, 'app-select--aucun-resultat');
        await stage.locator('.app-select__control').click();
        await page.keyboard.type('zzz');
        await expect(menu.getByText('Aucune récurrence ne correspond.')).toBeVisible();
        await snap(page, 'app-select--aucun-resultat--ouvert');
        await closeWithEscape(page, menu);

        // Création sans nom (BudgetForm) : le libellé n'affiche pas la saisie.
        stage = await showCase(page, 'app-select--creation-budget');
        await stage.locator('.app-select__control').click();
        await page.keyboard.type('Vacances d’été');
        await expect(menu.locator('.app-select-menu__create')).toBeVisible();
        await snap(page, 'app-select--creation-budget--creation');
        await closeWithEscape(page, menu);
    });

    test('AppDropdownFilter : menus ouverts, sélection imbriquée, panneau du bas @mobile', async ({ page }) => {
        test.setTimeout(600_000);
        await openBench(page, SECTION);
        const menu = dropdownMenu(page);

        // Barre d'outils, aucun filtre : Réinitialiser désactivé ; puis la liste « Période » ouverte par-dessus.
        let stage = await showCase(page, 'app-dropdown-filter--defaut');
        await stage.getByRole('button', { name: 'Filtrer' }).click();
        await expect(menu.getByRole('button', { name: 'Réinitialiser' })).toBeDisabled();
        await snap(page, 'app-dropdown-filter--defaut--ouvert');
        await menu.locator('.app-select__control').first().click();
        await expect(appSelectMenu(page)).toBeVisible();
        await snap(page, 'app-dropdown-filter--defaut--ouvert--periode');
        await closeWithEscape(page, appSelectMenu(page));
        await expect(menu).toBeVisible();
        await closeWithEscape(page, menu);

        // Filtres actifs : pastille 2, Réinitialiser actif.
        stage = await showCase(page, 'app-dropdown-filter--compteur');
        await stage.getByRole('button', { name: /Filtrer/ }).click();
        await expect(menu.getByRole('button', { name: 'Réinitialiser' })).toBeEnabled();
        await snap(page, 'app-dropdown-filter--compteur--ouvert');
        await closeWithEscape(page, menu);

        // Icône et liste de choix (se ferme au clic dans le contenu).
        stage = await showCase(page, 'app-dropdown-filter--icone');
        await stage.getByRole('button', { name: 'Compte' }).click();
        await expect(menu.getByRole('listbox')).toBeVisible();
        await snap(page, 'app-dropdown-filter--icone--ouvert');
        await menu.getByRole('option', { name: 'Compte joint' }).click();
        await expect(menu).toHaveCount(0);
        await snapElement(stage, 'app-dropdown-filter--icone--choisi', { aria: false });

        // Plateau : déclencheur texte souligné quand ouvert.
        stage = await showCase(page, 'app-dropdown-filter--plateau');
        await stage.getByRole('button', { name: /En revue/ }).click();
        await expect(menu.getByRole('listbox')).toBeVisible();
        await snap(page, 'app-dropdown-filter--plateau--ouvert');
        await closeWithEscape(page, menu);

        // `mobile-sheet` : menu large sur grand écran, panneau du bas sur téléphone.
        stage = await showCase(page, 'app-dropdown-filter--panneau');
        await stage.getByRole('button', { name: /Filtres/ }).click();
        await expect(menu.locator('.app-dropdown-filter--sheet')).toBeVisible();
        await snap(page, 'app-dropdown-filter--panneau--ouvert');
        await menu.locator('.app-select__control').first().click();
        await expect(appSelectMenu(page)).toBeVisible();
        await snap(page, 'app-dropdown-filter--panneau--ouvert--compte');
        await closeWithEscape(page, appSelectMenu(page));
        await closeWithEscape(page, menu);
    });

    test('AppChoiceList : liste longue parcourue', async ({ page }) => {
        await openBench(page, SECTION);
        const stage = benchStage(page, 'app-choice-list--longue');
        const list = stage.getByRole('listbox');
        await list.evaluate((el) => {
            el.scrollTop = el.scrollHeight;
        });
        await snapElement(stage, 'app-choice-list--longue--defile-fin', { aria: false });
    });

    test('états ouverts en sombre', async ({ page }) => {
        test.setTimeout(300_000);
        await openBench(page, SECTION, { theme: 'DARK_BLUE_THEME' });

        let stage = await showCase(page, 'v-select--libelle-valeur');
        await stage.locator('.v-field').click();
        await expect(vSelectMenu(page).getByRole('option', { selected: true })).toBeVisible();
        await snap(page, 'v-select--libelle-valeur--ouvert--sombre', { aria: false });
        await closeWithEscape(page, vSelectMenu(page));

        stage = await showCase(page, 'v-select--puces-plusieurs');
        await stage.locator('.v-field').click();
        await expect(vSelectMenu(page).getByRole('option', { selected: true })).toHaveCount(4);
        await snap(page, 'v-select--puces-plusieurs--ouvert--sombre', { aria: false });
        await closeWithEscape(page, vSelectMenu(page));

        stage = await showCase(page, 'v-autocomplete--valeur');
        await stage.locator('.v-field').click();
        await expect(vAutocompleteMenu(page).getByRole('option', { selected: true })).toBeVisible();
        await snap(page, 'v-autocomplete--valeur--ouvert--sombre', { aria: false });
        await closeWithEscape(page, vAutocompleteMenu(page));

        stage = await showCase(page, 'app-select--valeur');
        await stage.locator('.app-select__control').click();
        await expect(appSelectMenu(page).getByRole('option', { selected: true })).toBeVisible();
        await snap(page, 'app-select--valeur--ouvert--sombre', { aria: false });
        await closeWithEscape(page, appSelectMenu(page));

        stage = await showCase(page, 'app-dropdown-filter--compteur');
        await stage.getByRole('button', { name: /Filtrer/ }).click();
        await expect(dropdownMenu(page)).toBeVisible();
        await snap(page, 'app-dropdown-filter--compteur--ouvert--sombre', { aria: false });
        await closeWithEscape(page, dropdownMenu(page));
    });

    test('téléphone : cas au repos (police tactile 16 px, recherche repliée en icône) @mobile', async ({ page }) => {
        test.skip(!isPhone(page), 'rendu propre au téléphone : le balayage couvre le grand écran');
        test.setTimeout(300_000);
        await openBench(page, SECTION);
        for (const id of PHONE_CASES) {
            await snapElement(benchStage(page, id), `${id}--telephone`);
        }
        await snapForced(
            page,
            'app-board-search--telephone',
            benchStage(page, 'app-board-search--telephone').getByRole('button', { name: 'Rechercher' }),
            'app-board-search--telephone--bouton',
            [['hover'], ['focus', 'focus-visible'], ['active']]
        );
    });

    test('téléphone : recherche de plateau en popover @mobile', async ({ page }) => {
        test.skip(!isPhone(page), 'le popover remplace le champ sous 1200 px seulement');
        await openBench(page, SECTION);
        const popover = page.locator('.su-search-pop');

        let stage = await showCase(page, 'app-board-search--telephone');
        await stage.getByRole('button', { name: 'Rechercher' }).click();
        await expect(popover.getByRole('searchbox')).toBeFocused();
        await snap(page, 'app-board-search--telephone--popover');
        await page.keyboard.type('Swiss');
        await expect(popover.getByRole('button', { name: 'Effacer la recherche' })).toBeVisible();
        await snap(page, 'app-board-search--telephone--popover--saisie');
        await closeWithEscape(page, popover);
        await snapElement(stage, 'app-board-search--telephone--actif', { aria: false });

        stage = await showCase(page, 'app-board-search--telephone-valeur');
        await stage.getByRole('button', { name: 'Rechercher' }).click();
        await expect(popover.getByRole('searchbox')).toHaveValue('Swisscom');
        await snap(page, 'app-board-search--telephone-valeur--popover');
        await closeWithEscape(page, popover);
    });
});
