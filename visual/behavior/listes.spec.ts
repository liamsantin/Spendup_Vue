import type { Locator, Page } from '@playwright/test';
import { benchOutput, benchStage, expect, openBench, scrollLikeApp, settle, test } from '../support/bench';

/**
 * Caractérisation du comportement des listes (AppSelectField, AppAutocomplete, AppSelect, AppDropdownFilter,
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

/**
 * Clic de souris au centre d'un élément, sans les attentes d'action de Playwright : un champ désactivé
 * (`.kit-field--disabled`) ignore la souris (`pointer-events: none`), le clic tombe sur ce qu'il recouvre.
 */
async function clickCenter(page: Page, target: Locator): Promise<void> {
    const box = await target.boundingBox();
    expect(box, 'élément visible').toBeTruthy();
    if (!box) return;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

const vSelectMenu = (page: Page) => page.locator('.app-select-field__content');
const vAutocompleteMenu = (page: Page) => page.locator('.app-autocomplete__content');
const appSelectMenu = (page: Page) => page.locator('.app-select-menu');
const dropdownMenu = (page: Page) => page.locator('.app-overlay__content:has(.app-dropdown-filter)');

async function activeOption(input: Locator): Promise<string> {
    const id = await input.getAttribute('aria-activedescendant');
    expect(id, 'aria-activedescendant').toBeTruthy();
    return (await input.page().locator(`[id="${id}"]`).textContent())?.trim() ?? '';
}

/**
 * Champ d'un AppSelectField / AppAutocomplete, par son nom accessible : le rôle combobox est aussi posé (sans nom) sur le
 * cadre `.kit-field`, `getByRole('combobox')` seul en trouve deux.
 */
function vField(page: Page, id: string, name: string): Locator {
    return benchStage(page, id).getByRole('combobox', { name, exact: true });
}

/** Élément qui a le focus : « balise « nom » (cas) », pour un message d'échec lisible. */
async function focusedElement(page: Page): Promise<string> {
    return page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return 'body';
        const label = el.getAttribute('aria-label') || (el as HTMLInputElement).labels?.[0]?.textContent || el.textContent || '';
        const where = el.closest('[data-bench]')?.getAttribute('data-bench') ?? (el.closest('.app-overlay') ? 'surcouche' : 'page');
        return `${el.tagName.toLowerCase()} « ${label.replace(/\s+/g, ' ').trim().slice(0, 40)} » (${where})`;
    });
}

test.beforeEach(async ({ page }) => {
    await openBench(page, SECTION);
    await scrollLikeApp(page);
});

