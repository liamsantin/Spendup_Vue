import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, snap, snapScrolled, test } from '../support/bench';

/**
 * Zone « planning » : outils de calcul (provision d'impôts, comparateur LAMal, remboursement, aides, intérêts composés,
 * retraite). Pages verrouillées dans la démo publique, ouvertes par le banc ; leurs appels sont servis par la démo.
 */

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

test.describe('Planning — provision d’impôts', () => {
    test('vide, erreur, enregistrée et envoi', async ({ page }) => {
        await openPage(page, '/planning/provision-impots', "Provision d'impôts");
        const main = page.getByRole('main');
        const field = main.locator('#tax-provision-reference');
        await expect(field).toBeVisible();
        await snapScrolled(page, 'provision');

        await field.fill('-200');
        await main.getByRole('button', { name: 'Enregistrer', exact: true }).click();
        await expect(main.getByRole('alert').filter({ hasText: 'Saisissez un montant positif.' })).toBeVisible();
        await snap(page, 'provision--erreur');

        await field.fill('9711');
        await main.getByRole('button', { name: 'Enregistrer', exact: true }).click();
        await expect(main.getByRole('button', { name: 'Effacer', exact: true })).toBeVisible();
        await snapScrolled(page, 'provision--enregistree');

        const share = main.getByRole('button', { name: 'Envoyer à un ami' });
        await center(share);
        await share.click();
        const dialog = page.getByRole('dialog', { name: 'Envoyer ce résultat' });
        await snapModal(page, dialog, 'provision--envoi');
    });
});

test.describe('Planning — provision d’impôts, décision de taxation', () => {
    // Décision 2025 simulée par le banc (src/features/demo/visual-bench/routes/planning.ts) : la démo n'en a pas.
    test.use({ benchData: ['planning-provision-decision'] });

    test('provision d’après la dernière décision', async ({ page }) => {
        await openPage(page, '/planning/provision-impots', "Provision d'impôts");
        const main = page.getByRole('main');
        await expect(main.getByRole('progressbar', { name: "Part de l'année déjà payée" })).toBeVisible();
        await expect(main.getByRole('link', { name: 'Voir la déclaration 2025' })).toBeVisible();
        await snapScrolled(page, 'provision--decision');
    });
});

test.describe('Planning — comparateur LAMal', () => {
    test('comparaison', async ({ page }) => {
        await openPage(page, '/planning/comparateur-lamal', 'Comparateur LAMal');
        await expect(page.getByRole('main').getByRole('group', { name: 'Repères' })).toBeVisible();
        await snapScrolled(page, 'lamal');
    });

    test('profil enfant, repère, erreur et enregistrement', async ({ page }) => {
        await openPage(page, '/planning/comparateur-lamal', 'Comparateur LAMal');
        const main = page.getByRole('main');
        await main
            .getByRole('group', { name: 'Repères' })
            .getByRole('button', { name: /^Frais élevés/ })
            .click();
        await expect(main.locator('#lamal-expected')).toHaveValue('3000');
        await snapScrolled(page, 'lamal--frais-eleves');

        const premium = main.getByRole('textbox', { name: /^Prime mensuelle, franchise/ }).first();
        await center(premium);
        await premium.fill('-5');
        await expect(main.getByRole('alert').filter({ hasText: 'Saisissez des montants positifs.' })).toBeVisible();
        await snap(page, 'lamal--erreur');
        await premium.fill('380');
        await expect(main.getByRole('alert')).toHaveCount(0);

        const save = main.getByRole('button', { name: 'Enregistrer cette comparaison' });
        await center(save);
        await save.click();
        await expect(main.getByText('Comparaison enregistrée.')).toBeVisible();
        await expect(main.getByRole('button', { name: 'Supprimer la comparaison enregistrée' })).toBeVisible();
        await snap(page, 'lamal--enregistree');

        await center(main.getByRole('group', { name: 'Pour qui comparer' }));
        await main.getByRole('group', { name: 'Pour qui comparer' }).getByRole('button', { name: 'Enfant' }).click();
        await expect(main.getByText(/^Pour un enfant, les franchises/)).toBeVisible();
        await snapScrolled(page, 'lamal--enfant');
    });
});

