import type { Locator, Page } from '@playwright/test';
import { benchOutput, benchStage, expect, openBench, test } from '../support/bench';

/**
 * Caractérisation du comportement ACTUEL des listes (v-select, v-autocomplete, AppSelect, AppDropdownFilter,
 * AppChoiceList, AppBoardSearch) : clavier, souris, focus, ARIA, valeurs et événements émis.
 * Ces tests décrivent ce qui se passe aujourd'hui, même quand c'est étrange ; la version maison devra les passer tels quels.
 */

const SECTION = 'ListesBench';

interface BenchValue {
    valeur: unknown;
    evenements: string[];
}

async function output(page: Page, id: string): Promise<BenchValue> {
    return JSON.parse((await benchOutput(page, id).textContent()) ?? 'null') as BenchValue;
}

function isPhone(page: Page): boolean {
    return (page.viewportSize()?.width ?? 1280) < 768;
}

/** Clic hors de toute liste : coin haut gauche, dans la marge de la page (ou sur le voile d'un menu). */
async function clickAside(page: Page): Promise<void> {
    await page.mouse.click(5, 5);
}

const vSelectMenu = (page: Page) => page.locator('.v-select__content');
const vAutocompleteMenu = (page: Page) => page.locator('.v-autocomplete__content');
const appSelectMenu = (page: Page) => page.locator('.app-select-menu');
const dropdownMenu = (page: Page) => page.locator('.v-overlay__content:has(.app-dropdown-filter)');

async function activeOption(input: Locator): Promise<string> {
    const id = await input.getAttribute('aria-activedescendant');
    expect(id, 'aria-activedescendant').toBeTruthy();
    return (await input.page().locator(`[id="${id}"]`).textContent())?.trim() ?? '';
}

test.beforeEach(async ({ page }) => {
    await openBench(page, SECTION);
});