test.describe('AppSelectField simple (impôts)', () => {
    test('au repos : combobox nommée par son libellé, fermée, liste absente', async ({ page }) => {
        const input = vField(page, 'v-select--libelle-vide', 'Paiement à rapprocher');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        const controls = await input.getAttribute('aria-controls');
        expect(controls).toMatch(/^menu-/);
        await expect(page.locator(`[id="${controls}"]`)).toHaveCount(0);
        await expect(vSelectMenu(page)).toHaveCount(0);
    });

    test('ARIA : rôle combobox en double, sur le cadre .kit-field (sans nom) et sur le champ, mêmes aria-controls', async ({ page }) => {
        const stage = benchStage(page, 'v-select--libelle-vide');
        const comboboxes = stage.getByRole('combobox');
        await expect(comboboxes).toHaveCount(2);
        const frame = stage.locator('.kit-field[role="combobox"]');
        const input = vField(page, 'v-select--libelle-vide', 'Paiement à rapprocher');
        await expect(frame).toHaveAttribute('aria-haspopup', 'listbox');
        await expect(frame).toHaveAttribute('aria-expanded', 'false');
        await expect(frame).toHaveAccessibleName('');
        await expect(input).toHaveJSProperty('tagName', 'INPUT');
        await expect(input).toHaveAttribute('inputmode', 'none');
        expect(await frame.getAttribute('aria-controls')).toBe(await input.getAttribute('aria-controls'));
        await stage.locator('.kit-field').click();
        await expect(frame).toHaveAttribute('aria-expanded', 'true');
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        await expect(input).not.toHaveAttribute('aria-activedescendant', /.*/);
    });

    test('clic : ouvre la liste, une option choisie ferme et émet la valeur', async ({ page }) => {
        const id = 'v-select--libelle-vide';
        const stage = benchStage(page, id);
        const input = vField(page, id, 'Paiement à rapprocher');
        await stage.locator('.kit-field').click();
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator(`[id="${await input.getAttribute('aria-controls')}"]`)).toHaveCount(1);
        const options = vSelectMenu(page).getByRole('listbox').getByRole('option');
        await expect(options).toHaveText([
            'Acompte ICC · 28.02.2026 · CHF 2’400.00',
            'Acompte ICC · 31.03.2026 · CHF 2’400.00',
            'Impôt fédéral direct · 15.04.2026 · CHF 1’180.50'
        ]);
        // Le focus va dans la liste (pas d'aria-activedescendant) : sur la première option, faute de valeur.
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
        const input = vField(page, id, 'Document');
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

    test('clavier : Fin et Origine vont à la dernière et à la première option', async ({ page }) => {
        const input = vField(page, 'v-select--sans-libelle', 'Document');
        await input.focus();
        await page.keyboard.press('Enter');
        const options = vSelectMenu(page).getByRole('option');
        await expect(options.nth(0)).toBeFocused();
        await page.keyboard.press('End');
        await expect(options.nth(3)).toBeFocused();
        await page.keyboard.press('Home');
        await expect(options.nth(0)).toBeFocused();
        expect(await output(page, 'v-select--sans-libelle')).toEqual({ valeur: 'assessment', evenements: [] });
    });

    test('clavier : Espace et flèche bas ouvrent aussi la liste', async ({ page }) => {
        const input = vField(page, 'v-select--sans-libelle', 'Document');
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
        const input = vField(page, id, 'Paiement à rapprocher');
        await stage.locator('.kit-field').click();
        const selected = vSelectMenu(page).getByRole('option', { selected: true });
        await expect(selected).toHaveText('Acompte ICC · 28.02.2026 · CHF 2’400.00');
        await expect(selected).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(input).toBeFocused();
        expect(await output(page, id)).toEqual({ valeur: 'tx-icc-1', evenements: [] });
    });

    test('Tab dans la liste ouverte : ferme la liste, le focus passe au champ suivant', async ({ page }) => {
        const id = 'v-select--sans-libelle';
        const input = vField(page, id, 'Document');
        await input.focus();
        await page.keyboard.press('Enter');
        await expect(vSelectMenu(page).getByRole('option').first()).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect.poll(() => focusedElement(page)).toBe('input « Fichier reçu » (v-select--effacable-vide)');
        expect(await output(page, id)).toEqual({ valeur: 'assessment', evenements: [] });
    });

    test('clic à côté : ferme sans choisir', async ({ page }) => {
        const id = 'v-select--libelle-valeur';
        const stage = benchStage(page, id);
        await stage.locator('.kit-field').click();
        await expect(vSelectMenu(page)).toBeVisible();
        await clickAside(page);
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(vField(page, id, 'Paiement à rapprocher')).toHaveAttribute('aria-expanded', 'false');
        expect(await output(page, id)).toEqual({ valeur: 'tx-icc-1', evenements: [] });
    });

    test('effaçable : la croix « Vider <libellé> » émet null sans ouvrir la liste', async ({ page }) => {
        const id = 'v-select--libelle-valeur';
        const stage = benchStage(page, id);
        const clear = stage.getByRole('button', { name: 'Vider Paiement à rapprocher' });
        await expect(clear).toHaveAttribute('tabindex', '-1');
        await clear.click();
        await expect.poll(() => output(page, id)).toEqual({ valeur: null, evenements: ['update:modelValue null'] });
        await expect(vField(page, id, 'Paiement à rapprocher')).toHaveAttribute('aria-expanded', 'false');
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
        await vField(page, id, 'Fichier reçu').focus();
        await page.keyboard.press('Backspace');
        await expect.poll(() => output(page, id)).toEqual({ valeur: null, evenements: ['update:modelValue null'] });
    });

    test('liste fermée : une lettre choisit le premier libellé qui commence par elle, sans ouvrir', async ({ page }) => {
        const id = 'v-select--libelle-vide';
        const input = vField(page, id, 'Paiement à rapprocher');
        await input.focus();
        await page.keyboard.press('i');
        await expect.poll(() => output(page, id)).toEqual({ valeur: 'tx-ifd', evenements: ['update:modelValue "tx-ifd"'] });
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(vSelectMenu(page)).toHaveCount(0);
    });
});

test.describe('AppSelectField multiple à puces', () => {
    test('liste multiple : aria-multiselectable, cases, la liste reste ouverte, un second clic retire', async ({ page }) => {
        const id = 'v-select--puces-une';
        const stage = benchStage(page, id);
        await stage.locator('.app-select-field__menu-icon').click();
        const listbox = vSelectMenu(page).getByRole('listbox');
        await expect(listbox).toHaveAttribute('aria-multiselectable', 'true');
        const options = listbox.getByRole('option');
        await expect(options).toHaveText(['Compte courant', 'Compte épargne', 'Compte joint', 'Carte Visa', 'Pilier 3a']);
        await expect(listbox.getByRole('option', { selected: true })).toHaveText(['Compte courant']);
        await options.nth(1).click();
        await expect(listbox).toBeVisible();
        await expect(stage.locator('.kit-chip')).toHaveText(['Compte courant', 'Compte épargne']);
        await options.nth(0).click();
        await expect(stage.locator('.kit-chip')).toHaveText(['Compte épargne']);
        expect(await output(page, id)).toEqual({
            valeur: ['cpt-epargne'],
            evenements: ['update:modelValue ["cpt-courant","cpt-epargne"]', 'update:modelValue ["cpt-epargne"]']
        });
        await page.keyboard.press('Escape');
        await expect(vSelectMenu(page)).toHaveCount(0);
    });

    test('clic sur une puce : la liste ne s’ouvre pas (la puce arrête l’appui)', async ({ page }) => {
        const id = 'v-select--puces-une';
        const stage = benchStage(page, id);
        await stage.locator('.kit-chip__content').click();
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(vField(page, id, 'Comptes')).toHaveAttribute('aria-expanded', 'false');
        expect(await output(page, id)).toEqual({ valeur: ['cpt-courant'], evenements: [] });
    });

    test('croix d’une puce (« Fermer ») : retire la valeur sans ouvrir la liste', async ({ page }) => {
        const id = 'v-select--puces-plusieurs';
        const stage = benchStage(page, id);
        const closes = stage.getByRole('button', { name: 'Fermer' });
        await expect(closes).toHaveCount(4);
        await closes.nth(2).click();
        await expect(stage.locator('.kit-chip')).toHaveText(['Compte courant', 'Compte épargne', 'Pilier 3a']);
        await expect(vField(page, id, 'Comptes')).toHaveAttribute('aria-expanded', 'false');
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
        await expect(stage.locator('.kit-chip')).toHaveText(['Compte épargne', 'Compte joint', 'Pilier 3a']);
        expect((await output(page, id)).valeur).toEqual(['cpt-epargne', 'cpt-joint', 'cpt-3a']);
    });

    test('désactivé : champ inactif, puces sans croix, le champ ignore la souris, le clic n’ouvre rien', async ({ page }) => {
        const id = 'v-select--puces-desactive';
        const stage = benchStage(page, id);
        await expect(vField(page, id, 'Comptes')).toBeDisabled();
        await expect(stage.getByRole('button', { name: 'Fermer' })).toHaveCount(0);
        const field = stage.locator('.kit-field');
        await expect(field).toHaveCSS('pointer-events', 'none');
        await clickCenter(page, field);
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(vField(page, id, 'Comptes')).toHaveAttribute('aria-expanded', 'false');
        expect(await output(page, id)).toEqual({ valeur: ['cpt-courant', 'cpt-joint'], evenements: [] });
    });

    test('sans valeur : texte d’aide « Tous les comptes », nom donné par le <label for>', async ({ page }) => {
        const input = vField(page, 'v-select--puces-vide', 'Comptes');
        await expect(input).toHaveAttribute('placeholder', 'Tous les comptes');
    });
});

test.describe('AppAutocomplete (pays)', () => {
    test('ARIA : combobox nommée par le <label for>, aria-expanded suit la liste, sans aria-activedescendant', async ({ page }) => {
        const input = vField(page, 'v-autocomplete--valeur', 'Pays');
        // Au repos, le pays choisi est un texte à côté d'un champ vide ; il passe dans le champ à l'ouverture.
        await expect(input).toHaveValue('');
        await expect(benchStage(page, 'v-autocomplete--valeur').locator('.app-autocomplete__selection')).toHaveText('Suisse');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        // aria-labelledby vise le libellé interne du champ, absent sans prop `label` : le nom vient du <label for>.
        await expect(input).toHaveAttribute('aria-labelledby', 'listes-country-valeur-label');
        await expect(page.locator('[id="listes-country-valeur-label"]')).toHaveCount(0);
        const controls = await input.getAttribute('aria-controls');
        expect(controls).toMatch(/^menu-/);
        await expect(page.locator(`[id="${controls}"]`)).toHaveCount(0);
        await input.click();
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator(`[id="${controls}"]`)).toHaveCount(1);
        await expect(vAutocompleteMenu(page).getByRole('option', { selected: true })).toHaveText('Suisse');
        await expect(input).not.toHaveAttribute('aria-activedescendant', /.*/);
        await expect(input).toBeFocused();
        await expect(input).toHaveValue('Suisse');
    });

    test('saisie : filtre « contient » (casse ignorée), première proposition active, Entrée la choisit', async ({ page }) => {
        const id = 'v-autocomplete--vide';
        const input = vField(page, id, 'Pays');
        await input.click();
        await page.keyboard.type('SU');
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        const options = vAutocompleteMenu(page).getByRole('option');
        await expect(options).toHaveText(['Suède', 'Suisse']);
        await expect(options.first()).toHaveClass(/app-list-item--active/);
        await page.keyboard.press('Enter');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(input).toHaveValue('Suède');
        expect(await output(page, id)).toEqual({ valeur: 20, evenements: ['update:modelValue 20'] });
    });

    test('saisie puis Tab : la première proposition est choisie, le focus part', async ({ page }) => {
        const id = 'v-autocomplete--vide';
        const input = vField(page, id, 'Pays');
        await input.click();
        await page.keyboard.type('fr');
        await expect(vAutocompleteMenu(page).getByRole('option')).toHaveText(['France']);
        await page.keyboard.press('Tab');
        await expect(vAutocompleteMenu(page)).toHaveCount(0);
        await expect(input).not.toBeFocused();
        await expect(benchStage(page, id)).toContainText('France');
        expect(await output(page, id)).toEqual({ valeur: 9, evenements: ['update:modelValue 9'] });
    });

    test('saisie : les accents comptent (« etats » ne trouve pas « États-Unis »)', async ({ page }) => {
        const input = vField(page, 'v-autocomplete--vide', 'Pays');
        await input.click();
        await page.keyboard.type('etats');
        await expect(vAutocompleteMenu(page).getByRole('option')).toHaveCount(0);
        await expect(vAutocompleteMenu(page)).toContainText('Aucun pays disponible');
        await page.keyboard.press('Control+A');
        await page.keyboard.type('états');
        await expect(vAutocompleteMenu(page).getByRole('option')).toHaveText(['États-Unis']);
    });

    test('flèche bas : entre dans la liste filtrée', async ({ page }) => {
        const input = vField(page, 'v-autocomplete--vide', 'Pays');
        await input.click();
        await page.keyboard.type('fr');
        const options = vAutocompleteMenu(page).getByRole('option');
        await expect(options).toHaveText(['France']);
        await page.keyboard.press('ArrowDown');
        await expect(options.first()).toBeFocused();
    });

    test('liste vide : « Aucun pays disponible », ou le message d’échec de chargement', async ({ page }) => {
        await vField(page, 'v-autocomplete--vide', 'Pays').click();
        await page.keyboard.type('xyz');
        await expect(vAutocompleteMenu(page)).toContainText('Aucun pays disponible');
        await clickAside(page);
        await expect(vAutocompleteMenu(page)).toHaveCount(0);

        await vField(page, 'v-autocomplete--erreur-chargement', 'Pays').click();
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
        const input = vField(page, id, 'Pays');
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
        await expect(vField(page, 'v-autocomplete--desactive', 'Pays')).toBeDisabled();
        const field = disabled.locator('.kit-field');
        await expect(field).toHaveCSS('pointer-events', 'none');
        await clickCenter(page, field);
        await expect(vAutocompleteMenu(page)).toHaveCount(0);
        expect(await output(page, 'v-autocomplete--desactive')).toEqual({ valeur: null, evenements: [] });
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
        // Ordre de la liste d'origine (catégorie puis ses sous-catégories), pas celui de la pertinence.
        await expect(appSelectMenu(page).getByRole('option')).toHaveText([
            '↳ Sport',
            '↳ Sports d’hiver',
            'Transports',
            '↳ Transports publics'
        ]);
        await expect(stage.locator('.app-select__ghost-rest')).toHaveText('rt');
        expect(await activeOption(input)).toBe('↳ Sport');
    });

    test('flèche droite en fin de saisie : la complétion passe dans le champ (sans « ↳ »), rien n’est choisi', async ({ page }) => {
        const id = 'app-select--recherche';
        const stage = benchStage(page, id);
        const input = stage.getByRole('combobox', { name: 'Ma catégorie' });
        await input.focus();
        await page.keyboard.type('spo');
        await expect(stage.locator('.app-select__ghost-rest')).toHaveText('rt');
        await page.keyboard.press('ArrowRight');
        await expect(input).toHaveValue('Sport');
        await expect(stage.locator('.app-select__ghost')).toHaveCount(0);
        await expect(input).toHaveAttribute('aria-expanded', 'true');
        expect(await activeOption(input)).toBe('↳ Sport');
        expect(await output(page, id)).toEqual({ valeur: '', evenements: [] });
        await page.keyboard.press('Enter');
        await expect(input).toHaveValue('↳ Sport');
        expect(await output(page, id)).toEqual({ valeur: 'cat-sport', evenements: ['update:modelValue "cat-sport"'] });
    });

    test('Tab accepte la complétion et ferme ; le focus passe au champ suivant, qui ouvre sa liste', async ({ page }) => {
        const id = 'app-select--recherche';
        const input = benchStage(page, id).getByRole('combobox', { name: 'Ma catégorie' });
        await input.focus();
        await page.keyboard.type('spo');
        await page.keyboard.press('Tab');
        await expect(input).toHaveValue('↳ Sport');
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        const next = benchStage(page, 'app-select--aucun-resultat').getByRole('combobox', { name: 'Récurrence' });
        await expect(next).toBeFocused();
        await expect(next).toHaveAttribute('aria-expanded', 'true');
        await expect(appSelectMenu(page)).toHaveCount(1);
        await expect(appSelectMenu(page).getByRole('listbox')).toHaveAccessibleName('Récurrence');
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

    test('clic à côté, saisie vidée : sans entrée vide, le libellé revient sans émettre', async ({ page }) => {
        const id = 'app-select--valeur';
        const input = benchStage(page, id).getByRole('combobox');
        await input.focus();
        await page.keyboard.press('Backspace');
        await expect(input).toHaveValue('');
        await clickAside(page);
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(input).toHaveValue('Véhicule');
        expect(await output(page, id)).toEqual({ valeur: 'vehicule', evenements: [] });
    });

    test('valeur refusée par le parent (modèle d’import) : le libellé choisi reste, la liste se rouvre filtrée, un clic à côté le réapplique', async ({
        page
    }) => {
        const id = 'app-select--libelle-flottant-recherche';
        const stage = benchStage(page, id);
        const input = stage.getByRole('combobox', { name: 'Appliquer un modèle' });
        await expect(input).toHaveValue('');
        await expect(input).toHaveAttribute('placeholder', 'Rechercher un modèle');
        await stage.locator('.app-select__control').click();
        await appSelectMenu(page).getByRole('option', { name: 'UBS · Spend.Up' }).click();
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(input).toHaveValue('UBS · Spend.Up');
        expect(await output(page, id)).toEqual({ valeur: '', evenements: ['update:modelValue "tpl-ubs"'] });
        await stage.locator('.app-select__control').click();
        await expect(appSelectMenu(page).getByRole('option')).toHaveText(['UBS · Spend.Up']);
        await expect(appSelectMenu(page).getByRole('option', { selected: true })).toHaveCount(0);
        await clickAside(page);
        await expect(appSelectMenu(page)).toHaveCount(0);
        expect(await output(page, id)).toEqual({
            valeur: '',
            evenements: ['update:modelValue "tpl-ubs"', 'update:modelValue "tpl-ubs"']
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
        // Mesure après la transition d'ouverture du menu (mise à l'échelle) : position et taille finales.
        await settle(page);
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
        await expect(page.locator('.app-overlay__scrim')).toBeVisible();
        await expect(menu.getByRole('combobox')).toHaveCount(2);
        await expect(menu.getByRole('button', { name: 'Réinitialiser' })).toBeDisabled();
        await expect(page.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`)).toHaveCount(1);
    });

    test('pastille : nombre de critères actifs dans le nom du bouton', async ({ page }) => {
        await expect(benchStage(page, 'app-dropdown-filter--compteur').getByRole('button')).toHaveAccessibleName('Filtrer 2');
        await expect(benchStage(page, 'app-dropdown-filter--defaut').getByRole('button')).toHaveAccessibleName('Filtrer');
    });

    test('menu ouvert : aria-owns rattache le menu au bouton, dont le nom accessible reprend alors tout le contenu', async ({ page }) => {
        const trigger = benchStage(page, 'app-dropdown-filter--compteur').getByRole('button');
        const menuId = await trigger.getAttribute('aria-controls');
        expect(menuId).toMatch(/^app-menu-/);
        await expect(trigger).toHaveAttribute('aria-owns', menuId ?? '');
        await trigger.click();
        await expect(dropdownMenu(page)).toBeVisible();
        await expect(page.locator(`[id="${menuId}"]`)).toHaveCount(1);
        await expect(trigger).toHaveAccessibleName('Filtrer 2 Période Mensuel Catégorie Loisirs Réinitialiser');
        await page.keyboard.press('Escape');
        await expect(dropdownMenu(page)).toHaveCount(0);
        await expect(trigger).toHaveAccessibleName('Filtrer 2');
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

    test('clavier : flèche bas sur le déclencheur ouvre le menu ; une seconde flèche, menu affiché, va au premier élément', async ({
        page
    }) => {
        const trigger = benchStage(page, 'app-dropdown-filter--icone').getByRole('button');
        await trigger.focus();
        await page.keyboard.press('ArrowDown');
        const menu = dropdownMenu(page);
        await expect(menu).toBeVisible();
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        // AppMenu tente de donner le focus deux setTimeout plus tard, pendant que la transition d'ouverture masque encore
        // le contenu (visibility: hidden, deux images) : la tentative se perd en général, le focus reste sur le bouton.
        // Une seconde flèche, menu affiché, le donne au premier élément (sans effet si la première tentative a abouti).
        await page.keyboard.press('ArrowDown');
        await expect(menu.getByRole('option', { name: 'Tous les comptes' })).toBeFocused();
    });

    test('clavier : Tab après le dernier élément ferme le menu, le focus passe au bouton suivant de la page', async ({ page }) => {
        const trigger = benchStage(page, 'app-dropdown-filter--icone').getByRole('button');
        await trigger.focus();
        await page.keyboard.press('ArrowDown');
        const menu = dropdownMenu(page);
        await expect(menu).toBeVisible();
        await page.keyboard.press('ArrowDown');
        await expect(menu.getByRole('option').first()).toBeFocused();
        for (let index = 1; index < 6; index += 1) await page.keyboard.press('Tab');
        await expect(menu.getByRole('option', { name: 'Pilier 3a' })).toBeFocused();
        await expect(menu.getByRole('button', { name: 'Réinitialiser' })).toBeDisabled();
        await page.keyboard.press('Tab');
        await expect(menu).toHaveCount(0);
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await expect.poll(() => focusedElement(page)).toBe('button « En revue 1 » (app-dropdown-filter--plateau)');
    });

    test('AppSelect dans le menu : Échap ferme la liste seule, un second Échap le menu et rend le focus au déclencheur', async ({
        page
    }) => {
        const id = 'app-dropdown-filter--compteur';
        const trigger = benchStage(page, id).getByRole('button');
        await trigger.click();
        const menu = dropdownMenu(page);
        const periode = menu.getByRole('combobox', { name: 'Période' });
        await periode.focus();
        await expect(appSelectMenu(page)).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(menu).toBeVisible();
        await expect(periode).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        await expect(trigger).toBeFocused();
        expect(await output(page, id)).toEqual({ valeur: { periode: 'mensuel', categorie: 'cat-loisirs' }, evenements: [] });
    });

    test('AppSelect dans le menu : saisie vidée puis clic dans le menu, l’entrée vide est choisie et la pastille baisse', async ({
        page
    }) => {
        const id = 'app-dropdown-filter--compteur';
        const trigger = benchStage(page, id).getByRole('button');
        await trigger.click();
        const menu = dropdownMenu(page);
        const periode = menu.getByRole('combobox', { name: 'Période' });
        await periode.focus();
        await expect(periode).toHaveValue('Mensuel');
        await page.keyboard.press('Backspace');
        await expect(periode).toHaveValue('');
        await menu.locator('.app-dropdown-filter__body').click({ position: { x: 4, y: 4 } });
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(menu).toBeVisible();
        await expect(periode).toHaveValue('Toutes les périodes');
        await expect(trigger.locator('.su-btn__count')).toHaveText('1');
        expect(await output(page, id)).toEqual({
            valeur: { periode: '', categorie: 'cat-loisirs' },
            evenements: ['update:periode ""']
        });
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
        await settle(page);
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

    test('téléphone : icône « Rechercher », popover ouvert mais le focus reste sur l’icône ; Échap dans le champ rend le focus @mobile', async ({
        page
    }) => {
        test.skip(!isPhone(page), 'popover sous 1200 px seulement');
        const id = 'app-board-search--telephone';
        const stage = benchStage(page, id);
        await expect(stage.getByRole('searchbox')).toHaveCount(0);
        const trigger = stage.getByRole('button', { name: 'Rechercher' });
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await trigger.click();
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        const input = page.locator('.su-search-pop').getByRole('searchbox', { name: 'Rechercher…' });
        await expect(input).toBeVisible();
        // AppBoardSearch focalise le champ au nextTick de l'ouverture, pendant que la transition du menu le masque
        // encore (visibility: hidden) : l'appel est sans effet, le focus reste sur l'icône.
        await expect(trigger).toBeFocused();
        await expect(input).not.toBeFocused();
        await input.click();
        await page.keyboard.type('Ma');
        await expect(trigger).toHaveClass(/is-active/);
        await page.keyboard.press('Escape');
        await expect(page.locator('.su-search-pop')).toHaveCount(0);
        await expect(trigger).toBeFocused();
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(await output(page, id)).toEqual({ valeur: 'Ma', evenements: ['update:modelValue "M"', 'update:modelValue "Ma"'] });
    });
});

/* ── Sélecteurs à recherche serveur : TierPicker, BankPicker, InstrumentPicker ─────────────────────────────────── */

/**
 * Entre en démo puis rouvre le banc : les sélecteurs lisent `/api/tiers`, `/api/banks`, `/api/instruments` dans la
 * démo, comme l'application en `/demo`. Hors démo, ouvrir un sélecteur appelle la vraie API : la réponse 401 renvoie
 * l'application sur `/auth` (le banc n'a pas de session).
 */
async function openBenchInDemo(page: Page): Promise<void> {
    await page.addInitScript(() => sessionStorage.setItem('spendup.demo', '1'));
    await openBench(page, SECTION);
    await scrollLikeApp(page);
}

const pickerMenu = (page: Page) => page.locator('.app-select-menu');

function pickerTrigger(page: Page, id: string): Locator {
    return benchStage(page, id).locator('button[aria-haspopup="menu"]');
}

/** Ouvre un sélecteur à la souris et attend la première réponse de la démo (`count` options). */
async function openPicker(page: Page, id: string, count: number): Promise<Locator> {
    await pickerTrigger(page, id).click();
    const menu = pickerMenu(page);
    await expect(menu.getByRole('option')).toHaveCount(count);
    return menu;
}

/** Aucune / 14 contreparties de la démo. */
const TIER_OPTIONS = 15;

test.describe('TierPicker, BankPicker, InstrumentPicker (démo)', () => {
    test.beforeEach(async ({ page }) => {
        await openBenchInDemo(page);
    });

    test('au repos : bouton à menu nommé par aria-label (le <label for> est ignoré), aria-invalid en erreur, désactivé', async ({
        page
    }) => {
        const trigger = pickerTrigger(page, 'tier-picker--vide');
        await expect(trigger).toHaveAccessibleName('Fournisseur');
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await expect(trigger).toHaveText('Aucun fournisseur');
        await expect(trigger).not.toHaveAttribute('aria-invalid');
        await expect(pickerMenu(page)).toHaveCount(0);

        // Erreur : aria-invalid, message affiché sous le champ mais relié par rien (ni aria-describedby, ni zone vivante).
        const error = pickerTrigger(page, 'tier-picker--erreur');
        await expect(error).toHaveAttribute('aria-invalid', 'true');
        await expect(error).not.toHaveAttribute('aria-describedby');
        await expect(benchStage(page, 'tier-picker--erreur').locator('.tier-picker__details')).toHaveText('Champ requis.');
        await expect(pickerTrigger(page, 'instrument-picker--erreur')).toHaveAttribute('aria-invalid', 'true');
        await expect(benchStage(page, 'instrument-picker--erreur')).toContainText('Choisissez un instrument.');
        await expect(pickerTrigger(page, 'bank-picker--erreur')).toHaveAttribute('aria-invalid', 'true');
        await expect(pickerTrigger(page, 'bank-picker--erreur')).toHaveText('Choisir une banque');

        // Valeur hors index : le libellé de secours ; banque renommée : nom choisi + nom officiel en sous-titre.
        await expect(pickerTrigger(page, 'tier-picker--valeur')).toHaveText('Swisscom');
        await expect(pickerTrigger(page, 'instrument-picker--valeur')).toHaveText('NESN · Nestlé');
        await expect(pickerTrigger(page, 'instrument-picker--vide')).toHaveText('Choisir un instrument');
        await expect(pickerTrigger(page, 'bank-picker--sous-titre')).toHaveText(/^\s*Mon UBS\s*UBS Switzerland AG\s*$/);

        for (const id of ['tier-picker--desactive', 'bank-picker--desactive', 'instrument-picker--desactive']) {
            const disabled = pickerTrigger(page, id);
            await expect(disabled, id).toBeDisabled();
            await disabled.click({ force: true });
            await expect(pickerMenu(page), id).toHaveCount(0);
        }
    });

    test('clic : menu avec recherche, liste nommée, « Aucun » coché ; le focus reste sur le déclencheur', async ({ page }) => {
        const trigger = pickerTrigger(page, 'tier-picker--vide');
        const menu = await openPicker(page, 'tier-picker--vide', TIER_OPTIONS);
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        await expect(trigger).toBeFocused();
        await expect(menu.getByRole('searchbox', { name: /^Rechercher une contrepartie/ })).toHaveValue('');
        await expect(menu.getByRole('listbox', { name: 'Fournisseur' })).toBeVisible();
        await expect(menu.getByRole('option', { selected: true })).toHaveText('Aucun fournisseur');
        // Sous-titre : la nature du tiers après son nom.
        await expect(menu.getByRole('option', { name: 'Swisscom Entreprise' })).toBeVisible();
        await expect(menu.getByRole('option', { name: 'Marie Dubois Personne' })).toBeVisible();
        // Pied : « Nouvelle contrepartie » (bouton, hors de la liste).
        await expect(menu.locator('.app-select-menu__footer').getByRole('button')).toHaveText('Nouvelle contrepartie');
        expect((await output(page, 'tier-picker--vide')).evenements).toEqual([]);
    });

    test('recherche : filtre après la pause de saisie, « aucun résultat », pied « Créer « saisie » »', async ({ page }) => {
        const menu = await openPicker(page, 'tier-picker--vide', TIER_OPTIONS);
        const search = menu.getByRole('searchbox');
        await search.fill('swis');
        await expect(menu.getByRole('option')).toHaveCount(2);
        await expect(menu.getByRole('option').nth(1)).toHaveText(/Swisscom/);
        await expect(menu.locator('.app-select-menu__footer')).toHaveText('Créer « swis »');
        await search.fill('zzz');
        await expect(menu.getByRole('option')).toHaveCount(1);
        await expect(menu.locator('.tier-picker__empty')).toHaveText('Aucune contrepartie ne correspond.');
        await expect(menu.locator('.app-select-menu__footer')).toHaveText('Créer « zzz »');
        // Réouverture : la recherche repart vide.
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        await openPicker(page, 'tier-picker--vide', TIER_OPTIONS);
        await expect(pickerMenu(page).getByRole('searchbox')).toHaveValue('');
        expect((await output(page, 'tier-picker--vide')).evenements).toEqual([]);
    });

    test('choix : émet le publicId, ferme le menu ; le focus tombe sur body (pas rendu au déclencheur)', async ({ page }) => {
        const trigger = pickerTrigger(page, 'tier-picker--vide');
        const menu = await openPicker(page, 'tier-picker--vide', TIER_OPTIONS);
        await menu.getByRole('option', { name: 'Swisscom Entreprise' }).click();
        await expect(menu).toHaveCount(0);
        await expect(trigger).toHaveText('Swisscom');
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(await focusedElement(page)).toBe('body');
        expect(await output(page, 'tier-picker--vide')).toEqual({ valeur: 'TIERSWC', evenements: ['update:modelValue "TIERSWC"'] });

        // Valeur choisie : cochée à la réouverture ; « Aucun » émet "".
        await openPicker(page, 'tier-picker--vide', TIER_OPTIONS);
        await expect(menu.getByRole('option', { selected: true })).toHaveText(/Swisscom/);
        await menu.getByRole('option', { name: 'Aucun fournisseur' }).click();
        expect(await output(page, 'tier-picker--vide')).toEqual({
            valeur: '',
            evenements: ['update:modelValue "TIERSWC"', 'update:modelValue ""']
        });
    });

    test('Échap : ferme le menu, rend le focus au déclencheur, n’émet rien', async ({ page }) => {
        const trigger = pickerTrigger(page, 'tier-picker--valeur');
        const menu = await openPicker(page, 'tier-picker--valeur', TIER_OPTIONS);
        await expect(menu.getByRole('option', { selected: true })).toHaveText(/Swisscom/);
        await menu.getByRole('searchbox').click();
        await page.keyboard.type('mig');
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        await expect(trigger).toBeFocused();
        expect(await output(page, 'tier-picker--valeur')).toEqual({ valeur: 'TIERSWC', evenements: [] });
    });

    test('clic à côté : ferme sans choisir, le focus tombe sur body', async ({ page }) => {
        const menu = await openPicker(page, 'tier-picker--vide', TIER_OPTIONS);
        await clickAside(page);
        await expect(menu).toHaveCount(0);
        expect(await focusedElement(page)).toBe('body');
        expect((await output(page, 'tier-picker--vide')).evenements).toEqual([]);
    });

    test('clavier : Entrée et Espace ouvrent, flèche bas entre dans la recherche, Tab parcourt les options, Entrée n’y fait rien, Espace choisit', async ({
        page
    }) => {
        const trigger = pickerTrigger(page, 'tier-picker--vide');
        const menu = pickerMenu(page);
        await trigger.focus();
        await page.keyboard.press('Enter');
        await expect(menu.getByRole('option')).toHaveCount(TIER_OPTIONS);
        await expect(trigger).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        await expect(trigger).toBeFocused();
        await page.keyboard.press('Space');
        await expect(menu.getByRole('option')).toHaveCount(TIER_OPTIONS);
        await settle(page);
        await page.keyboard.press('ArrowDown');
        await expect(menu.getByRole('searchbox')).toBeFocused();
        // Les options sont des boutons : Tab les parcourt, Entrée choisit.
        await page.keyboard.press('Tab');
        await expect(menu.getByRole('option', { name: 'Aucun fournisseur' })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(menu.getByRole('option').nth(1)).toBeFocused();
        // Entrée sur une option (bouton) ne fait rien : ni choix ni fermeture. Espace choisit.
        await page.keyboard.press('Enter');
        await expect(menu).toBeVisible();
        await expect(menu.getByRole('option').nth(1)).toBeFocused();
        expect((await output(page, 'tier-picker--vide')).evenements).toEqual([]);
        await page.keyboard.press('Space');
        await expect(menu).toHaveCount(0);
        expect(await focusedElement(page)).toBe('body');
        expect(await output(page, 'tier-picker--vide')).toEqual({ valeur: 'TIERIMP', evenements: ['update:modelValue "TIERIMP"'] });
    });

    test('pied « Créer » : ferme le menu et ouvre TierFormModal (persistante), le focus tombe sur body à sa fermeture', async ({
        page
    }) => {
        const menu = await openPicker(page, 'tier-picker--vide', TIER_OPTIONS);
        await menu.getByRole('searchbox').fill('Garage du Lac');
        await expect(menu.locator('.app-select-menu__footer')).toHaveText('Créer « Garage du Lac »');
        await menu.locator('.app-select-menu__footer').getByRole('button').click();
        await expect(menu).toHaveCount(0);
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText('Quel type de tiers ?');
        await page.keyboard.press('Escape');
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: 'Fermer' }).click();
        await expect(dialog).toHaveCount(0);
        expect(await focusedElement(page)).toBe('body');
        expect((await output(page, 'tier-picker--vide')).evenements).toEqual([]);
    });

    test('BankPicker : pays (aria-pressed), groupes « Mes banques » / « Toutes les banques », choix d’une banque émet l’objet', async ({
        page
    }) => {
        const menu = await openPicker(page, 'bank-picker--vide', 5);
        await expect(menu.getByRole('searchbox', { name: /^Nom, BIC ou numéro de clearing/ })).toBeVisible();
        const countries = menu.getByRole('group', { name: 'Pays' });
        await expect(countries.getByRole('button', { name: 'Suisse' })).toHaveAttribute('aria-pressed', 'true');
        await expect(countries.getByRole('button', { name: 'Liechtenstein' })).toHaveAttribute('aria-pressed', 'false');
        await expect(menu.locator('.bank-picker__group')).toHaveText(['Mes banques', 'Toutes les banques']);
        await expect(menu.getByRole('option', { selected: true })).toHaveText('Aucune');
        // Une banque déjà dans « Mes banques » n'est pas répétée dans le référentiel.
        await expect(menu.getByRole('option')).toHaveText([
            'Aucune',
            /PostFinance\s*PostFinance AG/,
            /Raiffeisen\s*Banque Raiffeisen/,
            /UBS\s*UBS Switzerland AG/,
            /Banque Cantonale Vaudoise\s*BCVLCH2LXXX · Lausanne/
        ]);
        await countries.getByRole('button', { name: 'Liechtenstein' }).click();
        await expect(countries.getByRole('button', { name: 'Liechtenstein' })).toHaveAttribute('aria-pressed', 'true');
        await expect(menu).toBeVisible();
        await menu.getByRole('searchbox').fill('zzz');
        await expect(menu.locator('.bank-picker__empty')).toHaveText('Aucune banque ne correspond.');
        await menu.getByRole('searchbox').fill('');
        await expect(menu.getByRole('option', { name: /^Raiffeisen/ })).toBeVisible();
        await menu.getByRole('option', { name: /^Raiffeisen/ }).click();
        await expect(menu).toHaveCount(0);
        await expect(pickerTrigger(page, 'bank-picker--vide')).toHaveText(/^\s*Raiffeisen\s*Banque Raiffeisen\s*$/);
        expect(await focusedElement(page)).toBe('body');
        const out = await output(page, 'bank-picker--vide');
        expect(out.evenements).toHaveLength(1);
        expect(out.valeur).toMatchObject({ kind: 'tier', tierPublicId: 'TIERRFF', name: 'Raiffeisen', bankName: 'Banque Raiffeisen' });
    });

    test('BankPicker : banque renommée cochée ; « Mes banques » seules : sans pays ni référentiel', async ({ page }) => {
        let menu = await openPicker(page, 'bank-picker--sous-titre', 5);
        await expect(menu.getByRole('option', { selected: true })).toHaveText(/^\s*UBS\s*UBS Switzerland AG\s*$/);
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        await expect(pickerTrigger(page, 'bank-picker--sous-titre')).toBeFocused();

        menu = await openPicker(page, 'bank-picker--mes-banques', 4);
        await expect(menu.getByRole('searchbox', { name: /^Rechercher une de vos banques/ })).toBeVisible();
        await expect(menu.getByRole('group', { name: 'Pays' })).toHaveCount(0);
        await expect(menu.locator('.bank-picker__group')).toHaveText(['Mes banques']);
        // Banque obligatoire : pas d'option « Aucune ».
        await page.keyboard.press('Escape');
        menu = await openPicker(page, 'bank-picker--erreur', 4);
        await expect(menu.getByRole('option', { name: 'Aucune' })).toHaveCount(0);
        await expect(menu.getByRole('option', { selected: true })).toHaveCount(0);
    });

    test('InstrumentPicker : sans option « Aucun », aucun résultat, « Créer » en majuscules, choix émet le publicId', async ({ page }) => {
        let menu = await openPicker(page, 'instrument-picker--vide', 2);
        await expect(menu.getByRole('searchbox', { name: 'Symbole, nom ou ISIN' })).toBeVisible();
        await expect(menu.getByRole('option')).toHaveText([/NESN\s*Nestlé\s*CHF/, /CHSPI\s*iShares Core SPI\s*CHF/]);
        await expect(menu.getByRole('option', { selected: true })).toHaveCount(0);
        await expect(menu.locator('.app-select-menu__footer')).toHaveText('Nouvel instrument');
        await menu.getByRole('searchbox').fill('zzz');
        await expect(menu.locator('.instrument-picker__empty')).toHaveText('Aucun instrument trouvé');
        await expect(menu.locator('.app-select-menu__footer')).toHaveText('Créer « ZZZ »');
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);

        menu = await openPicker(page, 'instrument-picker--valeur', 2);
        await expect(menu.getByRole('option', { selected: true })).toHaveText(/NESN/);
        await menu.getByRole('option', { name: /CHSPI/ }).click();
        await expect(menu).toHaveCount(0);
        await expect(pickerTrigger(page, 'instrument-picker--valeur')).toHaveText('CHSPI · iShares Core SPI');
        expect(await output(page, 'instrument-picker--valeur')).toEqual({ valeur: 'INSCHSP', evenements: ['update:modelValue "INSCHSP"'] });
    });
});

/* ── Retour arrière du téléphone avec une liste ouverte ────────────────────────────────────────────────────────── */

/**
 * Ouvre la section depuis l'index du banc par un lien (navigation dans l'application) : le retour arrière revient alors
 * à une autre route de l'application, comme un retour d'une page à la précédente.
 */
async function openFromIndex(page: Page): Promise<void> {
    await page.goto('/banc-visuel?theme=BLUE_THEME&lang=fr');
    await page.getByRole('link', { name: 'ListesBench', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Banc visuel — ListesBench' })).toBeVisible();
    await settle(page);
    await scrollLikeApp(page);
}

/**
 * Retour arrière : la page précédente s'affiche, la surcouche disparaît avec la section. Le retour arrière ferme normalement
 * une surcouche (closeOnBack) et annule la navigation, mais la garde asynchrone de l'application
 * (auth-guard) passe après la fenêtre où la surcouche reconnaît le retour : la navigation a lieu.
 */
async function expectBackLeavesPage(page: Page, overlay: Locator): Promise<void> {
    await expect(overlay).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Banc visuel', exact: true })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/banc-visuel');
    await expect(overlay).toHaveCount(0);
    await expect(page.locator('.app-overlay--active')).toHaveCount(0);
    await expect(page.locator('[data-bench]')).toHaveCount(0);
}

test.describe('Retour arrière avec une liste ouverte', () => {
    test.beforeEach(async ({ page }) => {
        await openFromIndex(page);
    });

    test('AppSelectField ouvert : le retour arrière quitte la page (la liste n’est pas seulement fermée) @mobile', async ({ page }) => {
        await benchStage(page, 'v-select--puces-vide').locator('.app-select-field__menu-icon').click();
        await expectBackLeavesPage(page, vSelectMenu(page));
    });

    test('AppSelect ouvert (panneau du bas sur téléphone) : le retour arrière quitte la page @mobile', async ({ page }) => {
        await benchStage(page, 'app-select--valeur').getByRole('combobox').click();
        await expectBackLeavesPage(page, appSelectMenu(page));
    });

    test('AppDropdownFilter ouvert (panneau du bas sur téléphone) : le retour arrière quitte la page @mobile', async ({ page }) => {
        await benchStage(page, 'app-dropdown-filter--panneau').getByRole('button').first().click();
        await expectBackLeavesPage(page, dropdownMenu(page));
    });

    test('AppBoardSearch, popover ouvert : le retour arrière quitte la page @mobile', async ({ page }) => {
        test.skip(!isPhone(page), 'popover sous 1200 px seulement');
        await benchStage(page, 'app-board-search--telephone').getByRole('button', { name: 'Rechercher' }).click();
        await expectBackLeavesPage(page, page.locator('.su-search-pop'));
    });

    test('AppSelectField ouvert dans une modale : le retour arrière quitte la page, modale comprise @mobile', async ({ page }) => {
        await benchStage(page, 'modale--listes').getByRole('button').click();
        const dialog = page.getByRole('dialog', { name: 'Nouveau contrat' });
        await expect(dialog).toBeVisible();
        await dialog.locator('.app-select-field__menu-icon').click();
        await expect(vSelectMenu(page)).toBeVisible();
        await expectBackLeavesPage(page, dialog);
    });
});

/* ── Listes dans une vraie modale (AppModalBase → AppDialog) ────────────────────────────────────────────────────── */

async function openListsModal(page: Page): Promise<Locator> {
    await benchStage(page, 'modale--listes').getByRole('button').click();
    const dialog = page.getByRole('dialog', { name: 'Nouveau contrat' });
    await expect(dialog).toBeVisible();
    await settle(page);
    return dialog;
}

async function zIndex(locator: Locator): Promise<number> {
    return Number(await locator.evaluate((el) => getComputedStyle(el.closest('.app-overlay') ?? el).zIndex));
}

test.describe('Listes dans une vraie modale (AppModalBase)', () => {
    test('AppSelectField multiple : liste au-dessus de la modale (z-index), focus sur l’option choisie, Échap ferme la liste seule @mobile', async ({
        page
    }) => {
        const dialog = await openListsModal(page);
        await dialog.locator('.app-select-field__menu-icon').click();
        const menu = vSelectMenu(page);
        await expect(menu.getByRole('option')).toHaveCount(5);
        expect(await zIndex(menu)).toBeGreaterThan(await zIndex(dialog));
        await expect(menu.getByRole('option', { name: /^Loyer/ })).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(menu.getByRole('option', { name: /^Parking/ })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('combobox', { name: 'Charges liées', exact: true })).toBeFocused();
        expect(await output(page, 'modale--listes')).toEqual({
            valeur: { ouverte: true, depenses: ['exp-loyer'], categorie: '', pays: 21, tiers: '' },
            evenements: ['modale:update:modelValue true']
        });
    });

    test('AppSelectField : clic dans la modale hors de la liste ferme la liste seule, focus sur la modale @mobile', async ({ page }) => {
        const dialog = await openListsModal(page);
        await dialog.locator('.app-select-field__menu-icon').click();
        await expect(vSelectMenu(page).getByRole('option')).toHaveCount(5);
        await dialog.getByRole('heading', { name: 'Nouveau contrat' }).click();
        await expect(vSelectMenu(page)).toHaveCount(0);
        await expect(dialog).toBeVisible();
        await expect(page.locator('.app-overlay--active')).toHaveCount(1);
        expect(await focusedElement(page)).toMatch(/^div « Nouveau contrat/);
    });

    test('AppSelectField : Tab dans la liste ouverte passe au champ suivant de la modale, la liste reste ouverte', async ({ page }) => {
        const dialog = await openListsModal(page);
        await dialog.locator('.app-select-field__menu-icon').click();
        const menu = vSelectMenu(page);
        await expect(menu.getByRole('option', { name: /^Loyer/ })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(dialog.getByRole('combobox', { name: 'Catégorie' })).toBeFocused();
        await expect(menu).toBeVisible();
        await expect(dialog).toBeVisible();
    });

    test('AppSelect : liste au-dessus de la modale, saisie gardée dans le champ, Tab accepte la complétion @mobile', async ({ page }) => {
        const dialog = await openListsModal(page);
        const input = dialog.getByRole('combobox', { name: 'Catégorie' });
        await input.click();
        const menu = appSelectMenu(page);
        await expect(menu).toBeVisible();
        expect(await zIndex(menu)).toBeGreaterThan(await zIndex(dialog));
        await page.keyboard.type('log');
        await expect(input).toBeFocused();
        await expect(input).toHaveValue('log');
        await page.keyboard.press('Tab');
        await expect(menu).toHaveCount(0);
        await expect(dialog.getByRole('combobox', { name: 'Pays', exact: true })).toBeFocused();
        expect((await output(page, 'modale--listes')).evenements).toEqual(['modale:update:modelValue true', 'categorie "cat-logement"']);
    });

    test('AppSelect : Échap ferme la liste seule ; clic dans la modale hors de la liste aussi @mobile', async ({ page }) => {
        const dialog = await openListsModal(page);
        const input = dialog.getByRole('combobox', { name: 'Catégorie' });
        await input.click();
        await expect(appSelectMenu(page)).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(dialog).toBeVisible();
        await expect(input).toBeFocused();
        await input.click();
        await expect(appSelectMenu(page)).toBeVisible();
        await dialog.getByRole('heading', { name: 'Nouveau contrat' }).click();
        await expect(appSelectMenu(page)).toHaveCount(0);
        await expect(dialog).toBeVisible();
        expect(await focusedElement(page)).toMatch(/^div « Nouveau contrat/);
        expect((await output(page, 'modale--listes')).evenements).toEqual(['modale:update:modelValue true']);
    });

    test('AppAutocomplete : liste au-dessus de la modale, Échap ferme la liste seule, focus gardé @mobile', async ({ page }) => {
        const dialog = await openListsModal(page);
        const input = dialog.getByRole('combobox', { name: 'Pays', exact: true });
        await input.click();
        const menu = vAutocompleteMenu(page);
        await expect(menu.getByRole('option')).toHaveCount(22);
        expect(await zIndex(menu)).toBeGreaterThan(await zIndex(dialog));
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        await expect(dialog).toBeVisible();
        await expect(input).toBeFocused();
    });

    test('TierPicker (démo) : la recherche du menu téléporté garde le focus, Échap ferme le menu seul, la modale persistante reste @mobile', async ({
        page
    }) => {
        await openBenchInDemo(page);
        const dialog = await openListsModal(page);
        const trigger = dialog.getByRole('button', { name: 'Fournisseur' });
        await trigger.click();
        const menu = pickerMenu(page);
        await expect(menu.getByRole('option')).toHaveCount(TIER_OPTIONS);
        expect(await zIndex(menu)).toBeGreaterThan(await zIndex(dialog));
        await settle(page);
        await page.keyboard.press('ArrowDown');
        const search = menu.getByRole('searchbox');
        await expect(search).toBeFocused();
        await page.keyboard.type('swis');
        await expect(search).toHaveValue('swis');
        await expect(menu.getByRole('option')).toHaveCount(2);
        await expect(search).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        await expect(dialog).toBeVisible();
        await expect(trigger).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeVisible();
        expect((await output(page, 'modale--listes')).evenements).toEqual(['modale:update:modelValue true']);
    });
});
