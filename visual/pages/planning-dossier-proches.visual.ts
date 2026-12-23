import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap, snapScrolled, test } from '../support/bench';

/** Zone « planning » : dossier pour mes proches (sections, proches de confiance, impressions, dossiers confiés). */

const RAIL_HIDDEN = '.su-body--ps > .ps__rail-y, .app-modal-base__body > .ps__rail-y { visibility: hidden !important; }';

/**
 * Ouvre une page de la démo et masque le rail perfect-scrollbar du corps de page et du corps des modales. Ce rail
 * n'apparaît qu'au survol (souris restée sur la page après un clic) et sa taille vient d'une géométrie recalculée à des
 * instants qui dépendent du minutage (AppPageBodyScroll saute une mise à jour pendant la précédente ; AppModalBase ne
 * recalcule qu'à l'ouverture et au défilement) : elle varie d'un passage à l'autre. Les rails toujours visibles (listes
 * AppSelect) restent comparés.
 */
async function openPage(page: Page, path: string, heading: string): Promise<void> {
    await openDemo(page, path, heading);
    await page.addStyleTag({ content: RAIL_HIDDEN });
}

/** Amène l'élément au milieu de la zone qui défile : même position à chaque passage, quel que soit l'état précédent. */
async function center(locator: Locator): Promise<void> {
    await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
}

const TITLE = 'Dossier pour mes proches';

/* ── Aides communes aux scénarios « planning » ── */

/** Ouvre une liste déroulante `AppSelect` et attend ses options. */
async function openSelect(page: Page, combo: Locator): Promise<void> {
    await combo.click();
    await expect(combo).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('option').first()).toBeVisible();
}

/** Referme la liste ouverte (Échap) sans toucher à la modale. */
async function closeSelect(page: Page, combo: Locator): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(combo).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('listbox')).toBeHidden();
}

/** Capture d'une modale : écran visible, ou défilement de son corps quand il dépasse. */
async function snapModal(page: Page, dialog: Locator, name: string): Promise<void> {
    await expect(dialog).toBeVisible();
    const body = dialog.locator('.app-modal-base__body').first();
    const scrolls = (await body.count()) > 0 && (await body.evaluate((el) => el.scrollHeight > el.clientHeight + 1));
    if (scrolls) await snapScrolled(page, name, { container: body });
    else await snap(page, name);
}

/* ── fin des aides communes ── */

/**
 * À 320 px, la carte d'un proche est plus large que l'écran (`.su-page` en overflow-x: hidden ; signalé) : ses boutons
 * Modifier et Retirer sont hors de l'écran et `locator.click()` fait défiler la page à l'horizontale pour les atteindre,
 * ce qu'un doigt ne peut pas faire. Une fois la fenêtre ouverte (elle n'est pas attachée au bouton), la page est ramenée
 * à gauche : derrière la fenêtre, on voit la page telle qu'elle s'affiche.
 */
async function unshift(page: Page): Promise<void> {
    await page.evaluate(() => {
        for (const el of Array.from(document.querySelectorAll('*'))) {
            if (el.scrollLeft && getComputedStyle(el).overflowX === 'hidden') el.scrollLeft = 0;
        }
    });
}

/** Capture d'un aperçu d'impression (calque plein écran qui défile), puis le referme. */
async function snapPrint(page: Page, label: string, name: string): Promise<void> {
    const overlay = page.getByRole('dialog', { name: label });
    await expect(overlay.locator('.legacy-print__paper')).toBeVisible();
    await snapScrolled(page, name, { container: overlay });
    await overlay.getByRole('button', { name: 'Fermer', exact: true }).click();
    await expect(overlay).toBeHidden();
}

function section(page: Page, title: string): Locator {
    return page
        .getByRole('main')
        .locator('.legacy-section')
        .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
}

async function openInvitation(page: Page): Promise<Locator> {
    await openPage(page, '/planning/dossier-proches', TITLE);
    await page.getByRole('main').getByRole('button', { name: 'Inviter un proche' }).click();
    const dialog = page.getByRole('dialog', { name: 'Inviter un proche' });
    await expect(dialog).toBeVisible();
    return dialog;
}