test.describe('v-select simple (impôts)', () => {
    test('au repos : combobox nommée par son libellé, fermée, liste absente', async ({ page }) => {
        const input = benchStage(page, 'v-select--libelle-vide').getByRole('combobox', { name: 'Paiement à rapprocher' });
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        const controls = await input.getAttribute('aria-controls');
        expect(controls).toMatch(/^menu-/);
        await expect(page.locator(`[id="${controls}"]`)).toHaveCount(0);
        await expect(vSelectMenu(page)).toHaveCount(0);
    });

    test('clic : ouvre la liste, une option choisie ferme et émet la valeur', async ({ page }) => {
        const id = 'v-select--libelle-vide';
        const stage = benchStage(page, id);
        const input = stage.getByRole('combobox');
        await stage.locator('.v-field').click();
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator(`[id="${await input.getAttribute('aria-controls')}"]`)).toHaveCount(1);
        const options = vSelectMenu(page).getByRole('listbox').getByRole('option');
        await expect(options).toHaveText([
            'Acompte ICC · 28.02.2026 · CHF 2’400.00',
            'Acompte ICC · 31.03.2026 · CHF 2’400.00',
            'Impôt fédéral direct · 15.04.2026 · CHF 1’180.50'
        ]);
        await expect(options.first()).toBeFocused();
        await options.nth(1).click();
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(input).toBeFocused();
        await expect(stage).toContainText('Acompte ICC · 31.03.2026');
        expect(await output(page, id)).toEqual({ valeur: 'tx-icc-2', evenements: ['update:modelValue "tx-icc-2"'] });
    });

    test('clavier : Entrée ouvre sur l’option choisie, flèches en boucle, Entrée choisit, le focus revient au champ', async ({ page }) => {
        const id = 'v-select--sans-libelle';
        const input = benchStage(page, id).getByRole('combobox', { name: 'Document' });
        await input.focus();
        await page.keyboard.press('Enter');
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        const options = vSelectMenu(page).getByRole('option');
        await expect(options).toHaveCount(4);
        await expect(options.nth(0)).toBeFocused();
        await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
        await page.keyboard.press('ArrowUp');
        await expect(options.nth(3)).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(options.nth(0)).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        await expect(options.nth(2)).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(input).toBeFocused();
        expect(await output(page, id)).toEqual({
            valeur: 'intermediateStatement',
            evenements: ['update:modelValue "intermediateStatement"']
        });
    });

    test('clavier : Espace et flèche bas ouvrent aussi la liste', async ({ page }) => {
        const input = benchStage(page, 'v-select--sans-libelle').getByRole('combobox');
        await input.focus();
        await page.keyboard.press(' ');
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(input).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(input).toHaveAttribute('aria-expanded', 'true');
    });

    test('Échap : ferme la liste, rend le focus au champ, valeur inchangée', async ({ page }) => {
        const id = 'v-select--libelle-valeur';
        const stage = benchStage(page, id);
        const input = stage.getByRole('combobox');
        await stage.locator('.v-field').click();
        const selected = vSelectMenu(page).getByRole('option', { selected: true });
        await expect(selected).toHaveText('Acompte ICC · 28.02.2026 · CHF 2’400.00');
        await expect(selected).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(input).toBeFocused();
        expect(await output(page, id)).toEqual({ valeur: 'tx-icc-1', evenements: [] });
    });

    test('Tab dans la liste ouverte : ferme la liste', async ({ page }) => {
        const id = 'v-select--sans-libelle';
        const input = benchStage(page, id).getByRole('combobox');
        await input.focus();
        await page.keyboard.press('Enter');
        await expect(vSelectMenu(page).getByRole('option').first()).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(input).toBeFocused();
        expect(await output(page, id)).toEqual({ valeur: 'assessment', evenements: [] });
    });

    test('clic à côté : ferme sans choisir', async ({ page }) => {
        const id = 'v-select--libelle-valeur';
        const stage = benchStage(page, id);
        await stage.locator('.v-field').click();
        await expect(vSelectMenu(page)).toBeVisible();
        await clickAside(page);
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(stage.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false');
        expect(await output(page, id)).toEqual({ valeur: 'tx-icc-1', evenements: [] });
    });

    test('effaçable : la croix « Vider <libellé> » émet null sans ouvrir la liste', async ({ page }) => {
        const id = 'v-select--libelle-valeur';
        const stage = benchStage(page, id);
        const clear = stage.getByRole('button', { name: 'Vider Paiement à rapprocher' });
        await expect(clear).toHaveAttribute('tabindex', '-1');
        await clear.click();
        await expect.poll(() => output(page, id)).toEqual({ valeur: null, evenements: ['update:modelValue null'] });
        await expect(stage.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false');
        await expect(vSelectMenu(page)).toHaveCount(0);
    });

    test('effaçable, libellé externe : la croix s’appelle seulement « Vider »', async ({ page }) => {
        const id = 'v-select--effacable-valeur';
        const clear = benchStage(page, id).getByRole('button', { name: 'Vider', exact: true });
        await expect(clear).toHaveAttribute('aria-label', 'Vider ');
        await clear.click();
        await expect.poll(() => output(page, id)).toEqual({ valeur: null, evenements: ['update:modelValue null'] });
    });

    test('effaçable : Retour arrière dans le champ vide la valeur', async ({ page }) => {
        const id = 'v-select--effacable-valeur';
        await benchStage(page, id).getByRole('combobox').focus();
        await page.keyboard.press('Backspace');
        await expect.poll(() => output(page, id)).toEqual({ valeur: null, evenements: ['update:modelValue null'] });
    });

    test('liste fermée : une lettre choisit le premier libellé qui commence par elle, sans ouvrir', async ({ page }) => {
        const id = 'v-select--libelle-vide';
        const input = benchStage(page, id).getByRole('combobox');
        await input.focus();
        await page.keyboard.press('i');
        await expect.poll(() => output(page, id)).toEqual({ valeur: 'tx-ifd', evenements: ['update:modelValue "tx-ifd"'] });
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(vSelectMenu(page)).toHaveCount(0);
    });
});

test.describe('v-select multiple à puces', () => {
    test('liste multiple : aria-multiselectable, cases, la liste reste ouverte, un second clic retire', async ({ page }) => {
        const id = 'v-select--puces-une';
        const stage = benchStage(page, id);
        await stage.locator('.v-field').click();
        const listbox = vSelectMenu(page).getByRole('listbox');
        await expect(listbox).toHaveAttribute('aria-multiselectable', 'true');
        const options = listbox.getByRole('option');
        await expect(options).toHaveText(['Compte courant', 'Compte épargne', 'Compte joint', 'Carte Visa', 'Pilier 3a']);
        await expect(listbox.getByRole('option', { selected: true })).toHaveText(['Compte courant']);
        await options.nth(1).click();
        await expect(listbox).toBeVisible();
        await expect(stage.locator('.v-chip')).toHaveText(['Compte courant', 'Compte épargne']);
        await options.nth(0).click();
        await expect(stage.locator('.v-chip')).toHaveText(['Compte épargne']);
        expect(await output(page, id)).toEqual({
            valeur: ['cpt-epargne'],
            evenements: ['update:modelValue ["cpt-courant","cpt-epargne"]', 'update:modelValue ["cpt-epargne"]']
        });
        await page.keyboard.press('Escape');
        await expect(vSelectMenu(page)).toHaveCount(0);
    });

    test('croix d’une puce (« Fermer ») : retire la valeur sans ouvrir la liste', async ({ page }) => {
        const id = 'v-select--puces-plusieurs';
        const stage = benchStage(page, id);
        const closes = stage.getByRole('button', { name: 'Fermer' });
        await expect(closes).toHaveCount(4);
        await closes.nth(2).click();
        await expect(stage.locator('.v-chip')).toHaveText(['Compte courant', 'Compte épargne', 'Pilier 3a']);
        await expect(stage.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false');
        expect(await output(page, id)).toEqual({
            valeur: ['cpt-courant', 'cpt-epargne', 'cpt-3a'],
            evenements: ['update:modelValue ["cpt-courant","cpt-epargne","cpt-3a"]']
        });
    });

    test('croix au clavier : Entrée sur la croix retire la puce', async ({ page }) => {
        const id = 'v-select--puces-plusieurs';
        const stage = benchStage(page, id);
        await stage.getByRole('button', { name: 'Fermer' }).first().focus();
        await page.keyboard.press('Enter');
        await expect(stage.locator('.v-chip')).toHaveText(['Compte épargne', 'Compte joint', 'Pilier 3a']);
        expect((await output(page, id)).valeur).toEqual(['cpt-epargne', 'cpt-joint', 'cpt-3a']);
    });

    test('désactivé : champ inactif, puces sans croix, le clic n’ouvre rien', async ({ page }) => {
        const id = 'v-select--puces-desactive';
        const stage = benchStage(page, id);
        await expect(stage.getByRole('combobox')).toBeDisabled();
        await expect(stage.getByRole('button', { name: 'Fermer' })).toHaveCount(0);
        await stage.locator('.v-field').click();
        await expect(vSelectMenu(page)).toHaveCount(0);
        expect(await output(page, id)).toEqual({ valeur: ['cpt-courant', 'cpt-joint'], evenements: [] });
    });

    test('sans valeur : texte d’aide « Tous les comptes », nom donné par le <label for>', async ({ page }) => {
        const input = benchStage(page, 'v-select--puces-vide').getByRole('combobox', { name: 'Comptes' });
        await expect(input).toHaveAttribute('placeholder', 'Tous les comptes');
    });
});

test.describe('v-autocomplete (pays)', () => {
    test('saisie : filtre « contient » (casse ignorée), première proposition active, Entrée la choisit', async ({ page }) => {
        const id = 'v-autocomplete--vide';
        const stage = benchStage(page, id);
        const input = stage.getByRole('combobox', { name: 'Pays' });
        await input.click();
        await page.keyboard.type('SU');
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        const options = vAutocompleteMenu(page).getByRole('option');
        await expect(options).toHaveText(['Suède', 'Suisse']);
        await expect(options.first()).toHaveClass(/v-list-item--active/);
        await page.keyboard.press('Enter');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(input).toHaveValue('Suède');
        expect(await output(page, id)).toEqual({ valeur: 20, evenements: ['update:modelValue 20'] });
    });

    test('saisie : les accents comptent (« etats » ne trouve pas « États-Unis »)', async ({ page }) => {
        const input = benchStage(page, 'v-autocomplete--vide').getByRole('combobox');
        await input.click();
        await page.keyboard.type('etats');
        await expect(vAutocompleteMenu(page).getByRole('option')).toHaveCount(0);
        await expect(vAutocompleteMenu(page)).toContainText('Aucun pays disponible');
        await page.keyboard.press('Control+A');
        await page.keyboard.type('états');
        await expect(vAutocompleteMenu(page).getByRole('option')).toHaveText(['États-Unis']);
    });

    test('flèche bas : entre dans la liste filtrée', async ({ page }) => {
        const input = benchStage(page, 'v-autocomplete--vide').getByRole('combobox');
        await input.click();
        await page.keyboard.type('fr');
        const options = vAutocompleteMenu(page).getByRole('option');
        await expect(options).toHaveText(['France']);
        await page.keyboard.press('ArrowDown');
        await expect(options.first()).toBeFocused();
    });

    test('liste vide : « Aucun pays disponible », ou le message d’échec de chargement', async ({ page }) => {
        await benchStage(page, 'v-autocomplete--vide').getByRole('combobox').click();
        await page.keyboard.type('xyz');
        await expect(vAutocompleteMenu(page)).toContainText('Aucun pays disponible');
        await clickAside(page);
        await expect(vAutocompleteMenu(page)).toHaveCount(0);

        await benchStage(page, 'v-autocomplete--erreur-chargement').getByRole('combobox').click();
        await expect(vAutocompleteMenu(page)).toContainText('Impossible de charger la liste des pays.');
        await expect(vAutocompleteMenu(page).getByRole('option')).toHaveCount(0);
    });

    test('effacement : la croix « Vider » émet null', async ({ page }) => {
        const id = 'v-autocomplete--valeur';
        const stage = benchStage(page, id);
        await stage.getByRole('button', { name: 'Vider', exact: true }).click();
        await expect.poll(() => output(page, id)).toEqual({ valeur: null, evenements: ['update:modelValue null'] });
    });

    test('Échap ferme ; clic à côté : saisie abandonnée, le pays choisi reste', async ({ page }) => {
        const id = 'v-autocomplete--valeur';
        const stage = benchStage(page, id);
        const input = stage.getByRole('combobox');
        await input.click();
        await expect(input).toHaveValue('Suisse');
        await page.keyboard.press('Control+A');
        await page.keyboard.type('fra');
        await expect(vAutocompleteMenu(page).getByRole('option')).toHaveText(['France']);
        await page.keyboard.press('Escape');
        await expect(vAutocompleteMenu(page)).toHaveCount(0);
        await expect(input).toBeFocused();
        await clickAside(page);
        await expect(input).not.toBeFocused();
        await expect(stage).toContainText('Suisse');
        expect(await output(page, id)).toEqual({ valeur: 21, evenements: [] });
    });

    test('chargement : barre de progression ; liste pas chargée : champ désactivé', async ({ page }) => {
        await expect(benchStage(page, 'v-autocomplete--chargement').getByRole('progressbar')).toHaveCount(1);
        const disabled = benchStage(page, 'v-autocomplete--desactive');
        await expect(disabled.getByRole('combobox')).toBeDisabled();
        await disabled.locator('.v-field').click();
        await expect(vAutocompleteMenu(page)).toHaveCount(0);
    });
});

test.describe('AppSelect', () => {
    test('au repos : combobox (APG) nommée par son libellé, sans liste ni option active', async ({ page }) => {
        const input = benchStage(page, 'app-select--valeur').getByRole('combobox', { name: 'Type' });
        await expect(input).toHaveValue('Véhicule');
        await expect(input).toHaveAttribute('aria-haspopup', 'listbox');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(input).toHaveAttribute('aria-autocomplete', 'both');
        await expect(input).toHaveAttribute('autocomplete', 'off');
        await expect(input).toHaveAttribute('maxlength', '100');
        await expect(input).not.toHaveAttribute('aria-controls', /.*/);
        await expect(input).not.toHaveAttribute('aria-activedescendant', /.*/);
        await expect(input).not.toHaveAttribute('aria-invalid', /.*/);
        await expect(appSelectMenu(page)).toHaveCount(0);
    });

    test('focus : ouvre la liste, option active = valeur choisie, texte sélectionné', async ({ page }) => {
        const input = benchStage(page, 'app-select--valeur').getByRole('combobox');
        await input.focus();
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        const listbox = appSelectMenu(page).getByRole('listbox', { name: 'Type' });
        await expect(listbox).toBeVisible();
        await expect(input).toHaveAttribute('aria-controls', (await listbox.getAttribute('id')) ?? '');
        expect(await activeOption(input)).toBe('Véhicule');
        await expect(listbox.getByRole('option', { selected: true })).toHaveText('Véhicule');
        expect(await input.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, 8]);
        await expect(input).toBeFocused();
    });

    test('flèches : option active en boucle (aria-activedescendant), Entrée choisit et ferme', async ({ page }) => {
        const id = 'app-select--valeur';
        const input = benchStage(page, id).getByRole('combobox');
        await input.focus();
        await page.keyboard.press('ArrowUp');
        expect(await activeOption(input)).toBe('Autre');
        await page.keyboard.press('ArrowDown');
        expect(await activeOption(input)).toBe('Véhicule');
        await page.keyboard.press('ArrowDown');
        expect(await activeOption(input)).toBe('Immobilier');
        await page.keyboard.press('Enter');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(input).toHaveValue('Immobilier');
        await expect(input).toBeFocused();
        expect(await output(page, id)).toEqual({ valeur: 'immobilier', evenements: ['update:modelValue "immobilier"'] });
    });

    test('Échap : ferme, remet le libellé de la valeur, n’émet rien', async ({ page }) => {
        const id = 'app-select--valeur';
        const input = benchStage(page, id).getByRole('combobox');
        await input.focus();
        await page.keyboard.type('cry');
        await expect(appSelectMenu(page).getByRole('option')).toHaveText(['Crypto']);
        await page.keyboard.press('Escape');
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(input).toHaveValue('Véhicule');
        await expect(input).toBeFocused();
        expect(await output(page, id)).toEqual({ valeur: 'vehicule', evenements: [] });
    });

    test('saisie : filtre sans accents ni casse ; complétion fantôme si un libellé commence par la saisie', async ({ page }) => {
        const stage = benchStage(page, 'app-select--recherche');
        const input = stage.getByRole('combobox', { name: 'Ma catégorie' });
        await input.focus();
        await page.keyboard.type('ENERG');
        await expect(appSelectMenu(page).getByRole('option')).toHaveText(['↳ Énergie']);
        await expect(stage.locator('.app-select__ghost')).toHaveCount(0);
        await page.keyboard.press('Control+A');
        await page.keyboard.type('spo');
        await expect(appSelectMenu(page).getByRole('option')).toHaveText([
            'Transports',
            '↳ Sport',
            '↳ Sports d’hiver',
            '↳ Transports publics'
        ]);
        await expect(stage.locator('.app-select__ghost-rest')).toHaveText('rt');
        expect(await activeOption(input)).toBe('↳ Sport');
    });

    test('Tab accepte la complétion, ferme et laisse partir le focus', async ({ page }) => {
        const id = 'app-select--recherche';
        const input = benchStage(page, id).getByRole('combobox');
        await input.focus();
        await page.keyboard.type('spo');
        await page.keyboard.press('Tab');
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(input).toHaveValue('↳ Sport');
        await expect(input).not.toBeFocused();
        expect(await output(page, id)).toEqual({ valeur: 'cat-sport', evenements: ['update:modelValue "cat-sport"'] });
    });

    test('Entrée accepte la complétion', async ({ page }) => {
        const id = 'app-select--recherche';
        const input = benchStage(page, id).getByRole('combobox');
        await input.focus();
        await page.keyboard.type('res');
        await page.keyboard.press('Enter');
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(input).toHaveValue('↳ Restaurants');
        expect(await output(page, id)).toEqual({ valeur: 'cat-restaurants', evenements: ['update:modelValue "cat-restaurants"'] });
    });

    test('aucun résultat : message sous la liste vide, rien n’est émis', async ({ page }) => {
        const id = 'app-select--aucun-resultat';
        const input = benchStage(page, id).getByRole('combobox', { name: 'Récurrence' });
        await input.focus();
        await page.keyboard.type('zzz');
        await expect(appSelectMenu(page).getByRole('option')).toHaveCount(0);
        await expect(appSelectMenu(page)).toContainText('Aucune récurrence ne correspond.');
        await page.keyboard.press('Escape');
        await expect(input).toHaveValue('Aucune');
        expect(await output(page, id)).toEqual({ valeur: '', evenements: [] });
    });

    test('création : « Nouvelle catégorie » à l’ouverture (nom vide), « Créer « saisie » » pendant une recherche', async ({ page }) => {
        const id = 'app-select--recherche';
        const input = benchStage(page, id).getByRole('combobox');
        await input.focus();
        await appSelectMenu(page).getByRole('button', { name: 'Nouvelle catégorie' }).click();
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(input).toBeFocused();
        await page.keyboard.type('Vacances d’été');
        await appSelectMenu(page).getByRole('button', { name: 'Créer « Vacances d’été »' }).click();
        await expect(appSelectMenu(page)).toHaveCount(0);
        expect(await output(page, id)).toEqual({ valeur: '', evenements: ['create ""', 'create "Vacances d’été"'] });
    });

    test('création (BudgetForm) : le libellé nommé a perdu « {name} » et affiche « Créer «  » »', async ({ page }) => {
        const id = 'app-select--creation-budget';
        const input = benchStage(page, id).getByRole('combobox', { name: 'Catégorie' });
        await input.focus();
        await page.keyboard.type('Vacances d’été');
        const create = appSelectMenu(page).locator('.app-select-menu__create');
        await expect(create).toHaveText('Créer «  »');
        await create.click();
        expect(await output(page, id)).toEqual({ valeur: '', evenements: ['create "Vacances d’été"'] });
    });

    test('clic à côté : la saisie est validée (libellé exact, sinon complétion)', async ({ page }) => {
        const id = 'app-select--valeur';
        const input = benchStage(page, id).getByRole('combobox');
        await input.focus();
        await page.keyboard.type('CRYPTO');
        await clickAside(page);
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(input).toHaveValue('Crypto');
        await input.focus();
        await page.keyboard.type('imm');
        await clickAside(page);
        await expect(input).toHaveValue('Immobilier');
        expect(await output(page, id)).toEqual({
            valeur: 'immobilier',
            evenements: ['update:modelValue "crypto"', 'update:modelValue "immobilier"']
        });
    });

    test('clic à côté : saisie sans correspondance, le libellé revient sans émettre', async ({ page }) => {
        const id = 'app-select--valeur';
        const input = benchStage(page, id).getByRole('combobox');
        await input.focus();
        await page.keyboard.type('zzz');
        await clickAside(page);
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(input).toHaveValue('Véhicule');
        expect(await output(page, id)).toEqual({ valeur: 'vehicule', evenements: [] });
    });

    test('souris : clic ouvre, clic sur une option choisit, second clic sur le champ ferme', async ({ page }) => {
        const id = 'app-select--vide';
        const stage = benchStage(page, id);
        const input = stage.getByRole('combobox');
        await expect(input).toHaveAttribute('placeholder', 'Type');
        await stage.locator('.app-select__control').click();
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        expect(await activeOption(input)).toBe('Véhicule');
        await appSelectMenu(page).getByRole('option', { name: 'Objet de valeur' }).click();
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(input).toHaveValue('Objet de valeur');
        await expect(input).toBeFocused();
        await stage.locator('.app-select__control').click();
        await expect(appSelectMenu(page)).toBeVisible();
        await stage.locator('.app-select__control').click();
        await expect(appSelectMenu(page)).toHaveCount(0);
        expect(await output(page, id)).toEqual({ valeur: 'objetValeur', evenements: ['update:modelValue "objetValeur"'] });
    });

    test('Tab sans complétion : le focus part, la liste reste ouverte jusqu’au prochain clic', async ({ page }) => {
        const id = 'app-select--filtre-tous';
        const input = benchStage(page, id).getByRole('combobox', { name: 'Compte' });
        await input.focus();
        await expect(appSelectMenu(page)).toBeVisible();
        await page.keyboard.press('Tab');
        await expect(benchStage(page, 'app-dropdown-filter--defaut').getByRole('button', { name: 'Filtrer' })).toBeFocused();
        await expect(appSelectMenu(page)).toBeVisible();
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        await clickAside(page);
        await expect(appSelectMenu(page)).toHaveCount(0);
        expect(await output(page, id)).toEqual({ valeur: '', evenements: [] });
    });

    test('erreur : aria-invalid et message relié par aria-describedby (zone vivante)', async ({ page }) => {
        const input = benchStage(page, 'app-select--erreur').getByRole('combobox', { name: 'Compte' });
        await expect(input).toHaveAttribute('aria-invalid', 'true');
        const details = page.locator(`[id="${await input.getAttribute('aria-describedby')}"]`);
        await expect(details).toHaveText('Choisissez un compte.');
        await expect(details).toHaveAttribute('aria-live', 'polite');
        await expect(input).toHaveAccessibleDescription('Choisissez un compte.');
    });

    test('aide persistante : reliée par aria-describedby', async ({ page }) => {
        const input = benchStage(page, 'app-select--aide').getByRole('combobox', { name: 'Compte de référence' });
        await expect(input).toHaveAccessibleDescription('Le solde projeté ne tient compte que de ce compte.');
        await expect(benchStage(page, 'app-select--valeur').getByRole('combobox')).not.toHaveAttribute('aria-describedby', /.*/);
    });

    test('désactivé : champ inactif, aria-required, le clic n’ouvre pas', async ({ page }) => {
        const id = 'app-select--desactive';
        const stage = benchStage(page, id);
        const input = stage.getByRole('combobox', { name: 'Devise' });
        await expect(input).toBeDisabled();
        await expect(input).toHaveAttribute('aria-required', 'true');
        await expect(input).toHaveAccessibleDescription('La devise ne peut plus être modifiée après la création du compte.');
        await stage.locator('.app-select__control').click();
        await expect(appSelectMenu(page)).toHaveCount(0);
        expect(await output(page, id)).toEqual({ valeur: 'CHF', evenements: [] });
    });

    test('sans libellé : nom donné par le <label for> externe', async ({ page }) => {
        const input = benchStage(page, 'app-select--sans-libelle').getByRole('combobox', { name: 'Devise' });
        await expect(input).not.toHaveAttribute('aria-label', /.*/);
        await expect(input).toHaveValue('CHF');
    });

    test('placement : sous le champ sur grand écran, panneau du bas pleine largeur sur téléphone @mobile', async ({ page }) => {
        const stage = benchStage(page, 'app-select--vide');
        await stage.locator('.app-select__control').click();
        const surface = appSelectMenu(page);
        await expect(surface).toBeVisible();
        const box = await surface.boundingBox();
        const field = await stage.locator('.app-select__control').boundingBox();
        const viewport = page.viewportSize();
        expect(box && field && viewport).toBeTruthy();
        if (!box || !field || !viewport) return;
        if (isPhone(page)) {
            expect(Math.round(box.x)).toBe(0);
            expect(Math.round(box.width)).toBe(viewport.width);
            expect(Math.round(box.y + box.height)).toBe(viewport.height);
        } else {
            expect(box.y).toBeGreaterThan(field.y + field.height);
            expect(Math.round(box.x)).toBe(Math.round(field.x));
        }
    });
});

test.describe('AppDropdownFilter', () => {
    test('déclencheur : bouton à menu ; clic : ouvre avec un voile, Réinitialiser désactivé sans filtre', async ({ page }) => {
        const trigger = benchStage(page, 'app-dropdown-filter--defaut').getByRole('button', { name: 'Filtrer' });
        await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await trigger.click();
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        const menu = dropdownMenu(page);
        await expect(menu).toBeVisible();
        await expect(page.locator('.v-overlay__scrim')).toBeVisible();
        await expect(menu.getByRole('combobox')).toHaveCount(2);
        await expect(menu.getByRole('button', { name: 'Réinitialiser' })).toBeDisabled();
        await expect(page.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`)).toHaveCount(1);
    });

    test('pastille : nombre de critères actifs dans le nom du bouton', async ({ page }) => {
        await expect(benchStage(page, 'app-dropdown-filter--compteur').getByRole('button')).toHaveAccessibleName('Filtrer 2');
        await expect(benchStage(page, 'app-dropdown-filter--defaut').getByRole('button')).toHaveAccessibleName('Filtrer');
    });

    test('Réinitialiser : émet reset et ferme le menu', async ({ page }) => {
        const id = 'app-dropdown-filter--compteur';
        const trigger = benchStage(page, id).getByRole('button');
        await trigger.click();
        await dropdownMenu(page).getByRole('button', { name: 'Réinitialiser' }).click();
        await expect(dropdownMenu(page)).toHaveCount(0);
        await expect(trigger).toHaveAccessibleName('Filtrer');
        expect(await output(page, id)).toEqual({ valeur: { periode: '', categorie: '' }, evenements: ['reset'] });
    });

    test('close-on-content-click : un choix dans la liste ferme le menu', async ({ page }) => {
        const id = 'app-dropdown-filter--icone';
        const trigger = benchStage(page, id).getByRole('button', { name: 'Compte' });
        await trigger.click();
        await dropdownMenu(page).getByRole('option', { name: 'Compte joint' }).click();
        await expect(dropdownMenu(page)).toHaveCount(0);
        await expect(benchStage(page, id).getByRole('button')).toHaveAccessibleName('Compte joint 1');
        expect(await output(page, id)).toEqual({ valeur: 'cpt-joint', evenements: ['update:modelValue "cpt-joint"'] });
    });

    test('sans close-on-content-click : un clic dans le contenu garde le menu ouvert', async ({ page }) => {
        await benchStage(page, 'app-dropdown-filter--defaut').getByRole('button').click();
        const menu = dropdownMenu(page);
        await menu.locator('.app-dropdown-filter__footer').click({ position: { x: 4, y: 4 } });
        await expect(menu).toBeVisible();
    });

    test('clic sur le voile : ferme sans réinitialiser', async ({ page }) => {
        const id = 'app-dropdown-filter--compteur';
        const trigger = benchStage(page, id).getByRole('button');
        await trigger.click();
        await expect(dropdownMenu(page)).toBeVisible();
        await clickAside(page);
        await expect(dropdownMenu(page)).toHaveCount(0);
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(await output(page, id)).toEqual({ valeur: { periode: 'mensuel', categorie: 'cat-loisirs' }, evenements: [] });
    });

    test('clavier : Entrée ouvre, Tab entre dans le menu, Échap ferme et rend le focus au déclencheur', async ({ page }) => {
        const trigger = benchStage(page, 'app-dropdown-filter--icone').getByRole('button');
        await trigger.focus();
        await page.keyboard.press('Enter');
        const menu = dropdownMenu(page);
        await expect(menu).toBeVisible();
        await expect(trigger).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(menu.getByRole('option', { name: 'Tous les comptes' })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        await expect(trigger).toBeFocused();
    });

    test('clavier : flèche bas sur le déclencheur ouvre et donne le focus au premier élément', async ({ page }) => {
        const trigger = benchStage(page, 'app-dropdown-filter--icone').getByRole('button');
        await trigger.focus();
        await page.keyboard.press('ArrowDown');
        await expect(dropdownMenu(page).getByRole('option', { name: 'Tous les comptes' })).toBeFocused();
    });

    test('clavier : Tab après le dernier élément ferme le menu', async ({ page }) => {
        const trigger = benchStage(page, 'app-dropdown-filter--icone').getByRole('button');
        await trigger.focus();
        await page.keyboard.press('ArrowDown');
        const menu = dropdownMenu(page);
        await expect(menu.getByRole('option').first()).toBeFocused();
        for (let index = 1; index < 6; index += 1) await page.keyboard.press('Tab');
        await expect(menu.getByRole('option', { name: 'Pilier 3a' })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(menu).toHaveCount(0);
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    test('plateau : le déclencheur ouvert est marqué aria-expanded', async ({ page }) => {
        const triggers = benchStage(page, 'app-dropdown-filter--plateau').getByRole('button');
        await expect(triggers).toHaveText([/En revue/, 'Compte']);
        await triggers.first().click();
        await expect(triggers.first()).toHaveAttribute('aria-expanded', 'true');
        await expect(dropdownMenu(page).getByRole('listbox', { name: 'Statut' })).toBeVisible();
    });

    test('mobile-sheet : panneau du bas pleine largeur sur téléphone, menu ordinaire sinon @mobile', async ({ page }) => {
        await benchStage(page, 'app-dropdown-filter--panneau').getByRole('button').click();
        const content = dropdownMenu(page);
        await expect(content).toBeVisible();
        const box = await content.boundingBox();
        const viewport = page.viewportSize();
        expect(box && viewport).toBeTruthy();
        if (!box || !viewport) return;
        const title = content.locator('.app-dropdown-filter__title');
        if (isPhone(page)) {
            await expect(title).toHaveText('Filtres');
            expect(Math.round(box.x)).toBe(0);
            expect(Math.round(box.width)).toBe(viewport.width);
            expect(Math.round(box.y + box.height)).toBe(viewport.height);
        } else {
            await expect(title).toBeHidden();
            expect(box.y + box.height).toBeLessThan(viewport.height);
        }
    });
});

test.describe('AppChoiceList', () => {
    test('ARIA : listbox nommée, une seule option aria-selected', async ({ page }) => {
        const listbox = benchStage(page, 'app-choice-list--courte-choix').getByRole('listbox', { name: 'Statut' });
        await expect(listbox.getByRole('option')).toHaveText(['Tous les statuts', 'Colonnes à associer', 'En revue', 'Validé', 'Annulé']);
        await expect(listbox.getByRole('option', { selected: true })).toHaveText(['En revue']);
    });

    test('clic : émet la valeur, même si elle est déjà choisie', async ({ page }) => {
        const id = 'app-choice-list--courte-choix';
        const listbox = benchStage(page, id).getByRole('listbox');
        await listbox.getByRole('option', { name: 'Validé' }).click();
        await expect(listbox.getByRole('option', { selected: true })).toHaveText(['Validé']);
        await listbox.getByRole('option', { name: 'Validé' }).click();
        expect(await output(page, id)).toEqual({
            valeur: 'valide',
            evenements: ['update:modelValue "valide"', 'update:modelValue "valide"']
        });
    });

    test('clavier : chaque option est un arrêt Tab, les flèches ne déplacent pas le focus, Entrée et Espace choisissent', async ({
        page
    }) => {
        const id = 'app-choice-list--courte-tous';
        const options = benchStage(page, id).getByRole('option');
        await options.first().focus();
        await page.keyboard.press('Tab');
        await expect(options.nth(1)).toBeFocused();
        expect(await options.nth(1).evaluate((el) => el.matches(':focus-visible'))).toBe(true);
        await page.keyboard.press('ArrowDown');
        await expect(options.nth(1)).toBeFocused();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Tab');
        await page.keyboard.press(' ');
        expect(await output(page, id)).toEqual({
            valeur: 'aValider',
            evenements: ['update:modelValue "erreur"', 'update:modelValue "aValider"']
        });
    });
});

test.describe('AppBoardSearch', () => {
    test('grand écran : champ nommé par son texte d’aide, chaque frappe émise, la croix émet clear', async ({ page }) => {
        test.skip(isPhone(page), 'champ complet à partir de 1200 px');
        const id = 'app-board-search--vide';
        const stage = benchStage(page, id);
        const input = stage.getByRole('searchbox', { name: 'Rechercher un contrat, un fournisseur, un numéro' });
        await expect(stage.getByRole('button', { name: 'Rechercher' })).toHaveCount(0);
        await expect(stage.getByRole('button', { name: 'Effacer la recherche' })).toHaveCount(0);
        await input.click();
        await page.keyboard.type('Sun');
        const clear = stage.getByRole('button', { name: 'Effacer la recherche' });
        await expect(clear).toBeVisible();
        await clear.click();
        await expect(clear).toHaveCount(0);
        await expect(input).toHaveValue('');
        expect(await output(page, id)).toEqual({
            valeur: '',
            evenements: ['update:modelValue "S"', 'update:modelValue "Su"', 'update:modelValue "Sun"', 'clear']
        });
    });

    test('grand écran : Échap dans le champ (type search) le vide et émet ""', async ({ page }) => {
        test.skip(isPhone(page), 'champ complet à partir de 1200 px');
        const id = 'app-board-search--valeur';
        const input = benchStage(page, id).getByRole('searchbox');
        await input.focus();
        await page.keyboard.press('Escape');
        await expect.poll(() => output(page, id)).toEqual({ valeur: '', evenements: ['update:modelValue ""'] });
        await expect(input).toHaveValue('');
    });

    test('grand écran : longueur maximale (60) appliquée à la valeur émise', async ({ page }) => {
        test.skip(isPhone(page), 'champ complet à partir de 1200 px');
        const id = 'app-board-search--vide';
        const input = benchStage(page, id).getByRole('searchbox');
        await expect(input).toHaveAttribute('maxlength', '60');
        await input.fill('x'.repeat(70));
        await expect.poll(async () => ((await output(page, id)).valeur as string).length).toBe(60);
        await expect(input).toHaveValue('x'.repeat(60));
    });

    test('téléphone : icône « Rechercher », popover avec le champ au focus, Échap rend le focus @mobile', async ({ page }) => {
        test.skip(!isPhone(page), 'popover sous 1200 px seulement');
        const id = 'app-board-search--telephone';
        const stage = benchStage(page, id);
        await expect(stage.getByRole('searchbox')).toHaveCount(0);
        const trigger = stage.getByRole('button', { name: 'Rechercher' });
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await trigger.click();
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        const input = page.locator('.su-search-pop').getByRole('searchbox', { name: 'Rechercher…' });
        await expect(input).toBeFocused();
        await page.keyboard.type('Ma');
        await expect(trigger).toHaveClass(/is-active/);
        await page.keyboard.press('Escape');
        await expect(page.locator('.su-search-pop')).toHaveCount(0);
        await expect(trigger).toBeFocused();
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(await output(page, id)).toEqual({ valeur: 'Ma', evenements: ['update:modelValue "M"', 'update:modelValue "Ma"'] });
    });
});
