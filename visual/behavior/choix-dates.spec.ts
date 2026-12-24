import type { Locator, Page } from '@playwright/test';
import { benchOutput, benchStage, expect, openBench, scrollLikeApp, test } from '../support/bench';

/**
 * Caractérisation du comportement des choix et des dates (AppCheckboxField, AppCheckbox, AppSwitch, AppRadioButton,
 * AppDatePicker, AppCalendar, AppColorPicker) sur la section `ChoixDatesBench` du banc : clavier, souris, focus,
 * ARIA, valeurs et événements émis.
 *
 * Ces tests décrivent ce que fait l'application, même quand c'est discutable. Les écarts constatés sont marqués
 * « Constat » : signalés, pas corrigés.
 * Horloge du banc figée au 15.12.2026 10:00 (Zurich).
 */

const SECTION = 'ChoixDatesBench';

/**
 * Classes des composants lues par quelques tests (le reste passe par les rôles et noms accessibles).
 * Un seul endroit à mettre à jour si elles changent.
 */
const CSS = {
    focusVisible: '.kit-selection-control--focus-visible',
    inputError: '.kit-input--error',
    selectedDay: '.kit-calendar-days__day--selected',
    monthsView: '.app-calendar--months',
    yearView: '.app-calendar--year',
    dayView: '.app-calendar--month',
    selectedSwatch: '.app-color-picker__swatch--selected'
} as const;

type Emis = [string] | [string, unknown];

interface Journal<T = unknown> {
    modele: T;
    emis: Emis[];
}

/** Journal affiché sous un cas (`value` de BenchCase) : modèle et événements émis. */
async function journal<T = Journal>(page: Page, id: string): Promise<T> {
    return JSON.parse((await benchOutput(page, id).textContent()) ?? 'null') as T;
}

async function emitted(page: Page, id: string): Promise<Emis[]> {
    return (await journal<{ emis: Emis[] }>(page, id)).emis;
}