async function openNewItem(page: Page): Promise<Locator> {
    await openPage(page, '/planning/dossier-proches', TITLE);
    await section(page, 'Documents originaux').getByRole('button', { name: 'Ajouter', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Nouvel élément' });
    await expect(dialog).toBeVisible();
    return dialog;
}

test.describe('Planning — dossier pour mes proches', () => {
    test('dossier complet', async ({ page }) => {
        await openPage(page, '/planning/dossier-proches', TITLE);
        await expect(page.getByRole('main').getByRole('heading', { name: 'Dossiers qui me sont confiés' })).toBeVisible();
        await snapScrolled(page, 'dossier');
    });

    test('revue et inactivité', async ({ page }) => {
        await openPage(page, '/planning/dossier-proches', TITLE);
        const main = page.getByRole('main');
        const reminder = main.getByRole('combobox', { name: 'Rappel' });
        await center(reminder);
        await openSelect(page, reminder);
        await snap(page, 'dossier--rappel');
        await closeSelect(page, reminder);

        const inactivity = main.getByRole('combobox', { name: 'Prévenir mes proches' });
        await openSelect(page, inactivity);
        await snap(page, 'dossier--inactivite');
        await closeSelect(page, inactivity);

        await main.getByRole('button', { name: 'Marquer comme revu' }).click();
        await expect(main.getByText(/15 déc\. 2026/).first()).toBeVisible();
        await snap(page, 'dossier--revu');
    });

    test('aperçu du dossier à imprimer', async ({ page }) => {
        await openPage(page, '/planning/dossier-proches', TITLE);
        await page.getByRole('main').getByRole('button', { name: 'Imprimer le dossier' }).click();
        await snapPrint(page, 'Aperçu du dossier à imprimer', 'dossier--impression');
    });

    test('export pour le notaire et kit de récupération', async ({ page }) => {
        await openPage(page, '/planning/dossier-proches', TITLE);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Export pour le notaire' }).click();
        const notary = page.locator('.legacy-print');
        await expect(notary).toBeVisible();
        const label = (await notary.getAttribute('aria-label')) ?? '';
        await snapPrint(page, label, 'dossier--export-notaire');

        await main.getByRole('button', { name: 'Imprimer le kit de récupération' }).click();
        await snapPrint(page, 'Aperçu du kit de récupération à imprimer', 'dossier--kit-recuperation');
    });

    test('proches : invitation et listes', async ({ page }) => {
        const dialog = await openInvitation(page);
        await snapModal(page, dialog, 'dossier--invitation');

        for (const [label, name] of [
            ['Lien avec vous', 'lien'],
            ['Délai avant ouverture', 'delai']
        ] as const) {
            const combo = dialog.getByRole('combobox', { name: label });
            await center(combo);
            await openSelect(page, combo);
            await snap(page, `dossier--invitation--${name}`);
            await closeSelect(page, combo);
        }
    });

    test('proches : invitation, erreurs', async ({ page }) => {
        const dialog = await openInvitation(page);
        await dialog.getByRole('textbox', { name: 'Adresse e-mail' }).fill('marc@');
        await dialog.getByRole('button', { name: 'Envoyer l’invitation' }).click();
        await expect(dialog.getByText('Adresse e-mail invalide.')).toBeVisible();
        const checked = dialog.getByRole('checkbox', { checked: true });
        while ((await checked.count()) > 0) await checked.first().uncheck();
        await expect(dialog.getByText('Choisissez au moins une partie.')).toBeVisible();
        await expect(dialog.getByText('Choisissez au moins un motif.')).toBeVisible();
        await snapModal(page, dialog, 'dossier--invitation--erreurs');
    });

    test('proches : réglages, retrait et ouverture', async ({ page }) => {
        await openPage(page, '/planning/dossier-proches', TITLE);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Modifier les réglages de Marc' }).click();
        const settings = page.getByRole('dialog', { name: 'Réglages du proche' });
        await expect(settings).toBeVisible();
        await unshift(page);
        await snapModal(page, settings, 'dossier--reglages-proche');
        await settings.getByRole('button', { name: 'Fermer' }).click();
        await expect(settings).toBeHidden();

        await main.getByRole('button', { name: 'Retirer Marc' }).click();
        const revoke = page.getByRole('dialog', { name: 'Retirer ce proche ?' });
        await expect(revoke).toBeVisible();
        await unshift(page);
        await snap(page, 'dossier--retrait-proche');
        await revoke.getByRole('button', { name: 'Annuler' }).click();
        await expect(revoke).toBeHidden();

        await main.getByRole('button', { name: 'Ouvrir (décès)' }).click();
        await expect(main.getByRole('button', { name: 'Retirer l’accès' })).toBeVisible();
        await center(main.getByRole('button', { name: 'Retirer l’accès' }));
        await snap(page, 'dossier--acces-ouvert');
    });

    test('mot d’introduction', async ({ page }) => {
        await openPage(page, '/planning/dossier-proches', TITLE);
        await page.getByRole('main').getByRole('button', { name: 'Modifier le mot' }).click();
        const dialog = page.getByRole('dialog', { name: 'Mot d’introduction' });
        await snapModal(page, dialog, 'dossier--mot-introduction');
    });

    test('élément : création et erreurs', async ({ page }) => {
        const dialog = await openNewItem(page);
        await snapModal(page, dialog, 'dossier--element');
        await dialog.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(dialog.locator('.kit-messages__message, [role="alert"]').first()).toBeVisible();
        await snapModal(page, dialog, 'dossier--element--erreurs');
    });

    test('élément : listes et secret', async ({ page }) => {
        const dialog = await openNewItem(page);
        for (const [label, name] of [
            ['Partie', 'partie'],
            ['Fichier de la bibliothèque', 'fichier']
        ] as const) {
            const combo = dialog.getByRole('combobox', { name: label });
            await center(combo);
            await openSelect(page, combo);
            // À 320 px, l'ouverture de la liste fait parfois défiler le corps de la modale : le champ est recentré, et la
            // souris écartée (le champ passait ou non sous elle, bordure survolée ou non).
            await center(combo);
            await page.mouse.move(0, 0);
            await snap(page, `dossier--element--${name}`);
            await closeSelect(page, combo);
        }

        await dialog.getByRole('textbox', { name: 'Texte' }).fill('Mot de passe : Soleil2026!');
        await expect(dialog.getByText('Ce texte ressemble à un secret')).toBeVisible();
        await snapModal(page, dialog, 'dossier--element--secret');
    });

    test('élément : modification, suppression et proposition', async ({ page }) => {
        await openPage(page, '/planning/dossier-proches', TITLE);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Modifier « Testament olographe »' }).click();
        const edit = page.getByRole('dialog', { name: 'Modifier l’élément' });
        await snapModal(page, edit, 'dossier--element-modification');
        await edit.getByRole('button', { name: 'Fermer' }).click();
        await expect(edit).toBeHidden();

        await main.getByRole('button', { name: 'Supprimer « Testament olographe »' }).click();
        const remove = page.getByRole('dialog', { name: 'Supprimer cet élément ?' });
        await expect(remove).toBeVisible();
        await snap(page, 'dossier--element-suppression');
        await remove.getByRole('button', { name: 'Annuler' }).click();
        await expect(remove).toBeHidden();

        // Une proposition s'ajoute directement au dossier.
        await main.getByRole('button', { name: 'Ajouter « Compte courant » au dossier' }).click();
        const added = main.getByRole('button', { name: 'Modifier « Compte courant »' });
        await expect(added).toBeVisible();
        await center(added);
        await snap(page, 'dossier--proposition-ajoutee');
    });

    test('suppression du dossier et dossier confié', async ({ page }) => {
        await openPage(page, '/planning/dossier-proches', TITLE);
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Supprimer le dossier' }).click();
        const confirm = page.getByRole('dialog', { name: 'Supprimer tout le dossier ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'dossier--suppression');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();

        const entrusted = main.locator('[data-test="legacy-entrusted"]');
        await entrusted.getByRole('button', { name: 'Accepter' }).click();
        const request = entrusted.getByRole('button', { name: 'Demander (décès)' });
        await expect(request).toBeVisible();
        await center(request);
        await snap(page, 'dossier--confie-accepte');
        await request.click();
        await entrusted.getByRole('button', { name: 'Simuler la fin du délai' }).click();
        await entrusted.getByRole('button', { name: 'Lire le dossier' }).click();
        await expect(entrusted.getByRole('button', { name: 'Retour' })).toBeVisible();
        await snapScrolled(page, 'dossier--confie-lecture');
    });
});