test.describe('Planning — calculateur de remboursement', () => {
    test('attente, dette reprise et échéancier', async ({ page }) => {
        await openPage(page, '/planning/simulateur-remboursement', 'Calculateur de remboursement');
        const main = page.getByRole('main');
        await expect(main.getByText('Saisissez le capital et la mensualité pour voir le résultat.')).toBeVisible();
        await snapScrolled(page, 'remboursement');

        const debt = main.locator('#repay-debt');
        await openSelect(page, debt);
        await snap(page, 'remboursement--dettes');
        await page.getByRole('option', { name: /Leasing Golf/ }).click();
        await expect(debt).toHaveAttribute('aria-expanded', 'false');
        // Dette de démo sans amortissement connu : capital et taux repris, mensualité laissée vide.
        await expect(main.locator('#repay-principal')).toHaveValue('6400');
        await snapScrolled(page, 'remboursement--dette-reprise');
        await main.locator('#repay-payment').fill('300');
        await expect(main.locator('.repay__details')).toBeVisible();
        await snapScrolled(page, 'remboursement--dette-reprise--resultat');
    });

    test('saisie libre : échéancier mensuel, erreurs et cas limites', async ({ page }) => {
        await openPage(page, '/planning/simulateur-remboursement', 'Calculateur de remboursement');
        const main = page.getByRole('main');
        const principal = main.locator('#repay-principal');
        const rate = main.locator('#repay-rate');
        const payment = main.locator('#repay-payment');

        await principal.fill('1000');
        await rate.fill('5');
        await payment.fill('100');
        const details = main.locator('.repay__details');
        await expect(details).toBeVisible();
        await details.locator('summary').click();
        await expect(details.locator('table')).toBeVisible();
        await snapScrolled(page, 'remboursement--detail-mensuel');

        await payment.fill('1');
        await expect(main.getByText(/la dette ne diminuerait jamais/)).toBeVisible();
        await snap(page, 'remboursement--jamais-rembourse');

        await rate.fill('0');
        await principal.fill('1000000');
        await payment.fill('500');
        await expect(main.getByText(/le remboursement dépasse 100 ans/)).toBeVisible();
        await snap(page, 'remboursement--trop-long');

        await principal.fill('-5');
        await expect(main.getByRole('alert').filter({ hasText: 'Saisissez un capital' })).toBeVisible();
        await snap(page, 'remboursement--erreur');
    });
});

test.describe('Planning — aides', () => {
    test('catalogue', async ({ page }) => {
        await openPage(page, '/planning/aides', 'Catalogue des aides suisses');
        await expect(page.getByRole('main').locator('.aids__card').first()).toBeVisible();
        await snapScrolled(page, 'aides');
    });

    test('canton, thème et recherche sans résultat', async ({ page }) => {
        await openPage(page, '/planning/aides', 'Catalogue des aides suisses');
        const main = page.getByRole('main');
        const canton = main.locator('#aids-canton');
        await openSelect(page, canton);
        await snap(page, 'aides--canton');
        await page.getByRole('option', { name: 'Vaud (VD)' }).click();
        await expect(canton).toHaveValue('Vaud (VD)');
        await snap(page, 'aides--canton-vaud');

        const theme = main.locator('#aids-theme');
        await openSelect(page, theme);
        await snap(page, 'aides--theme');
        await closeSelect(page, theme);

        await main.locator('#aids-search').fill('zzz');
        await expect(main.getByText('Aucune aide ne correspond à ces critères.')).toBeVisible();
        await snap(page, 'aides--recherche--vide');
    });
});

/** Saisie complète du calculateur (frais et inflation compris) : résultat, graphique et tableau. */
async function fillCompound(page: Page): Promise<void> {
    const main = page.getByRole('main');
    await main.locator('#compound-initial').fill('10000');
    await main.locator('#compound-contribution').fill('200');
    await main.locator('#compound-rate').fill('4');
    await main.locator('#compound-years').fill('20');
    await main.locator('#compound-inflation').fill('1');
    await main.locator('#compound-fee').fill('0.5');
    await expect(main.getByText('Saisissez les chiffres pour voir le résultat.')).toBeHidden();
}

test.describe('Planning — intérêts composés', () => {
    test('attente et erreur', async ({ page }) => {
        await openPage(page, '/planning/interets-composes', 'Calculateur d’intérêts composés');
        const main = page.getByRole('main');
        await expect(main.getByText('Saisissez les chiffres pour voir le résultat.')).toBeVisible();
        await snapScrolled(page, 'interets');

        await main.locator('#compound-rate').fill('150');
        await main.locator('#compound-initial').fill('1000');
        await expect(main.getByRole('alert').filter({ hasText: 'Le rendement doit être compris' })).toBeVisible();
        await snap(page, 'interets--erreur');
    });

    test('listes', async ({ page }) => {
        await openPage(page, '/planning/interets-composes', 'Calculateur d’intérêts composés');
        const main = page.getByRole('main');
        for (const [id, name] of [
            ['compound-frequency', 'frequence'],
            ['compound-timing', 'moment'],
            ['compound-compounding', 'capitalisation']
        ] as const) {
            const combo = main.locator(`#${id}`);
            await center(combo);
            await openSelect(page, combo);
            await snap(page, `interets--${name}`);
            await closeSelect(page, combo);
        }
    });

    test('résultat @breakpoints', async ({ page }) => {
        await openPage(page, '/planning/interets-composes', 'Calculateur d’intérêts composés');
        await fillCompound(page);
        await snapScrolled(page, 'interets--resultat');
    });

    test('objectif et données du graphique', async ({ page }) => {
        await openPage(page, '/planning/interets-composes', 'Calculateur d’intérêts composés');
        const main = page.getByRole('main');
        await fillCompound(page);
        await main.locator('#compound-target').fill('150000');
        await main.getByRole('button', { name: 'Trouver le versement' }).click();
        await expect(main.getByText(/^Pour atteindre/)).toBeVisible();
        await snap(page, 'interets--objectif-versement');
        await main.locator('#compound-target').fill('100000000');
        await main.getByRole('button', { name: 'Trouver la durée' }).click();
        await expect(main.getByText(/^Objectif inatteignable/)).toBeVisible();
        await snap(page, 'interets--objectif-inatteignable');

        const data = main.locator('.app-chart-data');
        await data.locator('summary').click();
        await expect(data.locator('table')).toBeVisible();
        await center(data);
        await snap(page, 'interets--donnees-graphique');
    });

    test('enregistrement, reprise et suppression', async ({ page }) => {
        await openPage(page, '/planning/interets-composes', 'Calculateur d’intérêts composés');
        const main = page.getByRole('main');
        await main.locator('#compound-initial').fill('5000');
        await main.locator('#compound-rate').fill('3');
        await main.locator('#compound-years').fill('10');
        await main.locator('#compound-name').fill('Épargne enfants');
        await main.getByRole('button', { name: 'Enregistrer', exact: true }).click();
        await expect(main.getByText('Calcul enregistré.')).toBeVisible();
        await snap(page, 'interets--enregistre');

        const saved = main.locator('#compound-saved');
        await center(saved);
        await openSelect(page, saved);
        await snap(page, 'interets--calculs-enregistres');
        await closeSelect(page, saved);

        const remove = main.getByRole('button', { name: 'Supprimer', exact: true });
        await center(remove);
        await remove.click();
        await expect(main.getByRole('button', { name: 'Confirmer la suppression' })).toBeVisible();
        await snap(page, 'interets--suppression');
        await main.getByRole('button', { name: /^Annuler/ }).click();
        await expect(main.getByRole('button', { name: 'Supprimer', exact: true })).toBeVisible();
    });
});