async function model(page: Page, id: string): Promise<unknown> {
    return (await journal(page, id)).modele;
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

/** Amène un cas en haut (ou au centre) de l'écran et renvoie sa scène. */
async function showCase(page: Page, id: string, block: 'start' | 'center' = 'start'): Promise<Locator> {
    await page.locator(`[data-bench="${id}"]`).evaluate((el, where) => el.scrollIntoView({ block: where }), block);
    return benchStage(page, id);
}

/** Clic hors de toute surcouche : coin haut gauche, dans la marge de la page. */
async function clickAside(page: Page): Promise<void> {
    await page.mouse.click(5, 5);
}

/** Surcouche ouverte (menu) et nombre de surcouches ouvertes. */
const openOverlay = (page: Page) => page.locator('.app-overlay--active .app-overlay__content');
const activeOverlays = (page: Page) => page.locator('.app-overlay--active');

/**
 * Surcouches refermées : plus aucune active, et transition de sortie finie (contenu masqué). Le focus se lit après :
 * un élément du calendrier garde le focus jusqu'à ce que son contenu soit masqué.
 */
async function overlaysClosed(page: Page): Promise<void> {
    await expect(activeOverlays(page)).toHaveCount(0);
    await expect(page.locator('.app-overlay__content:visible')).toHaveCount(0);
}

/** Champ d'un AppDatePicker (input en rôle combobox). */
function dateField(page: Page, id: string): Locator {
    return benchStage(page, id).getByRole('combobox');
}

async function openDatePicker(page: Page, id: string): Promise<Locator> {
    const stage = await showCase(page, id);
    const field = stage.getByRole('combobox');
    await field.click();
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    await expect(openOverlay(page).locator('.app-calendar')).toBeVisible();
    return openOverlay(page);
}

test.beforeEach(async ({ page }) => {
    await openBench(page, SECTION);
    await scrollLikeApp(page, { space: 'after' });
});

test.describe('Cases à cocher (AppCheckboxField, AppCheckbox)', () => {
    test('clic sur la case puis sur le libellé : bascule, émet update:modelValue (true puis false)', async ({ page }) => {
        for (const [id, label] of [
            ['checkbox--compact', 'Inclure la note du tiers'],
            ['app-checkbox--non-coche', 'J’ai enregistré mes codes de récupération']
        ] as const) {
            const stage = benchStage(page, id);
            const box = stage.getByRole('checkbox', { name: label });
            await expect(box).not.toBeChecked();
            await box.click();
            await expect(box).toBeChecked();
            await stage.getByText(label, { exact: true }).click();
            await expect(box).not.toBeChecked();
            expect(await emitted(page, id), id).toEqual([
                ['update:modelValue', true],
                ['update:modelValue', false]
            ]);
        }
    });

    test('clavier : Espace bascule, Entrée ne fait rien', async ({ page }) => {
        for (const id of ['checkbox--compact', 'app-checkbox--non-coche', 'app-checkbox--sans-libelle']) {
            const box = benchStage(page, id).getByRole('checkbox');
            await box.focus();
            await page.keyboard.press('Space');
            await expect(box, id).toBeChecked();
            await page.keyboard.press('Enter');
            await expect(box, id).toBeChecked();
            await page.keyboard.press('Space');
            await expect(box, id).not.toBeChecked();
            expect(await emitted(page, id), id).toEqual([
                ['update:modelValue', true],
                ['update:modelValue', false]
            ]);
        }
    });

    test('focus visible : anneau au clavier (classe posée par le composant), aucun après un clic de souris', async ({ page }) => {
        const stage = benchStage(page, 'app-checkbox--coche');
        const box = stage.getByRole('checkbox', { name: 'Règle active' });
        await box.click();
        await expect(box).toBeFocused();
        await expect(stage.locator(CSS.focusVisible)).toHaveCount(0);
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await expect(box).toBeFocused();
        await expect(stage.locator(CSS.focusVisible)).toHaveCount(1);
        await box.blur();
        await expect(stage.locator(CSS.focusVisible)).toHaveCount(0);
    });

    test('Tab parcourt les cases d’une liste une à une (aucun groupe)', async ({ page }) => {
        const stage = benchStage(page, 'app-checkbox--modale-liste');
        const boxes = stage.getByRole('checkbox');
        await expect(boxes).toHaveCount(3);
        await boxes.first().focus();
        for (const name of ['Documents originaux', 'Comptes et placements']) {
            await page.keyboard.press('Tab');
            await expect(stage.getByRole('checkbox', { name })).toBeFocused();
        }
        await page.keyboard.press('Space');
        expect(await emitted(page, 'app-checkbox--modale-liste')).toEqual([['toggle', ['accounts', false]]]);
        expect(await model(page, 'app-checkbox--modale-liste')).toEqual(['essentials']);
    });

    test('« Tout cocher » indéterminé : aria-checked="mixed", clic → tout coché, re-clic → rien de coché', async ({ page }) => {
        const id = 'app-checkbox--indetermine';
        const stage = benchStage(page, id);
        const all = stage.getByRole('checkbox', { name: 'Tout cocher' });
        // Constat : l'état mixte passe par aria-checked (la propriété DOM `indeterminate` reste fausse) ; le champ
        // recopie alors le libellé dans aria-label.
        await expect(all).toHaveAttribute('aria-checked', 'mixed');
        await expect(all).toHaveAttribute('aria-label', 'Tout cocher');
        expect(await all.evaluate((el) => (el as HTMLInputElement).indeterminate)).toBe(false);
        await expect(all).not.toBeChecked();

        await all.click();
        await expect(all).toBeChecked();
        await expect(all).not.toHaveAttribute('aria-checked', /.*/);
        for (const name of ['Swisscom inOne mobile', 'Helsana assurance maladie', 'Netflix Standard']) {
            await expect(stage.getByRole('checkbox', { name })).toBeChecked();
        }
        await all.click();
        await expect(all).not.toBeChecked();
        await expect(stage.getByRole('checkbox', { checked: true })).toHaveCount(0);
        expect((await journal<{ emis: Emis[] }>(page, id)).emis).toEqual([
            ['toggleAll', true],
            ['toggleAll', false]
        ]);

        // Une ligne cochée : « Tout cocher » redevient indéterminé ; toutes : coché.
        await stage.getByRole('checkbox', { name: 'Netflix Standard' }).click();
        await expect(all).toHaveAttribute('aria-checked', 'mixed');
        await stage.getByRole('checkbox', { name: 'Swisscom inOne mobile' }).click();
        await stage.getByRole('checkbox', { name: 'Helsana assurance maladie' }).click();
        await expect(all).toBeChecked();
        await expect(all).not.toHaveAttribute('aria-checked', /.*/);
    });

    test('désactivée : attribut disabled, aucun basculement ni événement', async ({ page }) => {
        for (const [id, name, checked] of [
            ['app-checkbox--desactive', 'IBAN', false],
            ['app-checkbox--desactive-coche', 'Soldes', true]
        ] as const) {
            const box = benchStage(page, id).getByRole('checkbox', { name });
            await expect(box).toBeDisabled();
            await expect(box).toHaveAttribute('aria-disabled', 'true');
            await benchStage(page, id).getByText(name, { exact: true }).click({ force: true });
            if (checked) await expect(box).toBeChecked();
            else await expect(box).not.toBeChecked();
        }
    });

    test('règle (inscription) : message après coché puis décoché, relié par aria-describedby, sans aria-invalid', async ({ page }) => {
        const id = 'checkbox--auth-conditions';
        const stage = benchStage(page, id);
        const box = stage.getByRole('checkbox', { name: /^J’accepte les conditions générales/ });
        const message = 'Vous devez accepter les conditions générales d’utilisation pour créer un compte.';
        // Au repos : aucun message (la règle n'est évaluée qu'après une saisie).
        await expect(stage.getByText(message)).toHaveCount(0);
        await expect(box).not.toHaveAttribute('aria-describedby', /.*/);

        await box.check();
        await expect(stage.getByText(message)).toHaveCount(0);
        await box.uncheck();
        await expect(stage.getByRole('alert')).toHaveText(message);
        await expect(stage.locator(CSS.inputError)).toHaveCount(1);
        const describedBy = await box.getAttribute('aria-describedby');
        expect(describedBy).toBeTruthy();
        await expect(page.locator(`[id="${describedBy}"]`)).toHaveText(message);
        // Constat : aucun aria-invalid sur la case en erreur.
        await expect(box).not.toHaveAttribute('aria-invalid', /.*/);

        await box.check();
        await expect(stage.getByText(message)).toHaveCount(0);
        await expect(stage.locator(CSS.inputError)).toHaveCount(0);
        expect(await emitted(page, id)).toEqual([
            ['update:modelValue', true],
            ['update:modelValue', false],
            ['update:modelValue', true]
        ]);
    });

    test('message d’erreur (contact) : rôle alert, relié par aria-describedby ; liens du libellé à part', async ({ page }) => {
        const stage = benchStage(page, 'checkbox--public-consentement-erreur');
        const box = stage.getByRole('checkbox');
        const message = 'Votre accord est nécessaire pour que nous puissions vous répondre.';
        await expect(stage.getByRole('alert')).toHaveText(message);
        const describedBy = await box.getAttribute('aria-describedby');
        await expect(page.locator(`[id="${describedBy}"]`)).toHaveText(message);
        await expect(box).not.toHaveAttribute('aria-invalid', /.*/);
        await expect(stage.getByRole('link', { name: 'page Protection des données' })).toHaveAttribute('href', '/protection-des-donnees');

        // Sans message : la zone des messages existe quand même (alert vide, pas de hide-details).
        const free = benchStage(page, 'checkbox--public-consentement');
        await expect(free.getByRole('alert')).toHaveText('');
        // Inscription : liens des conditions dans un nouvel onglet.
        const terms = benchStage(page, 'checkbox--auth-conditions');
        for (const name of ['conditions générales d’utilisation', 'page Protection des données']) {
            await expect(terms.getByRole('link', { name })).toHaveAttribute('target', '_blank');
        }
    });

    test('case sans libellé : nom accessible par aria-label', async ({ page }) => {
        const box = benchStage(page, 'app-checkbox--sans-libelle').getByRole('checkbox', { name: 'Sélectionner Migros Genève Cornavin' });
        await expect(box).toHaveAttribute('aria-label', 'Sélectionner Migros Genève Cornavin');
        await box.click();
        expect(await emitted(page, 'app-checkbox--sans-libelle')).toEqual([['update:modelValue', true]]);
    });
});

test.describe('Interrupteurs (AppSwitch)', () => {
    test('rôle et état : case à cocher native (pas de rôle switch), cochée si actif', async ({ page }) => {
        const sw = benchStage(page, 'app-switch--ligne-reglage').getByRole('checkbox', { name: 'Afficher les centimes' });
        // Constat : AppSwitch expose une case à cocher ; aucun rôle « switch » pour les lecteurs d'écran.
        await expect(benchStage(page, 'app-switch--ligne-reglage').getByRole('switch')).toHaveCount(0);
        await expect(sw).toHaveAttribute('type', 'checkbox');
        await expect(sw).toBeChecked();
        await expect(sw).toHaveAttribute('id', 'banc-pref-centimes');
        await expect(benchStage(page, 'app-switch--ligne-reglage-inactif').getByRole('checkbox')).not.toBeChecked();
    });

    test('clavier : Espace bascule, Entrée ne fait rien ; clic sur le libellé externe (for=) bascule', async ({ page }) => {
        const id = 'app-switch--ligne-reglage';
        const stage = benchStage(page, id);
        const sw = stage.getByRole('checkbox');
        await sw.focus();
        await page.keyboard.press('Space');
        await expect(sw).not.toBeChecked();
        await page.keyboard.press('Enter');
        await expect(sw).not.toBeChecked();
        await stage.getByText('Afficher les centimes', { exact: true }).click();
        await expect(sw).toBeChecked();
        expect(await emitted(page, id)).toEqual([
            ['update:modelValue', false],
            ['update:modelValue', true]
        ]);
    });

    test('libellé interne (prop label) et sans libellé (aria-label, title)', async ({ page }) => {
        const labelled = benchStage(page, 'app-switch--libelle');
        await labelled.getByText('Proposer ce modèle à l’import').click();
        await expect(labelled.getByRole('checkbox', { name: 'Proposer ce modèle à l’import' })).not.toBeChecked();
        expect(await emitted(page, 'app-switch--libelle')).toEqual([['update:modelValue', false]]);

        const bare = benchStage(page, 'app-switch--sans-libelle').getByRole('checkbox', { name: 'Actif' });
        await expect(bare).toHaveAttribute('aria-label', 'Actif');
        await expect(bare).toHaveAttribute('title', 'Actif');
        await bare.click();
        await expect(bare).not.toBeChecked();
        expect(await emitted(page, 'app-switch--sans-libelle')).toEqual([['update:modelValue', false]]);
    });

    test('focus visible au clavier, désactivé sans effet', async ({ page }) => {
        const stage = benchStage(page, 'app-switch--modale');
        const sw = stage.getByRole('checkbox', { name: 'Actif' });
        await sw.focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await expect(sw).toBeFocused();
        await expect(stage.locator(CSS.focusVisible)).toHaveCount(1);

        for (const [id, checked] of [
            ['app-switch--desactive', false],
            ['app-switch--desactive-actif', true]
        ] as const) {
            const disabled = benchStage(page, id).getByRole('checkbox');
            await expect(disabled).toBeDisabled();
            await benchStage(page, id).locator('label').click({ force: true });
            if (checked) await expect(disabled).toBeChecked();
            else await expect(disabled).not.toBeChecked();
        }
    });
});

test.describe('Boutons radio (AppRadioButton)', () => {
    test('groupe : rôle radiogroup nommé par aria-label, même name pour les options, valeurs en attribut', async ({ page }) => {
        const group = benchStage(page, 'app-radio--modale').getByRole('radiogroup', { name: 'Solde de départ' });
        await expect(group).toBeVisible();
        const names = await group.getByRole('radio').evaluateAll((els) => els.map((el) => (el as HTMLInputElement).name));
        expect(new Set(names).size).toBe(1);
        await expect(group.getByRole('radio', { name: 'Partir de 0' })).toBeChecked();
        await expect(group.getByRole('radio', { name: 'Saisir un montant' })).toHaveAttribute('value', 'manual');
        // Sans aria-label (portée d'un événement récurrent) : groupe sans nom.
        const unnamed = benchStage(page, 'app-radio--option-desactivee').getByRole('radiogroup');
        await expect(unnamed).not.toHaveAttribute('aria-label', /.*/);
        await expect(unnamed).not.toHaveAttribute('aria-labelledby', /.*/);
    });

    test('Tab entre sur l’option cochée ; flèches : choisissent et émettent, bouclent, sautent l’option désactivée', async ({ page }) => {
        const id = 'app-radio--modale';
        const stage = benchStage(page, id);
        await benchStage(page, 'app-radio--option-desactivee').getByRole('radio', { name: 'Tous les événements' }).focus();
        await page.keyboard.press('Tab');
        await expect(stage.getByRole('radio', { name: 'Partir de 0' })).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(stage.getByRole('radio', { name: 'Saisir un montant' })).toBeFocused();
        await expect(stage.getByRole('radio', { name: 'Saisir un montant' })).toBeChecked();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowDown');
        await expect(stage.getByRole('radio', { name: 'Partir de 0' })).toBeChecked();
        await page.keyboard.press('ArrowUp');
        await expect(stage.getByRole('radio', { name: 'Reprendre le solde de mes comptes' })).toBeChecked();
        await page.keyboard.press('Space');
        expect(await emitted(page, id)).toEqual([
            ['update:modelValue', 'manual'],
            ['update:modelValue', 'accounts'],
            ['update:modelValue', 'zero'],
            ['update:modelValue', 'accounts']
        ]);
        // Tab quitte le groupe (une seule étape de tabulation par groupe).
        await page.keyboard.press('Tab');
        await expect(benchStage(page, 'app-radio--inline').getByRole('radio', { name: 'Sortie' })).toBeFocused();

        // Option désactivée (« Cet événement ») : sautée, la flèche vers le haut boucle sur la dernière.
        const scope = benchStage(page, 'app-radio--option-desactivee');
        await scope.getByRole('radio', { name: 'Cet événement et les suivants' }).focus();
        await page.keyboard.press('ArrowUp');
        await expect(scope.getByRole('radio', { name: 'Tous les événements' })).toBeChecked();
        await page.keyboard.press('ArrowDown');
        await expect(scope.getByRole('radio', { name: 'Cet événement et les suivants' })).toBeChecked();
        await expect(scope.getByRole('radio', { name: 'Cet événement', exact: true })).toBeDisabled();
        expect(await emitted(page, 'app-radio--option-desactivee')).toEqual([
            ['update:modelValue', 'series'],
            ['update:modelValue', 'following']
        ]);
    });

    test('valeurs booléennes (sens d’une ligne) : clic sur le libellé, valeur émise true / false', async ({ page }) => {
        const id = 'app-radio--inline';
        const stage = benchStage(page, id);
        await stage.getByText('Entrée', { exact: true }).click();
        await expect(stage.getByRole('radio', { name: 'Entrée' })).toBeChecked();
        await stage.getByRole('radio', { name: 'Sortie' }).click();
        expect(await emitted(page, id)).toEqual([
            ['update:modelValue', true],
            ['update:modelValue', false]
        ]);
        // Re-clic sur l'option cochée : rien n'est émis.
        await stage.getByRole('radio', { name: 'Sortie' }).click();
        expect(await emitted(page, id)).toHaveLength(2);
    });

    test('focus visible au clavier ; groupe sans choix : Tab entre sur la première option ; groupe désactivé', async ({ page }) => {
        const inline = benchStage(page, 'app-radio--inline');
        await inline.getByRole('radio', { name: 'Sortie' }).focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await expect(inline.getByRole('radio', { name: 'Sortie' })).toBeFocused();
        await expect(inline.locator(CSS.focusVisible)).toHaveCount(1);

        const empty = benchStage(page, 'app-radio--sans-selection');
        await expect(empty.getByRole('radio', { checked: true })).toHaveCount(0);
        await benchStage(page, 'app-radio--hors-modale').getByRole('radio', { name: 'Saisir un montant' }).focus();
        await page.keyboard.press('Tab');
        await expect(empty.getByRole('radio', { name: 'Partir de 0' })).toBeFocused();
        await expect(empty.getByRole('radio', { name: 'Partir de 0' })).not.toBeChecked();

        const disabled = benchStage(page, 'app-radio--desactive');
        for (const radio of await disabled.getByRole('radio').all()) await expect(radio).toBeDisabled();
        await page.keyboard.press('Tab');
        // Le groupe désactivé est sauté : le focus passe au champ suivant de la page.
        expect(await focusedElement(page)).not.toContain('app-radio--desactive');
    });
});

test.describe('Sélecteur de date (AppDatePicker) — champ', () => {
    test('champ : combobox en lecture seule, aria-haspopup="dialog", aria-expanded, aria-controls seulement ouvert', async ({ page }) => {
        const field = dateField(page, 'app-date-picker--libelle');
        await expect(field).toHaveAccessibleName('Date d’acquisition');
        await expect(field).toHaveAttribute('readonly', '');
        await expect(field).toHaveAttribute('aria-haspopup', 'dialog');
        await expect(field).toHaveAttribute('aria-expanded', 'false');
        await expect(field).not.toHaveAttribute('aria-controls', /.*/);
        await expect(field).not.toHaveAttribute('aria-owns', /.*/);
        await expect(field).toHaveAttribute('placeholder', 'Sélectionner une date');
        await expect(field).toHaveValue('');

        await openDatePicker(page, 'app-date-picker--libelle');
        const controls = await field.getAttribute('aria-controls');
        expect(controls).toBeTruthy();
        // aria-controls désigne la surcouche du menu, qui contient le calendrier nommé par le libellé.
        await expect(page.locator(`[id="${controls}"]`).getByRole('dialog', { name: 'Date d’acquisition' })).toBeVisible();
        // Le focus reste dans le champ.
        await expect(field).toBeFocused();
    });

    test('valeur affichée au format de la langue (fr-CH) ; nom : libellé, sinon placeholder', async ({ page }) => {
        await expect(dateField(page, 'app-date-picker--rempli')).toHaveValue('15 déc. 2026');
        await expect(dateField(page, 'app-date-picker--rempli')).toHaveAccessibleName('Date du relevé');
        await expect(dateField(page, 'app-date-picker--rempli-effacable')).toHaveValue('31 mars 2027');
        await expect(dateField(page, 'app-date-picker--placeholder')).toHaveAccessibleName('Sélectionner une date');
        await expect(dateField(page, 'app-date-picker--placeholder')).toHaveAttribute('id', 'banc-contrat-debut');
        await expect(dateField(page, 'app-date-picker--placeholder-personnalise')).toHaveAccessibleName('Date d’opération');
    });

    test('clavier sur le champ : Entrée et Espace n’ouvrent pas ; Flèche bas ouvre, le focus reste dans le champ', async ({ page }) => {
        const field = dateField(page, 'app-date-picker--libelle');
        await showCase(page, 'app-date-picker--libelle');
        await field.focus();
        for (const key of ['Enter', 'Space']) {
            await page.keyboard.press(key);
            await expect(field, key).toHaveAttribute('aria-expanded', 'false');
        }
        await page.keyboard.press('ArrowDown');
        await expect(field).toHaveAttribute('aria-expanded', 'true');
        await expect(openOverlay(page).locator('.app-calendar')).toBeVisible();
        await expect(field).toBeFocused();
        // Tab entre ensuite dans le calendrier.
        await page.keyboard.press('Tab');
        await expect(openOverlay(page).getByRole('button', { name: 'Mois précédent' })).toBeFocused();
    });

    test('fermeture : re-clic sur le champ, Échap, clic à côté ; le focus ne revient pas au champ', async ({ page }) => {
        const field = dateField(page, 'app-date-picker--libelle');
        await openDatePicker(page, 'app-date-picker--libelle');
        await field.click();
        await expect(field).toHaveAttribute('aria-expanded', 'false');
        await overlaysClosed(page);

        // Échap, focus dans le champ (après le clic) : le champ le garde.
        await openDatePicker(page, 'app-date-picker--libelle');
        await page.keyboard.press('Escape');
        await overlaysClosed(page);
        await expect(field).toHaveAttribute('aria-expanded', 'false');
        await expect(field).toBeFocused();

        // Échap, focus dans le calendrier : constat, le focus part sur body (AppMenu le rend à l'enveloppe du champ,
        // qui n'est pas focalisable).
        const overlay = await openDatePicker(page, 'app-date-picker--libelle');
        await page.keyboard.press('Tab');
        await expect(overlay.getByRole('button', { name: 'Mois précédent' })).toBeFocused();
        await page.keyboard.press('Escape');
        await overlaysClosed(page);
        expect(await focusedElement(page)).toBe('body');

        await openDatePicker(page, 'app-date-picker--libelle');
        await clickAside(page);
        await overlaysClosed(page);
        expect(await focusedElement(page)).toBe('body');
        expect(await emitted(page, 'app-date-picker--libelle')).toEqual([]);
    });

    test('choix d’un jour au clic : émet AAAA-MM-JJ, ferme, affiche la date ; réouvert sur le jour choisi', async ({ page }) => {
        const id = 'app-date-picker--libelle';
        const overlay = await openDatePicker(page, id);
        await overlay.getByRole('button', { name: 'jeudi, 3 décembre 2026' }).click();
        await overlaysClosed(page);
        await expect(dateField(page, id)).toHaveValue('3 déc. 2026');
        expect(await emitted(page, id)).toEqual([['update:modelValue', '2026-12-03']]);
        expect(await focusedElement(page)).toBe('body');

        const reopened = await openDatePicker(page, id);
        await expect(reopened.locator(CSS.selectedDay)).toHaveText('3');
        // Re-clic sur le jour déjà choisi : la même date est émise de nouveau, le menu se ferme.
        await reopened.getByRole('button', { name: 'jeudi, 3 décembre 2026' }).click();
        await overlaysClosed(page);
        expect(await emitted(page, id)).toEqual([
            ['update:modelValue', '2026-12-03'],
            ['update:modelValue', '2026-12-03']
        ]);
    });

    test('clavier dans le calendrier : Tab parcourt contrôles puis jours, Espace choisit, Entrée ne choisit pas', async ({ page }) => {
        const id = 'app-date-picker--libelle';
        const overlay = await openDatePicker(page, id);
        const order = [
            'Mois précédent',
            'Sélectionner un mois, déc.',
            'Mois suivant',
            'Année précédente',
            'Sélectionner une année, 2026',
            'Année suivante',
            'mardi, 1 décembre 2026',
            'mercredi, 2 décembre 2026'
        ];
        for (const name of order) {
            await page.keyboard.press('Tab');
            await expect(overlay.getByRole('button', { name, exact: true })).toBeFocused();
        }
        // Flèches : aucune navigation entre les jours.
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowDown');
        await expect(overlay.getByRole('button', { name: 'mercredi, 2 décembre 2026' })).toBeFocused();
        // Constat : Entrée sur un jour ne le choisit pas (AppMenu, close-on-content-click désactivé, intercepte Entrée).
        await page.keyboard.press('Enter');
        await expect(activeOverlays(page)).toHaveCount(1);
        expect(await emitted(page, id)).toEqual([]);
        await overlay.getByRole('button', { name: 'mercredi, 2 décembre 2026' }).focus();
        await page.keyboard.press('Space');
        await overlaysClosed(page);
        expect(await emitted(page, id)).toEqual([['update:modelValue', '2026-12-02']]);
        expect(await focusedElement(page)).toBe('body');
    });

    test('piège du focus : Tab après le dernier jour ferme le calendrier ; Maj+Tab depuis le champ ouvert y entre', async ({ page }) => {
        const id = 'app-date-picker--libelle';
        let overlay = await openDatePicker(page, id);
        await overlay.getByRole('button', { name: 'jeudi, 31 décembre 2026' }).focus();
        await page.keyboard.press('Tab');
        await overlaysClosed(page);
        expect(await focusedElement(page)).toBe('body');

        overlay = await openDatePicker(page, id);
        await expect(dateField(page, id)).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(overlay.getByRole('button', { name: 'Mois précédent' })).toBeFocused();
        await expect(activeOverlays(page)).toHaveCount(1);
    });

    test('aujourd’hui : aria-current="date", nom « Aujourd’hui, … » ; jours nommés en toutes lettres', async ({ page }) => {
        const overlay = await openDatePicker(page, 'app-date-picker--libelle');
        const today = overlay.getByRole('button', { name: "Aujourd'hui, mardi, 15 décembre 2026" });
        await expect(today).toHaveAttribute('aria-current', 'date');
        await expect(today).toHaveText('15');
        await expect(overlay.locator('[aria-current]')).toHaveCount(1);
        await expect(overlay.getByRole('dialog')).toHaveAccessibleName('Date d’acquisition');
    });

    test('vues mois et années : un choix revient à la vue des jours du mois / de l’année choisis', async ({ page }) => {
        const id = 'app-date-picker--libelle';
        const overlay = await openDatePicker(page, id);
        await overlay.getByRole('button', { name: 'Sélectionner un mois, déc.' }).click();
        await expect(overlay.locator(CSS.monthsView)).toBeVisible();
        await expect(overlay.getByRole('button', { name: 'décembre' })).toBeVisible();
        await overlay.getByRole('button', { name: 'mars' }).click();
        await expect(overlay.locator(CSS.dayView)).toBeVisible();
        await expect(overlay.getByRole('button', { name: 'Sélectionner un mois, mars' })).toBeVisible();

        await overlay.getByRole('button', { name: 'Sélectionner une année, 2026' }).click();
        await expect(overlay.locator(CSS.yearView)).toBeVisible();
        // L'année affichée est centrée dans la liste (défilement interne).
        await expect.poll(() => overlay.locator('.kit-calendar-years').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
        await overlay.getByRole('button', { name: '2025' }).click();
        await expect(overlay.locator(CSS.dayView)).toBeVisible();
        await expect(overlay.getByRole('button', { name: 'Sélectionner une année, 2025' })).toBeVisible();
        await expect(overlay.getByRole('button', { name: 'Sélectionner un mois, mars' })).toBeVisible();
        // Naviguer ne choisit rien.
        expect(await emitted(page, id)).toEqual([]);
        await overlay.getByRole('button', { name: 'vendredi, 14 mars 2025' }).click();
        expect(await emitted(page, id)).toEqual([['update:modelValue', '2025-03-14']]);
    });

    test('max = aujourd’hui : jours suivants, mois et année suivants désactivés, années jusqu’à 2026', async ({ page }) => {
        const overlay = await openDatePicker(page, 'app-date-picker--rempli');
        await expect(overlay.getByRole('button', { name: 'mercredi, 16 décembre 2026' })).toBeDisabled();
        await expect(overlay.getByRole('button', { name: "Aujourd'hui, mardi, 15 décembre 2026" })).toBeEnabled();
        await expect(overlay.getByRole('button', { name: 'Mois suivant' })).toBeDisabled();
        await expect(overlay.getByRole('button', { name: 'Année suivante' })).toBeDisabled();
        await expect(overlay.getByRole('button', { name: 'Mois précédent' })).toBeEnabled();
        await overlay.getByRole('button', { name: 'Sélectionner une année, 2026' }).click();
        const years = await overlay.locator('.kit-calendar-years .app-button').allTextContents();
        expect(years.at(-1)?.trim()).toBe('2026');
        expect(years[0]?.trim()).toBe('1926');
    });

    test('min (fin après le début) : ouvert sur le mois choisi, jours avant le min et mois précédent désactivés', async ({ page }) => {
        const overlay = await openDatePicker(page, 'app-date-picker--rempli-effacable');
        await expect(overlay.getByRole('button', { name: 'Sélectionner un mois, mars' })).toBeVisible();
        await expect(overlay.getByRole('button', { name: 'Sélectionner une année, 2027' })).toBeVisible();
        for (let step = 0; step < 3; step += 1) await overlay.getByRole('button', { name: 'Mois précédent' }).click();
        await expect(overlay.getByRole('button', { name: 'Sélectionner un mois, déc.' })).toBeVisible();
        await expect(overlay.getByRole('button', { name: 'mercredi, 9 décembre 2026' })).toBeDisabled();
        await expect(overlay.getByRole('button', { name: 'jeudi, 10 décembre 2026' })).toBeEnabled();
        await expect(overlay.getByRole('button', { name: 'Mois précédent' })).toBeDisabled();
        await expect(overlay.getByRole('button', { name: 'Année précédente' })).toBeDisabled();
    });

    test('effacer : bouton « Vider », émet null sans ouvrir le calendrier ; absent si non effaçable ou vide', async ({ page }) => {
        const id = 'app-date-picker--rempli-effacable';
        const stage = await showCase(page, id);
        const clear = stage.getByRole('button', { name: 'Vider Date de fin' });
        await clear.click();
        await expect(dateField(page, id)).toHaveValue('');
        await expect(dateField(page, id)).toHaveAttribute('aria-expanded', 'false');
        await expect(activeOverlays(page)).toHaveCount(0);
        expect(await emitted(page, id)).toEqual([['update:modelValue', null]]);
        await expect(stage.getByRole('button', { name: /^Vider/ })).toHaveCount(0);
        await expect(benchStage(page, 'app-date-picker--rempli').getByRole('button', { name: /^Vider/ })).toHaveCount(0);
        await expect(benchStage(page, 'app-date-picker--libelle').getByRole('button', { name: /^Vider/ })).toHaveCount(0);
    });

    test('désactivé : champ désactivé, aucun calendrier au clic', async ({ page }) => {
        const field = dateField(page, 'app-date-picker--desactive');
        await expect(field).toBeDisabled();
        await expect(field).toHaveValue('14 juin 1988');
        await showCase(page, 'app-date-picker--desactive');
        await field.click({ force: true });
        await expect(activeOverlays(page)).toHaveCount(0);
        await expect(field).toHaveAttribute('aria-expanded', 'false');
    });

    test('aria-label, error et error-messages passés à AppDatePicker : posés sur la surcouche, pas sur le champ', async ({ page }) => {
        // Constat : AppDatePicker n'a pas `inheritAttrs: false` ; les attributs non déclarés vont au AppMenu, puis à
        // la surcouche (créée à l'ouverture). Le champ garde le nom du placeholder et n'affiche aucune erreur.
        const named = dateField(page, 'app-date-picker--aria-label');
        await expect(named).toHaveAccessibleName('Sélectionner une date');
        await expect(named).not.toHaveAttribute('aria-label', /.*/);
        await openDatePicker(page, 'app-date-picker--aria-label');
        await expect(activeOverlays(page)).toHaveAttribute('aria-label', 'Date de départ');
        await expect(openOverlay(page).getByRole('dialog')).toHaveAccessibleName('Sélectionner une date');
        await page.keyboard.press('Escape');
        await expect(activeOverlays(page)).toHaveCount(0);

        const stage = benchStage(page, 'app-date-picker--erreur');
        await expect(stage.locator(CSS.inputError)).toHaveCount(0);
        await expect(stage.getByText('La date de début est obligatoire.')).toHaveCount(0);
        await expect(dateField(page, 'app-date-picker--erreur')).not.toHaveAttribute('aria-describedby', /.*/);
        await openDatePicker(page, 'app-date-picker--erreur');
        await expect(activeOverlays(page)).toHaveAttribute('error-messages', 'La date de début est obligatoire.');
    });

    test('@mobile à 320 px : le calendrier (328 px) déborde de l’écran ; au milieu de l’écran, il recouvre le champ', async ({
        page
    }, testInfo) => {
        test.skip(testInfo.project.name !== 'behavior-w320', 'Mesures propres à 320 px.');
        const id = 'app-date-picker--libelle';
        const stage = await showCase(page, id, 'center');
        const field = stage.getByRole('combobox');
        await field.click();
        const picker = openOverlay(page).locator('.app-calendar');
        await expect(picker).toBeVisible();
        const fieldBox = await stage.locator('.kit-field').boundingBox();
        const pickerBox = await picker.boundingBox();
        expect(fieldBox && pickerBox).toBeTruthy();
        expect(pickerBox!.width).toBe(328);
        expect(pickerBox!.x + pickerBox!.width).toBeGreaterThan(320);
        // Défaut connu : le haut du calendrier est au-dessus du bas du champ (le champ est recouvert).
        expect(pickerBox!.y).toBeLessThan(fieldBox!.y + fieldBox!.height);
        await openOverlay(page).getByRole('button', { name: 'Sélectionner une année, 2026' }).click();
        await expect(openOverlay(page).locator(CSS.yearView)).toBeVisible();
        const yearsBox = await picker.boundingBox();
        expect(yearsBox!.y).toBeLessThan(fieldBox!.y + fieldBox!.height);
    });
});

test.describe('Calendrier à plat (AppCalendar)', () => {
    test('Entrée et Espace choisissent un jour (hors menu) ; valeur émise en date locale', async ({ page }) => {
        const id = 'date-picker--interactif';
        const stage = await showCase(page, id);
        await stage.getByRole('button', { name: 'jeudi, 10 décembre 2026' }).focus();
        await page.keyboard.press('Enter');
        await expect(stage.locator(CSS.selectedDay)).toHaveText('10');
        await page.keyboard.press('Tab');
        await expect(stage.getByRole('button', { name: 'vendredi, 11 décembre 2026' })).toBeFocused();
        await page.keyboard.press('Space');
        await expect(stage.locator(CSS.selectedDay)).toHaveText('11');
        expect(await emitted(page, id)).toEqual([
            ['update:modelValue', '2026-12-10'],
            ['update:modelValue', '2026-12-11']
        ]);
    });

    test('contrôles : libellés du mois et de l’année suivent la navigation ; la vue des années garde le focus sur son bouton', async ({
        page
    }) => {
        const stage = await showCase(page, 'date-picker--interactif');
        await stage.getByRole('button', { name: 'Mois précédent' }).click();
        await expect(stage.getByRole('button', { name: 'Sélectionner un mois, nov.' })).toBeVisible();
        await stage.getByRole('button', { name: 'Année précédente' }).click();
        await expect(stage.getByRole('button', { name: 'Sélectionner une année, 2025' })).toBeVisible();
        await expect(stage.getByRole('button', { name: 'Sélectionner un mois, nov.' })).toBeVisible();
        const yearButton = stage.getByRole('button', { name: 'Sélectionner une année, 2025' });
        await yearButton.click();
        await expect(stage.locator(CSS.yearView)).toBeVisible();
        await expect(yearButton).toBeFocused();
        await stage.getByRole('button', { name: '2023' }).click();
        await expect(stage.locator(CSS.dayView)).toBeVisible();
        await stage.getByRole('button', { name: 'Sélectionner un mois, nov.' }).click();
        await stage.getByRole('button', { name: 'février' }).click();
        await stage.getByRole('button', { name: 'mardi, 14 février 2023' }).click();
        expect(await emitted(page, 'date-picker--interactif')).toEqual([['update:modelValue', '2023-02-14']]);
    });

    test('premier jour de la semaine : lundi par défaut, dimanche si demandé', async ({ page }) => {
        const weekdays = (id: string) =>
            benchStage(page, id)
                .locator('.kit-calendar-days__weekday')
                .allTextContents()
                .then((days) => days.map((d) => d.trim()).join(' '));
        expect(await weekdays('date-picker--jours')).toBe('L M M J V S D');
        expect(await weekdays('date-picker--dimanche')).toBe('D L M M J V S');
    });
});

test.describe('Sélecteur de couleur (AppColorPicker)', () => {
    test('bouton de la palette : nommé par le libellé, aria-haspopup="menu", aria-expanded ; panneau en rôle dialog', async ({ page }) => {
        const stage = await showCase(page, 'app-color-picker--vide');
        const button = stage.getByRole('button', { name: 'Couleur' });
        await expect(button).toHaveAttribute('aria-haspopup', 'menu');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        const controls = await button.getAttribute('aria-controls');
        expect(controls).toBeTruthy();
        await button.click();
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        const panel = page.getByRole('dialog', { name: 'Couleur' });
        await expect(panel).toBeVisible();
        await expect(page.locator(`[id="${controls}"]`).getByRole('dialog', { name: 'Couleur' })).toBeVisible();
        // Constat : après le clic sur l'icône, le focus est dans le champ hexadécimal (clic dans le KitField).
        await expect(stage.getByRole('textbox')).toBeFocused();
        // Tab entre dans le panneau (premier bouton : Fermer).
        await page.keyboard.press('Tab');
        await expect(panel.getByRole('button', { name: 'Fermer' })).toBeFocused();
    });

    test('ouverture au clavier : Entrée, Espace et Flèche bas sur l’icône ; le focus reste sur l’icône', async ({ page }) => {
        const stage = await showCase(page, 'app-color-picker--vide');
        const button = stage.getByRole('button', { name: 'Couleur' });
        for (const key of ['Enter', 'Space', 'ArrowDown']) {
            await button.focus();
            await page.keyboard.press(key);
            await expect(page.getByRole('dialog', { name: 'Couleur' }), key).toBeVisible();
            await expect(button, key).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(activeOverlays(page)).toHaveCount(0);
        }
    });

    test('fermeture : Échap (focus gardé par le champ), Fermer, Terminé, clic à côté (focus sur body)', async ({ page }) => {
        const stage = await showCase(page, 'app-color-picker--rempli');
        const button = stage.getByRole('button', { name: 'Couleur' });
        const panel = page.getByRole('dialog', { name: 'Couleur' });
        for (const close of ['Escape', 'Fermer', 'Terminé', 'aside'] as const) {
            await button.click();
            await expect(panel).toBeVisible();
            if (close === 'Escape') await page.keyboard.press('Escape');
            else if (close === 'aside') await clickAside(page);
            else await panel.getByRole('button', { name: close }).click();
            await overlaysClosed(page);
            await expect(button, close).toHaveAttribute('aria-expanded', 'false');
            // Après le clic sur l'icône, le focus était dans le champ hexadécimal : Échap l'y laisse ; un bouton du
            // panneau le perd avec le panneau masqué (constat : aucun retour du focus).
            expect(await focusedElement(page), close).toBe(close === 'Escape' ? 'input «  » (app-color-picker--rempli)' : 'body');
        }
        expect(await emitted(page, 'app-color-picker--rempli')).toEqual([]);
    });

    test('préréglage : émet la couleur, met à jour le champ, entoure la pastille, panneau ouvert', async ({ page }) => {
        const id = 'app-color-picker--vide';
        const stage = await showCase(page, id);
        await stage.getByRole('button', { name: 'Couleur' }).click();
        const panel = page.getByRole('dialog', { name: 'Couleur' });
        await expect(panel.locator(CSS.selectedSwatch)).toHaveCount(0);
        await panel.getByRole('button', { name: '#10B981' }).click();
        await expect(stage.getByRole('textbox')).toHaveValue('10B981');
        await expect(panel.getByRole('textbox', { name: 'Code hexadécimal' })).toHaveValue('10B981');
        await expect(panel.locator(CSS.selectedSwatch)).toHaveAttribute('aria-label', '#10B981');
        await expect(panel).toBeVisible();
        expect(await emitted(page, id)).toEqual([['update:modelValue', '#10B981']]);

        // « Sans couleur » : émet null, vide le champ, panneau toujours ouvert.
        await panel.getByRole('button', { name: 'Sans couleur' }).click();
        await expect(stage.getByRole('textbox')).toHaveValue('');
        await expect(panel).toBeVisible();
        expect(await emitted(page, id)).toEqual([
            ['update:modelValue', '#10B981'],
            ['update:modelValue', null]
        ]);
    });

    test('curseur de teinte : rôle slider 0–360, flèches ±5°, émet la couleur', async ({ page }) => {
        const id = 'app-color-picker--rempli';
        const stage = await showCase(page, id);
        await stage.getByRole('button', { name: 'Couleur' }).click();
        const hue = page.getByRole('dialog', { name: 'Couleur' }).getByRole('slider', { name: 'Teinte' });
        await expect(hue).toHaveAttribute('aria-valuemin', '0');
        await expect(hue).toHaveAttribute('aria-valuemax', '360');
        await expect(hue).toHaveAttribute('aria-valuenow', '199');
        await hue.focus();
        await page.keyboard.press('ArrowRight');
        await expect(hue).toHaveAttribute('aria-valuenow', '204');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        await expect(hue).toHaveAttribute('aria-valuenow', '194');
        const values = (await emitted(page, id)).map(([, value]) => value);
        expect(values).toHaveLength(3);
        expect(values.every((value) => typeof value === 'string' && /^#[0-9A-F]{6}$/.test(value))).toBe(true);
        await expect(stage.getByRole('textbox')).toHaveValue(String(values.at(-1)).slice(1));
    });

    test('saisie hexadécimale : 6 chiffres émis à la frappe, 3 à la sortie du champ, caractères invalides filtrés', async ({ page }) => {
        const id = 'app-color-picker--vide';
        const hex = benchStage(page, id).getByRole('textbox');
        await expect(hex).toHaveAttribute('maxlength', '8');
        await hex.click();
        await page.keyboard.type('a1b');
        await expect(hex).toHaveValue('a1b');
        expect(await emitted(page, id)).toEqual([]);
        await page.keyboard.press('Tab');
        await expect(hex).toHaveValue('AA11BB');
        expect(await emitted(page, id)).toEqual([['update:modelValue', '#AA11BB']]);

        await hex.fill('');
        await expect(hex).toHaveValue('');
        await hex.pressSequentially('0ea5e9');
        await expect.poll(() => model(page, id)).toBe('#0EA5E9');
        // Huit chiffres (transparence) : émis tels quels, en majuscules.
        await hex.pressSequentially('80');
        await expect.poll(() => model(page, id)).toBe('#0EA5E980');

        // Caractère invalide : filtré du modèle ; constat : le champ l'affiche tant que la valeur filtrée ne change pas.
        await hex.fill('');
        await hex.pressSequentially('12g');
        await expect(hex).toHaveValue('12g');
        await page.keyboard.press('Tab');
        await expect(hex).toHaveValue('');
        expect(await model(page, id)).toBeNull();
    });

    test('désactivé : champ et bouton désactivés', async ({ page }) => {
        const stage = benchStage(page, 'app-color-picker--desactive');
        await expect(stage.getByRole('textbox')).toBeDisabled();
        await expect(stage.getByRole('button', { name: 'Couleur' })).toBeDisabled();
        await expect(stage.getByRole('textbox')).toHaveValue('F59E0B');
    });
});

// ── Vraies modales et retour arrière ─────────────────────────────────────────

type RouterHost = Element & { __vue_app__?: { config: { globalProperties: { $router?: { push(to: string): Promise<unknown> } } } } };

/** Navigation interne (sans rechargement) : une entrée d'historique que le retour arrière du téléphone dépilera. */
async function routerPush(page: Page, to: string): Promise<void> {
    await page.evaluate(async (target) => {
        const router = (document.querySelector('#app') as RouterHost | null)?.__vue_app__?.config.globalProperties.$router;
        if (!router) throw new Error('Routeur de l’application introuvable.');
        await router.push(target);
    }, to);
}

const BENCH_PATH = `/banc-visuel/${SECTION}?theme=BLUE_THEME&lang=fr`;
const BENCH_URL = new RegExp(`/banc-visuel/${SECTION}\\?theme=BLUE_THEME&lang=fr#retour$`);

/**
 * Prépare un retour arrière : deux entrées poussées par le routeur (`#etape`, puis `#retour`). Le retour arrière
 * vise `#etape`, une entrée ordinaire (vers l'entrée initiale du banc, posée par `router.replace`, rien ne
 * réagit : voir superpositions.spec.ts).
 */
async function pushBackEntry(page: Page): Promise<void> {
    await routerPush(page, `${BENCH_PATH}#etape`);
    await routerPush(page, `${BENCH_PATH}#retour`);
    await expect(page).toHaveURL(BENCH_URL);
}

/** Surcouches actives, de bas en haut : `dialog` (AppDialog) ou `menu` (AppMenu). */
async function overlayStack(page: Page): Promise<string[]> {
    return page
        .locator('.app-overlay--active')
        .evaluateAll((els) =>
            els.map((el) => (el.classList.contains('app-dialog') ? 'dialog' : el.classList.contains('app-menu') ? 'menu' : 'autre'))
        );
}

/** Élément focalisé : dans la modale (`dialog`), dans un menu (`menu`), ailleurs (`page`), ou `body`. */
async function focusZone(page: Page): Promise<string> {
    return page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return 'body';
        return el.closest('.app-menu') ? 'menu' : el.closest('.app-dialog') ? 'dialog' : 'page';
    });
}

/** Vraie modale d'un cas (AppModalBase) ouverte par son bouton, entrée finie. */
async function openRealModal(page: Page, id: string, title: string): Promise<Locator> {
    const stage = await showCase(page, id);
    await stage.getByRole('button', { name: title }).click();
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    await expect.poll(() => emitted(page, id)).toContainEqual(['modale:after-enter']);
    return dialog;
}

const ENTRETIEN = 'app-date-picker--vraie-modale';
const CATEGORIE = 'app-color-picker--vraie-modale';

/** Modale d'entretien ouverte, calendrier de son premier champ (Date, max = aujourd'hui) ouvert au clic. */
async function openModalCalendar(page: Page, index = 0): Promise<{ dialog: Locator; field: Locator; calendar: Locator }> {
    const dialog = await openRealModal(page, ENTRETIEN, 'Nouvel entretien');
    const field = dialog.getByRole('combobox').nth(index);
    await field.click();
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    const calendar = page.locator('.app-menu.app-overlay--active .app-overlay__content');
    await expect(calendar.locator('.app-calendar')).toBeVisible();
    return { dialog, field, calendar };
}

/** Modale de catégorie ouverte, palette d'AppColorPicker ouverte au clic sur l'icône. */
async function openModalPalette(page: Page): Promise<{ dialog: Locator; button: Locator; hex: Locator; panel: Locator }> {
    const dialog = await openRealModal(page, CATEGORIE, 'Nouvelle catégorie');
    const button = dialog.getByRole('button', { name: 'Couleur' });
    await button.click();
    const panel = page.getByRole('dialog', { name: 'Couleur' });
    await expect(panel).toBeVisible();
    return { dialog, button, hex: dialog.getByRole('textbox'), panel };
}

/** Une seule surcouche active (la modale), sortie du menu finie. */
async function onlyModalLeft(page: Page): Promise<void> {
    await expect.poll(() => overlayStack(page)).toEqual(['dialog']);
    await expect(page.locator('.app-menu .app-overlay__content:visible')).toHaveCount(0);
}

test.describe('Retour arrière du téléphone (page.goBack)', () => {
    test('calendrier d’AppDatePicker ouvert : fermé, navigation annulée, aucun événement, focus gardé par le champ @mobile', async ({
        page
    }) => {
        await pushBackEntry(page);
        const id = 'app-date-picker--libelle';
        await openDatePicker(page, id);
        await page.goBack();
        await overlaysClosed(page);
        await expect(page).toHaveURL(BENCH_URL);
        await expect(dateField(page, id)).toHaveAttribute('aria-expanded', 'false');
        await expect(dateField(page, id)).toBeFocused();
        expect(await emitted(page, id)).toEqual([]);
    });

    test('panneau d’AppColorPicker ouvert : fermé, navigation annulée, aucun événement, focus gardé par le champ @mobile', async ({
        page
    }) => {
        await pushBackEntry(page);
        const id = 'app-color-picker--vide';
        const stage = await showCase(page, id);
        const button = stage.getByRole('button', { name: 'Couleur' });
        await button.click();
        await expect(page.getByRole('dialog', { name: 'Couleur' })).toBeVisible();
        await page.goBack();
        await overlaysClosed(page);
        await expect(page).toHaveURL(BENCH_URL);
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(stage.getByRole('textbox')).toBeFocused();
        expect(await emitted(page, id)).toEqual([]);
    });

    test('calendrier ouvert dans une vraie modale : seul le calendrier se ferme ; second retour : la modale persistante reste @mobile', async ({
        page
    }) => {
        await pushBackEntry(page);
        const { dialog, field } = await openModalCalendar(page);
        await page.goBack();
        await onlyModalLeft(page);
        await expect(page).toHaveURL(BENCH_URL);
        await expect(field).toHaveAttribute('aria-expanded', 'false');
        await expect(field).toBeFocused();

        // Modale persistante (AppModalBase par défaut) : le retour arrière la fait rebondir, sans la fermer.
        await page.goBack();
        await expect(page).toHaveURL(BENCH_URL);
        await expect(dialog).toBeVisible();
        expect(await overlayStack(page)).toEqual(['dialog']);
        expect(await journal(page, ENTRETIEN)).toEqual({
            ouverte: true,
            date: '2026-11-20',
            prochaine: null,
            emis: [['declencheur'], ['modale:after-enter']]
        });
    });

    test('palette ouverte dans une vraie modale : seule la palette se ferme ; second retour : la modale reste @mobile', async ({
        page
    }) => {
        await pushBackEntry(page);
        const { dialog, button, hex } = await openModalPalette(page);
        await page.goBack();
        await onlyModalLeft(page);
        await expect(page).toHaveURL(BENCH_URL);
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(hex).toBeFocused();
        await page.goBack();
        await expect(page).toHaveURL(BENCH_URL);
        await expect(dialog).toBeVisible();
        expect(await journal(page, CATEGORIE)).toEqual({
            ouverte: true,
            couleur: '#10B981',
            emis: [['declencheur'], ['modale:after-enter']]
        });
    });
});

test.describe('AppDatePicker dans une vraie modale (AppModalBase, AppDialog)', () => {
    test('calendrier par-dessus la modale ; Échap ne ferme que lui (focus gardé par le champ) ; Échap encore : modale persistante @mobile', async ({
        page
    }) => {
        const { dialog, field, calendar } = await openModalCalendar(page);
        expect(await overlayStack(page)).toEqual(['dialog', 'menu']);
        // Le calendrier est au-dessus de la modale (z-index de la surcouche du menu supérieur).
        const zIndex = await page
            .locator('.app-overlay--active')
            .evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).zIndex)));
        expect(zIndex[1]).toBeGreaterThan(zIndex[0]);
        // Ouvert sur le mois de la date choisie (20 novembre 2026).
        await expect(calendar.getByRole('button', { name: 'vendredi, 20 novembre 2026' })).toBeVisible();
        await expect(field).toBeFocused();

        await page.keyboard.press('Escape');
        await onlyModalLeft(page);
        await expect(field).toHaveAttribute('aria-expanded', 'false');
        await expect(field).toBeFocused();

        // Échap sur la modale persistante : elle reste ouverte (rebond), aucun événement.
        await page.keyboard.press('Escape');
        await expect(dialog).toBeVisible();
        expect(await overlayStack(page)).toEqual(['dialog']);
        expect(await emitted(page, ENTRETIEN)).toEqual([['declencheur'], ['modale:after-enter']]);
    });

    test('clic dans la modale hors du calendrier : ferme le calendrier seul, le focus passe à la modale @mobile', async ({ page }) => {
        const { dialog, field } = await openModalCalendar(page);
        await dialog.getByRole('heading', { name: 'Nouvel entretien' }).click();
        await onlyModalLeft(page);
        await expect(field).toHaveAttribute('aria-expanded', 'false');
        expect(await focusZone(page)).toBe('dialog');
        await expect(field).not.toBeFocused();
        expect(await emitted(page, ENTRETIEN)).toEqual([['declencheur'], ['modale:after-enter']]);
    });

    test('clic sur le voile : ferme le calendrier seul, focus sur body (hors de la modale) ; second clic : la modale reste', async ({
        page
    }) => {
        const { dialog } = await openModalCalendar(page);
        await clickAside(page);
        await onlyModalLeft(page);
        // Constat : le focus quitte la modale (body), le piège du focus ne le ramène pas.
        expect(await focusedElement(page)).toBe('body');
        await clickAside(page);
        await expect(dialog).toBeVisible();
        expect(await overlayStack(page)).toEqual(['dialog']);
        expect(await emitted(page, ENTRETIEN)).toEqual([['declencheur'], ['modale:after-enter']]);
    });

    test('piège du focus : Tab après le dernier jour ferme le calendrier, focus sur body ; Tab suivant : page derrière la modale @mobile', async ({
        page
    }) => {
        const { calendar } = await openModalCalendar(page);
        // Ouvert sur novembre 2026 (date de l'entretien) ; Tab parcourt contrôles puis jours.
        await page.keyboard.press('Tab');
        await expect(calendar.getByRole('button', { name: 'Mois précédent' })).toBeFocused();
        await calendar.getByRole('button', { name: 'lundi, 30 novembre 2026' }).focus();
        await page.keyboard.press('Tab');
        await onlyModalLeft(page);
        // Constat : le focus sort de la modale (body), comme hors modale.
        expect(await focusedElement(page)).toBe('body');
        // Constat : le Tab suivant part dans la page derrière la modale (premier lien du document), la modale
        // restant ouverte : son piège du focus ne le rattrape pas.
        await page.keyboard.press('Tab');
        await expect.poll(() => focusedElement(page)).toBe('a « Aller au contenu » (page)');
        expect(await overlayStack(page)).toEqual(['dialog']);
    });

    test('Maj+Tab depuis le champ ouvert entre dans le calendrier ; Maj+Tab encore : calendrier fermé, focus sur Enregistrer @mobile', async ({
        page
    }) => {
        const { calendar, field } = await openModalCalendar(page, 1);
        await expect(field).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(calendar.getByRole('button', { name: 'Mois précédent' })).toBeFocused();
        expect(await overlayStack(page)).toEqual(['dialog', 'menu']);
        await page.keyboard.press('Shift+Tab');
        await onlyModalLeft(page);
        // Le piège de la modale boucle sur son dernier élément (pied), pas sur le champ précédent.
        await expect(page.getByRole('dialog', { name: 'Nouvel entretien' }).getByRole('button', { name: 'Enregistrer' })).toBeFocused();
    });

    test('choix d’un jour : émis, calendrier fermé, la modale reste ouverte ; le second champ prend ce jour pour min @mobile', async ({
        page
    }) => {
        const { dialog, calendar } = await openModalCalendar(page);
        await calendar.getByRole('button', { name: 'lundi, 30 novembre 2026' }).click();
        await onlyModalLeft(page);
        await expect(dialog.getByRole('combobox').first()).toHaveValue('30 nov. 2026');
        expect(await journal(page, ENTRETIEN)).toEqual({
            ouverte: true,
            date: '2026-11-30',
            prochaine: null,
            emis: [['declencheur'], ['modale:after-enter'], ['date:update:modelValue', '2026-11-30']]
        });
        const next = dialog.getByRole('combobox').nth(1);
        await next.click();
        const second = page.locator('.app-menu.app-overlay--active .app-overlay__content');
        // Champ vide : ouvert sur le mois courant (décembre 2026) ; novembre au mois précédent.
        await expect(second.getByRole('button', { name: 'Sélectionner un mois, déc.' })).toBeVisible();
        await second.getByRole('button', { name: 'Mois précédent' }).click();
        await expect(second.getByRole('button', { name: 'dimanche, 29 novembre 2026' })).toBeDisabled();
        await expect(second.getByRole('button', { name: 'lundi, 30 novembre 2026' })).toBeEnabled();
    });
});

