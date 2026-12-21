import type { Locator, Page } from '@playwright/test';
import { benchOutput, benchStage, expect, openBench, test } from '../support/bench';

/**
 * Caractérisation des champs texte (v-text-field, v-textarea, v-form, v-label, AppAmountRangeFields,
 * AuthPasswordField, OtpDigitsInput) sur la section `ChampsTexteBench` du banc.
 *
 * Ces tests décrivent ce que fait l'application AUJOURD'HUI (Vuetify), même quand c'est discutable : la version
 * maison doit les faire passer tels quels. Les écarts constatés sont marqués « Constat » et signalés, pas corrigés.
 * Pas de surcouche dans cette famille : ni Échap qui ferme, ni piège ni retour du focus à vérifier.
 */

const SECTION = 'ChampsTexteBench';

/**
 * Classes Vuetify lues par quelques tests (le reste passe par les rôles et noms accessibles).
 * Elles seront renommées en phase 8 : un seul endroit à mettre à jour.
 */
const CSS = {
    outline: '.v-field__outline',
    outlineStart: '.v-field__outline__start',
    clearable: '.v-field__clearable'
} as const;

type Emis = [string] | [string, unknown];

interface Journal<T = string | null> {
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

/** Épaisseur du contour d'un champ (bord haut du début du contour, en px). */
async function outlineWidth(stage: Locator): Promise<string> {
    return stage
        .locator(CSS.outlineStart)
        .first()
        .evaluate((el) => getComputedStyle(el).borderTopWidth);
}

test.beforeEach(async ({ page }) => {
    await openBench(page, SECTION);
});

test.describe('Champs texte — saisie, v-model et événements', () => {
    test('chaque frappe met à jour le v-model et émet update:modelValue ; focus et blur émettent update:focused', async ({ page }) => {
        const id = 'text-field--vide';
        const input = benchStage(page, id).getByRole('textbox', { name: 'Nom du compte' });
        await input.click();
        await expect(input).toBeFocused();
        await page.keyboard.type('Loyer');
        await expect(input).toHaveValue('Loyer');
        await expect.poll(async () => (await journal(page, id)).modele).toBe('Loyer');
        expect(await emitted(page, id)).toEqual([
            ['update:focused', true],
            ['update:modelValue', 'L'],
            ['update:modelValue', 'Lo'],
            ['update:modelValue', 'Loy'],
            ['update:modelValue', 'Loye'],
            ['update:modelValue', 'Loyer']
        ]);

        // Entrée : l'écouteur keydown posé sur le composant reçoit la touche (enregistrement des modales).
        await page.keyboard.press('Enter');
        await expect.poll(() => emitted(page, id)).toContainEqual(['keydown.enter']);

        // Clic à côté : le champ perd le focus, update:focused(false) puis l'écouteur blur.
        await page.getByRole('heading', { level: 1 }).click();
        await expect(input).not.toBeFocused();
        await expect.poll(async () => (await emitted(page, id)).slice(-2)).toEqual([['update:focused', false], ['blur']]);
        await expect(input).toHaveValue('Loyer');
    });

    test('Tab et Maj+Tab passent d’un champ au suivant sans arrêt intermédiaire', async ({ page }) => {
        const first = benchStage(page, 'text-field--vide').getByRole('textbox', { name: 'Nom du compte' });
        const second = benchStage(page, 'text-field--rempli').getByRole('textbox', { name: 'Nom du compte' });
        await first.focus();
        await page.keyboard.press('Tab');
        await expect(second).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(first).toBeFocused();
    });

    test('focus visible : le contour passe de 1 à 2 px, sans anneau du navigateur', async ({ page }) => {
        const stage = benchStage(page, 'text-field--rempli');
        const input = stage.getByRole('textbox', { name: 'Nom du compte' });
        expect(await outlineWidth(stage)).toBe('1px');
        await benchStage(page, 'text-field--vide').getByRole('textbox').focus();
        await page.keyboard.press('Tab');
        await expect(input).toBeFocused();
        await expect.poll(() => outlineWidth(stage)).toBe('2px');
        await expect(input).toHaveCSS('outline-style', 'none');
        await input.blur();
        await expect.poll(() => outlineWidth(stage)).toBe('1px');
    });

    test('focus dans une page, l’authentification ou le site public : contour en couleur primaire', async ({ page }) => {
        // Constat : Vuetify pose `text-primary` (!important) sur `.v-field__outline` du champ focalisé ; les règles
        // « focus noir » (`.su-page .v-field--focused .v-field__outline`) et « focus rouge » (`.front-wraper …`) ne
        // s'appliquent jamais.
        const primary = await page
            .locator('.v-application')
            .first()
            .evaluate((el) => `rgb(${getComputedStyle(el).getPropertyValue('--v-theme-primary').trim().split(',').join(', ')})`);
        for (const [id, name] of [
            ['text-field--page-vide', 'Nom du compte'],
            ['text-field--auth-identifiant', 'Nom d’utilisateur / Email'],
            ['text-field--public-vide', 'Nom et prénom']
        ] as const) {
            const stage = benchStage(page, id);
            const input = stage.getByRole('textbox', { name });
            const outlineColor = () =>
                stage
                    .locator(CSS.outline)
                    .first()
                    .evaluate((el) => getComputedStyle(el).color);
            expect(await outlineColor(), `${id} au repos`).not.toBe(primary);
            await input.focus();
            await expect.poll(outlineColor, `${id} focalisé`).toBe(primary);
            await input.blur();
        }
    });

    test('clic sur le libellé flottant ou sur le suffixe : le focus va dans le champ', async ({ page }) => {
        const labelled = benchStage(page, 'text-field--libelle');
        const labelledInput = labelled.getByRole('textbox', { name: 'Libellé contient' });
        // Le libellé a `pointer-events: none` : un clic à sa place atteint le champ dessous.
        const label = labelled.getByText('Libellé contient').first();
        await label.scrollIntoViewIfNeeded();
        const box = await label.boundingBox();
        expect(box).toBeTruthy();
        await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
        await expect(labelledInput).toBeFocused();

        const suffixed = benchStage(page, 'text-field--suffixe');
        await suffixed.getByText('CHF', { exact: true }).click();
        await expect(suffixed.getByRole('spinbutton', { name: 'Solde initial' })).toBeFocused();
    });

    test('Échap ne vide pas le champ et ne retire pas le focus', async ({ page }) => {
        const id = 'text-field--recherche-remplie';
        const input = benchStage(page, id).getByRole('textbox', { name: 'Rechercher un ami' });
        await input.focus();
        await page.keyboard.press('Escape');
        await expect(input).toBeFocused();
        await expect(input).toHaveValue('Anna');
        expect(await emitted(page, id)).toEqual([]);
    });

    test('nombre (v-model.number) : flèche haut = + step, modèle numérique', async ({ page }) => {
        const id = 'text-field--nombre';
        const input = benchStage(page, id).getByRole('spinbutton', { name: 'Quantité' });
        await expect(input).toHaveAttribute('step', '0.01');
        await expect(input).toHaveAttribute('min', '0');
        await input.focus();
        await page.keyboard.press('ArrowUp');
        await expect(input).toHaveValue('3.01');
        await expect.poll(async () => (await journal<Journal<number>>(page, id)).modele).toBe(3.01);
        await input.fill('7');
        await expect.poll(async () => (await journal<Journal<number>>(page, id)).modele).toBe(7);
        expect(await emitted(page, id)).toEqual([
            ['update:modelValue', 3.01],
            ['update:modelValue', 7]
        ]);
    });

    test('maxlength : la saisie s’arrête à la limite ; compteur visible au focus seulement', async ({ page }) => {
        const id = 'text-field--compteur';
        const stage = benchStage(page, id);
        const input = stage.getByRole('textbox', { name: 'Surnom' });
        await expect(input).toHaveAttribute('maxlength', '40');
        await expect(stage.getByText('4 / 40')).toBeHidden();
        await input.focus();
        await expect(stage.getByText('4 / 40')).toBeVisible();
        await input.press('End');
        await page.keyboard.type('x'.repeat(45));
        await expect(input).toHaveValue(`Anna${'x'.repeat(36)}`);
        await expect(stage.getByText('40 / 40')).toBeVisible();
        await expect.poll(async () => (await journal(page, id)).modele).toBe(`Anna${'x'.repeat(36)}`);
        expect((await emitted(page, id)).length).toBe(36);
        await input.blur();
        await expect(stage.getByText('40 / 40')).toBeHidden();
    });

    test('counter-value (formulaire de contact) : le compteur ignore les espaces de bord', async ({ page }) => {
        const id = 'textarea--public-compteur';
        const stage = benchStage(page, id);
        const area = stage.getByRole('textbox', { name: 'Votre message' });
        const start = 'Bonjour, comment exporter mes transactions ?';
        await expect(area).toHaveAttribute('maxlength', '2000');
        await expect(stage.getByText(`${start.length} / 2000`)).toBeHidden();
        await area.focus();
        await expect(stage.getByText(`${start.length} / 2000`)).toBeVisible();
        await area.press('End');
        await page.keyboard.type('   ');
        await expect.poll(async () => (await journal(page, id)).modele).toBe(`${start}   `);
        await expect(stage.getByText(`${start.length} / 2000`)).toBeVisible();
        await page.keyboard.type(' Merci');
        await expect(stage.getByText(`${`${start}    Merci`.trim().length} / 2000`)).toBeVisible();
    });

    test('compteur sans maxlength : la saisie dépasse la limite, compteur « 33 / 20 » au focus', async ({ page }) => {
        const id = 'textarea--compteur-depasse';
        const stage = benchStage(page, id);
        const area = stage.getByRole('textbox', { name: 'Note' });
        await expect(area).not.toHaveAttribute('maxlength');
        await expect(stage.getByText('33 / 20')).toBeHidden();
        await area.focus();
        await expect(stage.getByText('33 / 20')).toBeVisible();
        await area.press('End');
        await page.keyboard.type(' Bises');
        await expect(stage.getByText('39 / 20')).toBeVisible();
        await expect.poll(async () => (await journal(page, id)).modele).toBe('Merci pour le repas de dimanche ! Bises');
    });

    test('lecture seule : focalisable, la frappe ne change ni la valeur ni le modèle', async ({ page }) => {
        const id = 'text-field--lecture-seule';
        const input = benchStage(page, id).getByRole('textbox', { name: 'Confédération' });
        await expect(input).toHaveAttribute('readonly', '');
        await input.focus();
        await expect(input).toBeFocused();
        await page.keyboard.type('99');
        await expect(input).toHaveValue('1 234.00');
        expect(await emitted(page, id)).toEqual([]);
    });

    test('désactivé : ni clic, ni tabulation, ni saisie', async ({ page }) => {
        const id = 'text-field--desactive';
        const input = benchStage(page, id).getByRole('textbox', { name: 'Numéro de contribuable' });
        await expect(input).toBeDisabled();
        await input.click({ force: true });
        await expect(input).not.toBeFocused();
        await page.keyboard.type('12');
        await expect(input).toHaveValue('🔒 Illisible');
        // Tab depuis le champ précédent : le champ désactivé est sauté.
        await benchStage(page, 'text-field--compteur').getByRole('textbox', { name: 'Surnom' }).focus();
        await page.keyboard.press('Tab');
        await expect(benchStage(page, 'text-field--lecture-seule').getByRole('textbox', { name: 'Confédération' })).toBeFocused();
        expect(await emitted(page, id)).toEqual([]);
    });

    test('autofocus : le champ affiché à la demande reçoit le focus', async ({ page }) => {
        const id = 'text-field--autofocus';
        const stage = benchStage(page, id);
        await expect(stage.getByRole('textbox')).toHaveCount(0);
        // L'autofocus de Vuetify attend que le champ soit à l'écran (IntersectionObserver) : la scène est centrée.
        await stage.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await stage.getByRole('button', { name: 'Afficher le champ' }).click();
        const input = stage.getByRole('textbox', { name: 'Nom du modèle' });
        await expect(input).toBeFocused();
        await expect.poll(() => emitted(page, id)).toEqual([['update:focused', true]]);
    });
});

test.describe('Champs texte — bouton Vider (clearable)', () => {
    test('hors tabulation ; un clic vide le champ, met le modèle à null et garde le focus', async ({ page }) => {
        const id = 'text-field--recherche-remplie';
        const stage = benchStage(page, id);
        const input = stage.getByRole('textbox', { name: 'Rechercher un ami' });
        const clear = stage.getByRole('button', { name: 'Vider' });
        await expect(clear).toHaveAttribute('tabindex', '-1');

        await input.focus();
        await page.keyboard.press('Tab');
        await expect(clear).not.toBeFocused();
        await expect(input).not.toBeFocused();

        await clear.click();
        await expect(input).toHaveValue('');
        await expect(input).toBeFocused();
        // Constat : le modèle vidé vaut null (pas une chaîne vide).
        await expect.poll(async () => (await journal(page, id)).modele).toBeNull();
        expect(await emitted(page, id)).toEqual([['update:modelValue', null], ['click:clear']]);
        await expect(clear).toBeHidden();
    });

    test('@mobile icône Vider : cachée sans survol à la souris, visible d’emblée sur écran tactile', async ({ page }, testInfo) => {
        const stage = benchStage(page, 'text-field--recherche-remplie');
        const input = stage.getByRole('textbox', { name: 'Rechercher un ami' });
        const opacity = () => stage.locator(CSS.clearable).evaluate((el) => getComputedStyle(el).opacity);
        const touch = testInfo.project.name === 'behavior-w320';
        expect(await opacity()).toBe(touch ? '1' : '0');
        if (touch) await input.tap();
        else await input.click();
        await expect(input).toBeFocused();
        await expect.poll(opacity).toBe('1');
    });
});

test.describe('Champs texte — messages, indices et annonces', () => {
    test('erreur : message relié par aria-describedby, zone role=alert aria-live=polite ; pas d’aria-invalid', async ({ page }) => {
        const stage = benchStage(page, 'text-field--erreur');
        const input = stage.getByRole('textbox', { name: 'Nom du compte' });
        await expect(input).toHaveAccessibleDescription('Le nom est obligatoire.');
        const zoneId = await input.getAttribute('aria-describedby');
        expect(zoneId).toBeTruthy();
        const zone = page.locator(`[id="${zoneId}"]`);
        await expect(zone).toHaveAttribute('role', 'alert');
        await expect(zone).toHaveAttribute('aria-live', 'polite');
        await expect(zone).toHaveText('Le nom est obligatoire.');
        await expect(input).toHaveAttribute('required', '');
        // Constat : Vuetify ne pose pas aria-invalid sur un champ en erreur.
        await expect(input).not.toHaveAttribute('aria-invalid');
    });

    test('erreur sans message (hide-details) : bordure seule, ni zone de messages ni description', async ({ page }) => {
        const stage = benchStage(page, 'text-field--erreur-sans-message');
        const input = stage.getByRole('textbox', { name: 'Prime pour une franchise de 300 CHF' });
        await expect(input).not.toHaveAttribute('aria-describedby');
        await expect(input).toHaveAccessibleDescription('');
        await expect(stage.getByRole('alert')).toHaveCount(0);
        await expect(input).not.toHaveAttribute('aria-invalid');
    });

    test('hide-details="auto" sans message : aucune zone de messages, aucune description', async ({ page }) => {
        const stage = benchStage(page, 'text-field--rempli');
        const input = stage.getByRole('textbox', { name: 'Nom du compte' });
        await expect(input).not.toHaveAttribute('aria-describedby');
        await expect(stage.getByRole('alert')).toHaveCount(0);
    });

    test('indice persistant : affiché au repos, description accessible du champ', async ({ page }) => {
        const stage = benchStage(page, 'text-field--indice-persistant');
        const hint = 'De 0 à 1000. La plus haute l’emporte ; à égalité, le texte le plus long.';
        await expect(stage.getByText(hint)).toBeVisible();
        await expect(stage.getByRole('textbox', { name: 'Priorité' })).toHaveAccessibleDescription(hint);
    });

    test('indice non persistant : affiché et relié au focus, retiré au blur', async ({ page }) => {
        const stage = benchStage(page, 'text-field--indice-au-focus');
        const input = stage.getByRole('textbox', { name: 'IBAN' });
        const hint = 'Format suisse : CH suivi de 19 chiffres.';
        await expect(stage.getByText(hint)).toHaveCount(0);
        await expect(input).not.toHaveAttribute('aria-describedby');
        await input.focus();
        await expect(stage.getByText(hint)).toBeVisible();
        await expect(input).toHaveAccessibleDescription(hint);
        await input.blur();
        await expect(stage.getByText(hint)).toHaveCount(0);
        await expect(input).not.toHaveAttribute('aria-describedby');
    });

    test('compteur : dans la zone role=alert reliée au champ, il devient sa description au focus', async ({ page }) => {
        const stage = benchStage(page, 'text-field--compteur');
        const input = stage.getByRole('textbox', { name: 'Surnom' });
        // La zone de détails existe dès le repos (compteur caché) : le champ y est déjà relié.
        const zoneId = await input.getAttribute('aria-describedby');
        expect(zoneId).toBeTruthy();
        await expect(page.locator(`[id="${zoneId}"]`)).toHaveAttribute('role', 'alert');
        await expect(input).toHaveAccessibleDescription('');
        await input.focus();
        // Constat : le compteur vit dans une région role=alert ; chaque frappe change son texte.
        await expect(input).toHaveAccessibleDescription('4 / 40');
    });

    test('libellé flottant : il nomme le champ ; un libellé v-label sans for ne nomme rien', async ({ page }) => {
        await expect(benchStage(page, 'text-field--libelle-rempli').getByRole('textbox')).toHaveAccessibleName('Nom de la règle');

        // Constat (modales des réglages) : <v-label> n'a pas de for, le champ de mot de passe n'a pas de nom accessible.
        const stage = benchStage(page, 'label--champ-mot-de-passe');
        const label = stage.getByText('Nouveau mot de passe');
        await expect(label).not.toHaveAttribute('for');
        const input = stage.locator('input').first();
        await expect(input).toHaveAttribute('type', 'password');
        await expect(input).toHaveAccessibleName('');
        await label.click();
        await expect(input).not.toBeFocused();
    });
});

test.describe('Zone de texte (v-textarea)', () => {
    test('auto-grow : la hauteur suit les lignes saisies et update:rows est émis', async ({ page }) => {
        const id = 'textarea--vide';
        const area = benchStage(page, id).getByRole('textbox', { name: 'Notes' });
        await expect(area).toHaveAttribute('rows', '3');
        const before = (await area.boundingBox())?.height ?? 0;
        await area.click();
        await page.keyboard.type('Ligne 1\nLigne 2\nLigne 3\nLigne 4\nLigne 5');
        await expect(area).toHaveValue('Ligne 1\nLigne 2\nLigne 3\nLigne 4\nLigne 5');
        await expect.poll(async () => (await area.boundingBox())?.height ?? 0).toBeGreaterThan(before);
        await expect.poll(() => emitted(page, id)).toContainEqual(['update:rows', 5]);
        // Sans barre de défilement : tout le texte est visible.
        expect(await area.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
    });

    test('sans auto-grow : hauteur fixe, le texte défile', async ({ page }) => {
        const id = 'textarea--fixe';
        const area = benchStage(page, id).getByRole('textbox', { name: 'Notes' });
        const before = (await area.boundingBox())?.height ?? 0;
        expect(await area.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
        await area.focus();
        await area.press('ControlOrMeta+End');
        await page.keyboard.type('\nSuite du dossier.');
        await expect.poll(async () => (await journal(page, id)).modele).toContain('Suite du dossier.');
        expect((await area.boundingBox())?.height ?? 0).toBe(before);
    });
});

test.describe('AuthPasswordField', () => {
    test('bouton Afficher / Masquer : bascule le type, garde le focus dans le champ ; Tab mène au bouton', async ({ page }) => {
        const id = 'auth-password-field--vide';
        const stage = benchStage(page, id);
        const input = stage.getByLabel('Mot de passe', { exact: true });
        await expect(input).toHaveAttribute('type', 'password');
        await expect(input).toHaveAttribute('autocomplete', 'current-password');
        await input.click();
        await page.keyboard.type('Secret-42');
        await expect.poll(async () => (await journal(page, id)).modele).toBe('Secret-42');

        await stage.getByRole('button', { name: 'Afficher le mot de passe' }).click();
        await expect(input).toHaveAttribute('type', 'text');
        await expect(input).toBeFocused();
        const hide = stage.getByRole('button', { name: 'Masquer le mot de passe' });
        await expect(hide).toHaveAttribute('title', 'Masquer le mot de passe');

        await page.keyboard.press('Tab');
        await expect(hide).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(input).toHaveAttribute('type', 'password');
        await expect(stage.getByRole('button', { name: 'Afficher le mot de passe' })).toBeFocused();
        await expect(input).toHaveValue('Secret-42');
    });
});

test.describe('OtpDigitsInput', () => {
    function digit(page: Page, n: number): Locator {
        return benchStage(page, 'otp-digits-input--vide')
            .getByRole('group', { name: 'Saisissez votre code à 6 chiffres' })
            .getByRole('textbox', { name: `Chiffre ${n} sur 6` });
    }

    test('groupe nommé ; une case par chiffre (maxlength 1, clavier numérique, code à usage unique)', async ({ page }) => {
        for (let n = 1; n <= 6; n += 1) {
            const box = digit(page, n);
            await expect(box).toHaveAttribute('maxlength', '1');
            await expect(box).toHaveAttribute('inputmode', 'numeric');
            await expect(box).toHaveAttribute('autocomplete', 'one-time-code');
        }
    });

    test('un chiffre par case, le focus passe à la suivante ; complete émis au sixième', async ({ page }) => {
        const id = 'otp-digits-input--vide';
        await digit(page, 1).click();
        await page.keyboard.type('48');
        await expect(digit(page, 1)).toHaveValue('4');
        await expect(digit(page, 2)).toHaveValue('8');
        await expect(digit(page, 3)).toBeFocused();
        await page.keyboard.type('2913');
        await expect(digit(page, 6)).toHaveValue('3');
        await expect(digit(page, 6)).toBeFocused();
        await expect.poll(async () => (await journal(page, id)).modele).toBe('482913');
        expect(await emitted(page, id)).toEqual([
            ['update:modelValue', '4'],
            ['update:modelValue', '48'],
            ['update:modelValue', '482'],
            ['update:modelValue', '4829'],
            ['update:modelValue', '48291'],
            ['update:modelValue', '482913'],
            ['complete', '482913']
        ]);
    });

    test('Retour arrière dans une case vide : le focus revient à la précédente', async ({ page }) => {
        const id = 'otp-digits-input--vide';
        await digit(page, 1).click();
        await page.keyboard.type('48');
        await expect(digit(page, 3)).toBeFocused();
        await page.keyboard.press('Backspace');
        await expect(digit(page, 2)).toBeFocused();
        await expect.poll(async () => (await journal(page, id)).modele).toBe('4');
        await expect(digit(page, 2)).toHaveValue('');
    });

    test('une lettre est refusée : le code ne change pas', async ({ page }) => {
        const id = 'otp-digits-input--vide';
        await digit(page, 1).click();
        await page.keyboard.type('a');
        await expect(digit(page, 1)).toBeFocused();
        expect(await emitted(page, id)).toEqual([]);
        expect((await journal(page, id)).modele).toBe('');
        // Constat : la lettre reste affichée dans la case (le champ contrôlé n'est pas remis à blanc).
        await expect(digit(page, 1)).toHaveValue('a');
    });

    test('collage : les chiffres du presse-papiers remplissent les cases, complete émis', async ({ page }) => {
        const id = 'otp-digits-input--vide';
        await digit(page, 1).focus();
        await digit(page, 1).evaluate((el) => {
            const data = new DataTransfer();
            data.setData('text', 'Code : 482 913');
            el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
        });
        for (const [n, value] of ['4', '8', '2', '9', '1', '3'].entries()) await expect(digit(page, n + 1)).toHaveValue(value);
        await expect(digit(page, 6)).toBeFocused();
        await expect
            .poll(() => emitted(page, id))
            .toEqual([
                ['update:modelValue', '482913'],
                ['complete', '482913']
            ]);
    });

    test('désactivé : les six cases sont désactivées', async ({ page }) => {
        const boxes = benchStage(page, 'otp-digits-input--desactive').getByRole('textbox');
        await expect(boxes).toHaveCount(6);
        for (const box of await boxes.all()) await expect(box).toBeDisabled();
    });

    test('dans une modale sans aria-labelledby : groupe sans nom accessible', async ({ page }) => {
        // Constat (StepUpDialog, TwoFactor*Dialog) : le libellé visible n'est pas relié au groupe des six cases.
        const group = benchStage(page, 'otp-digits-input--modale').getByRole('group');
        await expect(group).toHaveAccessibleName('');
        await expect(group.getByRole('textbox')).toHaveCount(6);
        await expect(group.getByRole('textbox', { name: 'Chiffre 1 sur 6' })).toHaveValue('7');
        await expect(group.getByRole('textbox', { name: 'Chiffre 2 sur 6' })).toHaveValue('3');
    });
});

test.describe('AppAmountRangeFields', () => {
    test('v-model:min / v-model:max ; libellés flottants = noms accessibles ; clavier décimal', async ({ page }) => {
        const id = 'amount-range-fields--vide';
        const stage = benchStage(page, id);
        const min = stage.getByRole('textbox', { name: 'Montant min.' });
        const max = stage.getByRole('textbox', { name: 'Montant max.' });
        for (const field of [min, max]) {
            await expect(field).toHaveAttribute('inputmode', 'decimal');
            await expect(field).toHaveAttribute('autocomplete', 'off');
        }
        await min.fill('50');
        await max.fill('1200.50');
        await expect.poll(() => journal<{ min: string; max: string }>(page, id)).toMatchObject({ min: '50', max: '1200.50' });
        expect(await emitted(page, id)).toEqual([
            ['update:min', '50'],
            ['update:max', '1200.50']
        ]);
        await min.focus();
        await page.keyboard.press('Tab');
        await expect(max).toBeFocused();
    });

    test('dans le filtre Montant : la saisie ne ferme pas le menu ; Réinitialiser vide les deux champs et le ferme', async ({ page }) => {
        const id = 'amount-range-fields--menu';
        const trigger = benchStage(page, id).getByRole('button', { name: /Montant/ });
        await trigger.click();
        const menu = page.locator('.v-overlay__content:has(.app-dropdown-filter)');
        const min = menu.getByRole('textbox', { name: 'Montant min.' });
        const max = menu.getByRole('textbox', { name: 'Montant max.' });
        await expect(min).toHaveValue('50');
        await max.click();
        await page.keyboard.type('900');
        await expect(max).toHaveValue('900');
        await expect(menu).toBeVisible();
        await expect.poll(() => journal<{ min: string; max: string }>(page, id)).toMatchObject({ min: '50', max: '900' });
        expect(await emitted(page, id)).toEqual([
            ['update:max', '9'],
            ['update:max', '90'],
            ['update:max', '900']
        ]);

        await menu.getByRole('button', { name: 'Réinitialiser' }).click();
        await expect(menu).toHaveCount(0);
        await expect.poll(() => journal<{ min: string; max: string }>(page, id)).toMatchObject({ min: '', max: '' });
        expect((await emitted(page, id)).at(-1)).toEqual(['reset']);
    });

    test('@mobile une colonne sous 768 px, deux colonnes au-delà', async ({ page }, testInfo) => {
        const stage = benchStage(page, 'amount-range-fields--vide');
        const min = await stage.getByRole('textbox', { name: 'Montant min.' }).boundingBox();
        const max = await stage.getByRole('textbox', { name: 'Montant max.' }).boundingBox();
        expect(min && max).toBeTruthy();
        if (testInfo.project.name === 'behavior-w320') expect(max!.y).toBeGreaterThan(min!.y);
        else expect(max!.y).toBe(min!.y);
    });
});

test.describe('Formulaire (v-form)', () => {
    test('envoi : toutes les règles sont vérifiées et submit est émis même invalide ; modèle null → false → true', async ({ page }) => {
        const id = 'form--validation';
        const stage = benchStage(page, id);
        const identifier = stage.getByRole('textbox', { name: 'Nom d’utilisateur / Email' });
        const password = stage.getByLabel('Mot de passe', { exact: true });
        const identifierError = 'Saisissez un nom d’utilisateur ou un e-mail.';
        const passwordError = 'Le mot de passe doit contenir au moins 8 caractères, une lettre, un chiffre et un caractère spécial.';

        await expect(stage.locator('form')).toHaveAttribute('novalidate', '');
        expect(await journal<{ valide: boolean | null }>(page, id)).toMatchObject({ valide: null, envois: 0 });
        await expect(stage.getByText(identifierError)).toHaveCount(0);

        await stage.getByRole('button', { name: 'Créer un compte' }).click();
        await expect(stage.getByText(identifierError)).toBeVisible();
        await expect(stage.getByText(passwordError)).toBeVisible();
        await expect(identifier).toHaveAccessibleDescription(identifierError);
        await expect(password).toHaveAccessibleDescription(passwordError);
        await expect.poll(() => journal(page, id)).toMatchObject({ valide: false, envois: 1 });
        expect(await emitted(page, id)).toEqual([['submit'], ['update:modelValue', false]]);

        // Correction : chaque champ est revalidé à la saisie.
        await identifier.fill('anna.muller');
        await expect(stage.getByText(identifierError)).toHaveCount(0);
        await password.fill('Spendup-2026');
        await expect(stage.getByText(passwordError)).toHaveCount(0);
        await expect.poll(() => journal(page, id)).toMatchObject({ valide: true });

        // Entrée dans un champ : envoi implicite du formulaire.
        await identifier.press('Enter');
        await expect.poll(() => journal(page, id)).toMatchObject({ envois: 2 });
    });

    test('règle revalidée à la sortie du champ (blur) dès la première visite', async ({ page }) => {
        const stage = benchStage(page, 'form--validation');
        const identifier = stage.getByRole('textbox', { name: 'Nom d’utilisateur / Email' });
        await identifier.focus();
        await identifier.blur();
        await expect(stage.getByText('Saisissez un nom d’utilisateur ou un e-mail.')).toBeVisible();
        await expect.poll(() => journal(page, 'form--validation')).toMatchObject({ valide: false, envois: 0 });
    });
});