test.describe('Planning — retraite', () => {
    test('attente, listes et photo de document', async ({ page }) => {
        await openPage(page, '/planning/retraite', 'Simulateur retraite');
        const main = page.getByRole('main');
        await expect(main.getByText('Indiquez au moins votre année de naissance pour voir le résultat.')).toBeVisible();
        await snapScrolled(page, 'retraite');

        for (const [id, name] of [
            ['retire-gender', 'sexe'],
            ['retire-lpp-mode', 'certificat-lpp']
        ] as const) {
            const combo = main.locator(`#${id}`);
            await center(combo);
            await openSelect(page, combo);
            await snap(page, `retraite--${name}`);
            await closeSelect(page, combo);
        }

        await main.getByRole('button', { name: 'Photographier le document' }).click();
        const capture = page.getByRole('dialog', { name: 'Photographier le document' });
        await expect(capture.getByText('Caméra indisponible : choisissez une photo du document.')).toBeVisible();
        await snapModal(page, capture, 'retraite--photo-document');
    });

    test('certificat LPP : capital projeté et avoir actuel', async ({ page }) => {
        await openPage(page, '/planning/retraite', 'Simulateur retraite');
        const main = page.getByRole('main');
        const mode = main.locator('#retire-lpp-mode');
        for (const [option, label, name] of [
            ['Un capital projeté', 'Capital LPP projeté', 'capital'],
            ['Seulement mon avoir actuel', 'Avoir de vieillesse actuel', 'avoir-actuel']
        ] as const) {
            await center(mode);
            await openSelect(page, mode);
            await page.getByRole('option', { name: option, exact: true }).click();
            await expect(mode).toHaveAttribute('aria-expanded', 'false');
            const capital = main.locator('label[for="retire-lpp-capital"]');
            await expect(capital).toHaveText(label);
            await center(capital);
            await snap(page, `retraite--lpp-${name}`);
        }
    });

    test('résultat, erreur, enregistrement et suppression', async ({ page }) => {
        await openPage(page, '/planning/retraite', 'Simulateur retraite');
        const main = page.getByRole('main');
        await main.locator('#retire-birth').fill('1985');
        await main.locator('#retire-salary').fill('85000');
        await main.locator('#retire-avs').fill('2100');
        await main.locator('#retire-lpp-pension').fill('18000');
        await main.locator('#retire-3a').fill('40000');
        await main.locator('#retire-expenses').fill('6000');
        await expect(main.getByText('Indiquez au moins votre année de naissance pour voir le résultat.')).toBeHidden();
        await expect(main.locator('.su-fig').first()).toBeVisible();
        await snapScrolled(page, 'retraite--resultat');

        await main.getByRole('button', { name: 'Enregistrer', exact: true }).click();
        await expect(main.getByText('Saisie enregistrée.')).toBeVisible();
        const remove = main.getByRole('button', { name: 'Supprimer', exact: true });
        await remove.click();
        await expect(main.getByRole('button', { name: 'Confirmer la suppression' })).toBeVisible();
        await snap(page, 'retraite--suppression');

        await main.locator('#retire-birth').fill('1800');
        await expect(main.getByRole('alert').filter({ hasText: 'Vérifiez vos chiffres' })).toBeVisible();
        await snap(page, 'retraite--erreur');
    });
});