test.describe('AppColorPicker dans une vraie modale (AppModalBase, AppDialog)', () => {
    test('palette par-dessus la modale ; Échap ne ferme qu’elle (focus gardé par le champ) ; clic dans la modale : palette seule fermée @mobile', async ({
        page
    }) => {
        const { dialog, button, hex } = await openModalPalette(page);
        expect(await overlayStack(page)).toEqual(['dialog', 'menu']);
        await expect(hex).toBeFocused();
        await page.keyboard.press('Escape');
        await onlyModalLeft(page);
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(hex).toBeFocused();

        await button.click();
        await expect(page.getByRole('dialog', { name: 'Couleur' })).toBeVisible();
        await dialog.getByRole('heading', { name: 'Nouvelle catégorie' }).click();
        await onlyModalLeft(page);
        expect(await focusZone(page)).toBe('dialog');
        await expect(hex).not.toBeFocused();
        expect(await emitted(page, CATEGORIE)).toEqual([['declencheur'], ['modale:after-enter']]);
    });

    test('clic sur le voile : palette fermée seule, focus sur body (hors de la modale)', async ({ page }) => {
        const { dialog } = await openModalPalette(page);
        await clickAside(page);
        await onlyModalLeft(page);
        expect(await focusedElement(page)).toBe('body');
        await expect(dialog).toBeVisible();
    });

    test('Tab parcourt la palette puis passe au pied de la modale (palette fermée) ; le piège de la modale boucle @mobile', async ({
        page
    }) => {
        const { dialog, panel } = await openModalPalette(page);
        const order: string[] = [];
        for (let step = 0; step < 16; step += 1) {
            await page.keyboard.press('Tab');
            // Le menu reprend le focus à l'image suivante (AppOverlay, captureFocus) : sur un PC lent, la lecture arrivait avant.
            await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            order.push(
                `${await focusZone(page)}:${await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim() ?? '')}`
            );
        }
        expect(order).toEqual([
            'menu:Fermer',
            'menu:Teinte',
            'menu:Code hexadécimal',
            'menu:Aucune couleur',
            'menu:#4F46E5',
            'menu:#0EA5E9',
            'menu:#10B981',
            'menu:#F59E0B',
            'menu:#EF4444',
            'menu:#8B5CF6',
            'menu:#64748B',
            'menu:#2A9D8F',
            'menu:Terminé',
            'dialog:Annuler',
            'dialog:Enregistrer',
            'dialog:Fermer'
        ]);
        await expect(panel).toBeHidden();
        await expect(dialog.getByRole('button', { name: 'Fermer' })).toBeFocused();
        expect(await overlayStack(page)).toEqual(['dialog']);
    });
});
