import type { Locator, Page } from '@playwright/test';
import { expect, menuAtRest, openDemo, settle, snap, snapElement, snapScrolled, test } from '../support/bench';

/** Amis, échanges, partages et foyer (zone « accueil », pages du réseau). */

/** Corps défilant d'une modale (AppModalBase). */
function modalBody(dialog: Locator): Locator {
    return dialog.locator('.app-modal-base__body').first();
}

/**
 * Attend le chargement des images (avatars) apparues après coup : `settle` ne guette le réseau qu'au premier
 * chargement de la page, pas les images d'une liste affichée ensuite (onglet, recherche).
 */
async function imagesLoaded(page: Page): Promise<void> {
    await expect.poll(() => page.evaluate(() => Array.from(document.images).every((image) => image.complete))).toBe(true);
}

/** Ferme une modale par sa croix d'en-tête. */
async function closeDialog(dialog: Locator): Promise<void> {
    await dialog.getByRole('button', { name: 'Fermer' }).first().click();
    await expect(dialog).toBeHidden();
}

/** Ouvre une liste déroulante (AppSelect) et attend ses options. */
async function openSelect(page: Page, scope: Locator, label: string): Promise<Locator> {
    await scope.getByRole('combobox', { name: label }).click();
    const listbox = page.getByRole('listbox', { name: label });
    await expect(listbox).toBeVisible();
    return listbox;
}

/** Referme une liste déroulante ouverte (Échap) et attend sa disparition. */
async function closeSelect(page: Page, listbox: Locator): Promise<void> {
    await page.keyboard.press('Escape');
    await expect(listbox).toBeHidden();
}

/**
 * Conversation d'échanges : sous 900 px, la page masque son titre dès qu'une personne est choisie
 * (le fil prend la place), le repère d'ouverture est donc un élément du fil.
 */
async function openThread(page: Page, path: string, text: string): Promise<void> {
    await openDemo(page, path, page.getByText(text));
}

/**
 * Ramène à gauche tout ce qui a défilé horizontalement. Page Foyer à 320 px : le contenu déborde à droite (bug
 * signalé) et un clic sur un bouton hors écran décale la page. Sans effet quand rien n'a défilé.
 */
async function resetScrollX(page: Page): Promise<void> {
    await page.evaluate(() => {
        for (const el of Array.from(document.querySelectorAll('*'))) if (el.scrollLeft !== 0) el.scrollLeft = 0;
    });
}

/** Amène un élément en haut de son conteneur qui défile (section d'une longue page), une fois la page posée. */
async function scrollToTop(page: Page, locator: Locator): Promise<void> {
    await settle(page);
    await locator.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await resetScrollX(page);
}

/**
 * Ramène au début chaque conteneur qui défile autour d'un élément, une fois la page posée : message d'erreur affiché
 * en tête de page alors que le clic qui l'a provoqué avait fait défiler la page plus bas.
 */
async function scrollToStart(page: Page, locator: Locator): Promise<void> {
    await settle(page);
    await locator.evaluate((el) => {
        for (let node = el.parentElement; node; node = node.parentElement) node.scrollTop = 0;
        if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
    });
    await resetScrollX(page);
}

/** Onglet de la page Amis (`?tab=`), sélectionné quand il porte aria-current. */
async function friendsTab(page: Page, name: RegExp): Promise<void> {
    const tab = page.getByRole('navigation', { name: 'Amis' }).getByRole('button', { name });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', /.+/);
    await imagesLoaded(page);
}

test.describe('Accueil — réseau', () => {
    test('amis : liste, menu d’actions, surnom, retrait', async ({ page }, testInfo) => {
        await openDemo(page, '/friends', 'Amis');
        // Un avatar de la liste (320 px) : rééchantillonnage variable selon les images déjà décodées par le navigateur
        // (voir echanges--marc). Banc complet du 2026-12-20 : 4 pixels au-delà du seuil dans chacune des 3 captures
        // (écarts de 1 à 4 niveaux) ; pas reproduit avec ce fichier seul (3 passages, 2026-12-21).
        const avatarNoise = testInfo.project.name === 'pages-w320-dark' ? { maxDiffPixels: 4 } : {};
        await snapScrolled(page, 'amis', avatarNoise);

        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Plus d’actions' }).first().click();
        const nickname = page.getByRole('button', { name: 'Surnom', exact: true });
        await expect(nickname).toBeVisible();
        await snap(page, 'amis--actions', avatarNoise);

        await nickname.click();
        const nicknameDialog = page.getByRole('dialog', { name: 'Modifier le surnom' });
        await expect(nicknameDialog.getByRole('textbox', { name: 'Surnom' })).toBeVisible();
        await snap(page, 'amis--surnom', avatarNoise);
        await nicknameDialog.getByRole('button', { name: 'Annuler' }).click();
        await expect(nicknameDialog).toBeHidden();

        await main.getByRole('button', { name: 'Plus d’actions' }).first().click();
        await page.getByRole('button', { name: 'Retirer', exact: true }).click();
        const confirm = page.getByRole('dialog', { name: 'Retirer cet ami ?' });
        await expect(confirm).toBeVisible();
        // Avatars de la liste (sous le voile) masqués : rééchantillonnage variable d'un passage à l'autre à 320 px
        // (mesuré le 2026-12-16, voir echanges--marc) ; la liste elle-même est photographiée dans amis.
        await snap(page, 'amis--confirmation-retrait', { mask: [main.locator('.su-person__avatar')] });
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();
    });

    test('amis : demandes, découvrir, demande d’ami', async ({ page }) => {
        await openDemo(page, '/friends', 'Amis');

        await friendsTab(page, /^Demandes/);
        await expect(page.getByText('Demandes reçues', { exact: true })).toBeVisible();
        await snapScrolled(page, 'amis--demandes');

        await friendsTab(page, /^Découvrir/);
        const search = page.getByRole('searchbox', { name: 'Rechercher des utilisateurs' });
        await expect(search).toBeVisible();
        await snap(page, 'amis--decouvrir');

        // Résultats variés : déjà ami, demande envoyée, personne à ajouter.
        await search.fill('ar');
        const add = page.getByRole('main').getByRole('button', { name: 'Ajouter', exact: true }).first();
        await expect(add).toBeVisible();
        await imagesLoaded(page);
        await snapScrolled(page, 'amis--decouvrir--resultats');

        await add.click();
        const request = page.getByRole('dialog', { name: 'Envoyer une demande d’ami' });
        await expect(request.getByRole('textbox')).toBeVisible();
        await snap(page, 'amis--decouvrir--demande');
        await request.getByRole('button', { name: 'Annuler' }).click();
        await expect(request).toBeHidden();
    });

    test('amis : bloqués (vide, puis une personne bloquée)', async ({ page }) => {
        await openDemo(page, '/friends', 'Amis');
        await friendsTab(page, /^Bloqués/);
        await expect(page.getByText('Aucun utilisateur bloqué.')).toBeVisible();
        await snap(page, 'amis--bloques-vide');

        // Démo : le blocage ne touche que ce navigateur (contexte neuf à chaque test).
        await friendsTab(page, /^Mes amis/);
        await page.getByRole('main').getByRole('button', { name: 'Plus d’actions' }).last().click();
        await page.getByRole('button', { name: 'Bloquer', exact: true }).click();
        await friendsTab(page, /^Bloqués/);
        await expect(page.getByRole('button', { name: 'Débloquer' })).toBeVisible();
        await snap(page, 'amis--bloques');
    });

    test('échanges : liste, recherche sans résultat', async ({ page }) => {
        await openDemo(page, '/echanges', 'Échanges');
        // Sous 900 px, la liste occupe seule l'écran (pas d'invitation « Choisissez une conversation »).
        await expect(page.getByRole('link', { name: /^marc/ })).toBeVisible();
        await snapScrolled(page, 'echanges');

        await page.getByRole('searchbox', { name: 'Rechercher une personne' }).fill('zz');
        await expect(page.getByRole('link', { name: /^marc/ })).toBeHidden();
        await snap(page, 'echanges--recherche-vide');
    });

    test('échanges : conversation avec Marc (depuis /friends/:publicId) @breakpoints', async ({ page }) => {
        // L'ancienne fiche d'un ami redirige vers sa conversation.
        await openThread(page, '/friends/FRDMARC', 'ticket-restaurant.pdf');
        await expect(page).toHaveURL(/\/demo\/echanges\/FRDMARC$/);
        // Avatars des bulles (32 px réduits) masqués : leur rééchantillonnage diffère selon les images décodées avant
        // dans le même navigateur (320 px : écart constant entre ce test seul et le fichier entier, mesuré le 2026-12-16).
        await snapScrolled(page, 'echanges--marc', { mask: [page.locator('.bubble-row__avatar img')] });

        await page.getByRole('button', { name: 'Revoir et accepter' }).click();
        const review = page.getByRole('dialog', { name: 'Revoir le modèle de budget' });
        await expect(review.getByText('Courses').first()).toBeVisible();
        await snapScrolled(page, 'echanges--marc--modele-budget', { container: modalBody(review) });
        await closeDialog(review);

        await page.getByRole('button', { name: /^Envoyer quelque chose à marc/ }).click();
        const send = page.getByRole('dialog', { name: 'Envoyer un fichier' });
        await expect(send).toBeVisible();
        await snap(page, 'echanges--marc--envoi');
        await closeDialog(send);
    });

    test('échanges : modèle de budget reçu (listes catégorie et devise)', async ({ page }) => {
        await openThread(page, '/echanges/FRDMARC', 'ticket-restaurant.pdf');
        await page.getByRole('button', { name: 'Revoir et accepter' }).click();
        const review = page.getByRole('dialog', { name: 'Revoir le modèle de budget' });
        await expect(review.getByText('Courses').first()).toBeVisible();
        for (const [label, slug] of [
            ['Catégorie', 'categorie'],
            ['Devise', 'devise']
        ] as const) {
            // Modale posée et liste en haut de son corps avant le clic : un clic sur un élément qui bouge encore est
            // retenté par Playwright, et chaque essai fait défiler la modale autrement (capture variable à 320 px).
            const combobox = review.getByRole('combobox', { name: label, exact: true }).first();
            await scrollToTop(page, combobox);
            await combobox.click();
            const list = page.getByRole('listbox', { name: label, exact: true });
            await expect(list).toBeVisible();
            await snap(page, `echanges--marc--modele-budget--${slug}`);
            await closeSelect(page, list);
        }
        await closeDialog(review);
    });

    test('échanges : conversation avec Chloé', async ({ page }) => {
        await openThread(page, '/echanges/FRDCHLO', 'Netflix');
        await snapScrolled(page, 'echanges--chloe');
    });

    test('échanges : charge récurrente reçue (compte prévu)', async ({ page }) => {
        await openThread(page, '/echanges/FRDCHLO', 'Netflix');
        // Netflix Standard : seule charge récurrente du fil ; modale plein écran sous 600 px.
        await page.getByRole('button', { name: 'Choisir le compte et accepter' }).first().click();
        const accept = page.getByRole('dialog', { name: 'Ajouter la charge récurrente' });
        const account = accept.getByRole('combobox', { name: 'Compte prévu' });
        // Comptes chargés : la liste reste désactivée pendant le chargement.
        await expect(account).toBeEnabled();
        await snap(page, 'echanges--chloe--charge-recurrente');

        const accounts = await openSelect(page, accept, 'Compte prévu');
        await expect(accounts.getByRole('option').first()).toBeVisible();
        await snap(page, 'echanges--chloe--charge-recurrente--compte');
        await closeSelect(page, accounts);
        await closeDialog(accept);
    });

    test('partages', async ({ page }) => {
        await openDemo(page, '/partages', 'Partages');
        await expect(page.getByText('Aucun partage.', { exact: false })).toBeVisible();
        await snap(page, 'partages');
    });

    test('foyer @breakpoints', async ({ page }) => {
        // Grille à deux colonnes (su-split) repliée en une seule sous 768 px.
        await openDemo(page, '/foyer', 'Famille Démo');
        await snapScrolled(page, 'foyer');
    });

    test('foyer : modifier (devise, nom vide), exclusion', async ({ page }) => {
        await openDemo(page, '/foyer', 'Famille Démo');

        await page.getByRole('button', { name: 'Modifier', exact: true }).click();
        const edit = page.getByRole('dialog', { name: 'Modifier le foyer' });
        await expect(edit.getByRole('textbox').first()).toBeVisible();
        await snap(page, 'foyer--modifier');
        const currency = await openSelect(page, edit, 'Devise');
        await snap(page, 'foyer--modifier--devise');
        await closeSelect(page, currency);
        // Nom vidé : « Enregistrer » se désactive (pas de message d'erreur).
        await edit.getByRole('textbox').first().fill('');
        await expect(edit.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
        await snap(page, 'foyer--modifier--nom-vide');
        await closeDialog(edit);

        await page.getByRole('main').getByRole('button', { name: 'Exclure' }).first().click();
        const confirm = page.getByRole('dialog', { name: 'Exclure ce membre ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'foyer--confirmation-exclusion');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();
    });

    test('foyer : listes de la page (type, compte, ami, durée du code)', async ({ page }) => {
        await openDemo(page, '/foyer', 'Famille Démo');
        const main = page.getByRole('main');
        for (const [label, slug] of [
            ['Type', 'creer-en-commun--type'],
            ['Compte', 'creer-en-commun--compte'],
            ['Ami', 'inviter--ami'],
            ['Valable', 'code--duree']
        ] as const) {
            const list = await openSelect(page, main, label);
            await snap(page, `foyer--${slug}`);
            await closeSelect(page, list);
        }

        // Banque du compte commun (BankPicker : bouton + menu avec recherche, pays et liste). Le menu s'ouvre avec la seule
        // option « aucune » puis grandit quand la recherche répond : selon que le menu est placé avant ou après cette
        // arrivée, il se retrouve au-dessus ou en dessous du bouton (mesuré le 2026-12-16 au second rejeu, 5 workers).
        // Premier passage pour charger la liste, puis réouverture : le menu s'ouvre d'emblée à sa taille finale.
        const bank = main.getByRole('button', { name: 'Banque', exact: true });
        const banks = page.getByRole('listbox', { name: 'Banque', exact: true });
        await bank.click();
        await expect(banks.getByRole('option').nth(1)).toBeVisible();
        await settle(page);
        await closeSelect(page, banks);
        await settle(page);
        await bank.click();
        await expect(banks.getByRole('option').nth(1)).toBeVisible();
        await menuAtRest(page);
        await snap(page, 'foyer--creer-en-commun--banque');
        await closeSelect(page, banks);
    });

    test('foyer : code d’invitation, transfert, dissolution', async ({ page }) => {
        await openDemo(page, '/foyer', 'Famille Démo');
        const main = page.getByRole('main');

        // Le lien (et son QR) contient l'origine du serveur, donc le port du passage : masqués dans toutes les captures
        // où le code reste affiché (rejeu sur un autre port : 940 px d'écart sur le QR, mesuré le 2026-12-16). L'instantané
        // ARIA garde le lien (Playwright y remplace le port par \d+), sauf ici où il ne garantit rien de plus.
        await main.getByRole('button', { name: 'Activer le code' }).click();
        const qr = main.getByRole('img', { name: "QR du lien d'invitation" });
        await expect(qr).toBeVisible();
        const link = main.getByText(/\/foyer\/rejoindre\//);
        const portDependent = [link, qr];
        await settle(page);
        await qr.scrollIntoViewIfNeeded();
        await snap(page, 'foyer--code-actif', { mask: portDependent, aria: false });

        const owner = await openSelect(page, main, 'Nouveau propriétaire');
        await snap(page, 'foyer--transfert', { mask: portDependent });
        await owner.getByRole('option').first().click();
        await expect(owner).toBeHidden();
        await main.getByRole('button', { name: 'Transférer', exact: true }).click();
        const transfer = page.getByRole('dialog', { name: 'Transférer la propriété ?' });
        await expect(transfer).toBeVisible();
        await snap(page, 'foyer--confirmation-transfert', { mask: portDependent });
        await transfer.getByRole('button', { name: 'Annuler' }).click();
        await expect(transfer).toBeHidden();

        await main.getByRole('button', { name: 'Dissoudre le foyer' }).click();
        const dissolve = page.getByRole('dialog', { name: 'Dissoudre le foyer ?' });
        await expect(dissolve).toBeVisible();
        await snap(page, 'foyer--confirmation-dissolution', { mask: portDependent });
        await dissolve.getByRole('button', { name: 'Annuler' }).click();
        await expect(dissolve).toBeHidden();
    });

    test('foyer : invitation envoyée (en attente)', async ({ page }) => {
        // Démo : l'invitation ne touche que ce navigateur (contexte neuf à chaque test).
        await openDemo(page, '/foyer', 'Famille Démo');
        const main = page.getByRole('main');
        const friend = await openSelect(page, main, 'Ami');
        await friend.getByRole('option').first().click();
        await expect(friend).toBeHidden();
        await main.getByRole('button', { name: 'Inviter', exact: true }).click();
        const pending = main.getByRole('heading', { level: 3, name: 'En attente' });
        await expect(pending).toBeVisible();
        await expect(main.getByText('Aucun ami à inviter.', { exact: false })).toBeVisible();
        // Souris hors du corps de page : sinon le rail perfect-scrollbar, affiché au survol, entre dans la capture.
        await page.mouse.move(0, 0);
        await scrollToTop(page, pending);
        await snap(page, 'foyer--invitation-envoyee');
    });

    test('foyer : propriété transférée (admin), confirmation pour quitter', async ({ page }) => {
        await openDemo(page, '/foyer', 'Famille Démo');
        const main = page.getByRole('main');
        const owner = await openSelect(page, main, 'Nouveau propriétaire');
        await owner.getByRole('option').first().click();
        await expect(owner).toBeHidden();
        await main.getByRole('button', { name: 'Transférer', exact: true }).click();
        const transfer = page.getByRole('dialog', { name: 'Transférer la propriété ?' });
        await transfer.getByRole('button', { name: 'Transférer', exact: true }).click();
        await expect(transfer).toBeHidden();
        // Sacha devient admin : plus de transfert ni de dissolution, « Quitter le foyer » apparaît.
        const leave = main.getByRole('button', { name: 'Quitter le foyer' });
        await expect(leave).toBeVisible();
        await expect(main.getByRole('button', { name: 'Dissoudre le foyer' })).toBeHidden();
        await resetScrollX(page);
        await snapScrolled(page, 'foyer--admin');

        await leave.click();
        const confirm = page.getByRole('dialog', { name: 'Quitter le foyer ?' });
        await expect(confirm).toBeVisible();
        await resetScrollX(page);
        await snap(page, 'foyer--admin--confirmation-quitter');
        await confirm.getByRole('button', { name: 'Annuler' }).click();
        await expect(confirm).toBeHidden();
    });

    test('foyer : sans foyer après dissolution (créer, rejoindre)', async ({ page }) => {
        // État vide de la démo : le foyer dissous, la page propose d'en créer un ou d'en rejoindre un.
        await openDemo(page, '/foyer', 'Famille Démo');
        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Dissoudre le foyer' }).click();
        const dissolve = page.getByRole('dialog', { name: 'Dissoudre le foyer ?' });
        await dissolve.getByRole('button', { name: 'Dissoudre le foyer' }).click();
        await expect(dissolve).toBeHidden();
        await expect(page.getByRole('heading', { level: 1, name: 'Foyer' })).toBeVisible();
        await expect(main.getByRole('heading', { level: 2, name: 'Créer mon foyer' })).toBeVisible();
        await snapScrolled(page, 'foyer--sans-foyer');

        const currency = await openSelect(page, main, 'Devise');
        await snap(page, 'foyer--sans-foyer--devise');
        await closeSelect(page, currency);

        // Formulaires remplis : « Créer le foyer » et « Voir le foyer » deviennent actifs.
        await main.getByRole('textbox', { name: 'Nom du foyer' }).fill('Colocation des Alpes');
        await main.getByRole('textbox', { name: "Code d'invitation" }).fill('RQ7M-XT4K');
        await expect(main.getByRole('button', { name: 'Créer le foyer' })).toBeEnabled();
        await expect(main.getByRole('button', { name: 'Voir le foyer' })).toBeEnabled();
        // Page entière : sous 768 px, le formulaire « Rejoindre un foyer » est sous celui de création.
        await snapScrolled(page, 'foyer--sans-foyer--rempli');
    });

    test('foyer : rejoindre (code invalide, code inconnu, aperçu)', async ({ page }) => {
        await openDemo(page, '/foyer/rejoindre/abc', 'Rejoindre un foyer');
        await expect(page.getByRole('link', { name: 'Retour au foyer' })).toBeVisible();
        await snap(page, 'foyer-rejoindre--code-invalide');

        // Code au bon format mais désactivé (code de la démo) : refus de l'API.
        await openDemo(page, '/foyer/rejoindre/SACHA234', 'Rejoindre un foyer');
        await expect(page.getByRole('link', { name: 'Retour au foyer' })).toBeVisible();
        await snap(page, 'foyer-rejoindre--code-inconnu');

        // Aperçu : le code n'est actif que dans la session (démo en mémoire), on y va donc sans recharger la page.
        await openDemo(page, '/foyer', 'Famille Démo');
        await page.getByRole('main').getByRole('button', { name: 'Activer le code' }).click();
        await expect(page.getByRole('img', { name: "QR du lien d'invitation" })).toBeVisible();
        await page.evaluate(() => {
            window.history.pushState(null, '', '/demo/foyer/rejoindre/SACHA234');
            window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
        });
        await expect(page.getByRole('heading', { level: 1, name: 'Rejoindre un foyer' })).toBeVisible();
        await expect(page.getByText('Vous êtes déjà dans « Famille Démo ».', { exact: false })).toBeVisible();
        await snap(page, 'foyer-rejoindre--apercu');
    });
});

/*
 * États remplis que la démo ne donne pas (elle sert ces listes vides) : jeux de données du banc
 * (src/features/demo/visual-bench/routes/accueil-social.ts), activés par groupe de tests. Les tests ci-dessus gardent la démo.
 */

test.describe('Accueil — partages (propriétaire du foyer)', () => {
    // Partages donnés (foyer, amis : modification, lecture, en attente) et reçus (comptes prêtés par des amis).
    test.use({ benchData: ['accueil-partages-foyer', 'accueil-partages'] });

    test('partages : donnés et reçus, quitter refusé par la démo', async ({ page }) => {
        await openDemo(page, '/partages', 'Partages');
        const main = page.getByRole('main');
        await expect(main.getByRole('heading', { level: 2, name: "Ce que j'ai partagé" })).toBeVisible();
        await expect(main.getByRole('button', { name: 'Révoquer' })).toHaveCount(3);
        await snapScrolled(page, 'partages--remplis');

        // « Quitter » part sans confirmation ; la démo refuse l'appel : erreur en tête de page.
        await main.getByRole('button', { name: 'Quitter', exact: true }).first().click();
        const error = main.getByText('Disponible avec un compte.', { exact: true });
        await expect(error).toBeVisible();
        await page.mouse.move(0, 0);
        await scrollToStart(page, error);
        await snap(page, 'partages--erreur');
    });
});

test.describe('Accueil — partages (membre du foyer)', () => {
    // Sacha simple membre : rien à retirer, les ressources du foyer et un compte prêté sont « Partagé avec moi ».
    test.use({ benchData: ['accueil-partages-foyer', 'accueil-partages-membre'] });

    test('partages : membre du foyer (rien de partagé, accès reçus)', async ({ page }) => {
        await openDemo(page, '/partages', 'Partages');
        const main = page.getByRole('main');
        await expect(main.getByRole('heading', { level: 2, name: 'Partagé avec moi' })).toBeVisible();
        await expect(main.getByText('Cagnotte colocation', { exact: true })).toBeVisible();
        await snapScrolled(page, 'partages--membre');
    });
});

test.describe('Accueil — foyer, invitations reçues', () => {
    // Sans foyer (l'API n'invite pas une personne qui en a déjà un), deux invitations reçues.
    test.use({ benchData: ['accueil-sans-foyer', 'accueil-foyer-invitations'] });

    test('foyer : invitations reçues (tableau de bord, page sans foyer, refus de la démo)', async ({ page }) => {
        await openDemo(page, '/', 'Tableau de bord');
        await expect(page.getByText('Vous avez 2 invitations à rejoindre un foyer.', { exact: true })).toBeVisible();
        await snap(page, 'tableau-de-bord--invitations-foyer');

        await openDemo(page, '/foyer', 'Foyer');
        const main = page.getByRole('main');
        await expect(main.getByRole('heading', { level: 2, name: 'Invitations reçues' })).toBeVisible();
        await snapScrolled(page, 'foyer--invitations-recues');

        // Invitation inconnue de la démo : « Rejoindre » échoue, l'erreur s'affiche en tête de page.
        await main.getByRole('button', { name: 'Rejoindre', exact: true }).first().click();
        const error = main.getByText('Invitation introuvable.', { exact: true });
        await expect(error).toBeVisible();
        await page.mouse.move(0, 0);
        await scrollToStart(page, error);
        await snap(page, 'foyer--invitations-recues--erreur');
    });
});

test.describe('Accueil — foyer, invitation reçue unique', () => {
    test.use({ benchData: ['accueil-sans-foyer', 'accueil-foyer-invitation-unique'] });

    test('foyer : une invitation reçue (bandeau du tableau de bord)', async ({ page }) => {
        await openDemo(page, '/', 'Tableau de bord');
        const banner = page.getByRole('status').filter({ hasText: 'Vous êtes invité à rejoindre « Famille Rossi ».' });
        await expect(banner).toBeVisible();
        await snapElement(banner, 'tableau-de-bord--invitation-foyer-unique');
    });
});

test.describe('Accueil — foyer, liens d’invitation', () => {
    // Sans foyer : un lien ouvre un foyer qu'on peut rejoindre, un autre un foyer complet.
    test.use({ benchData: ['accueil-sans-foyer', 'accueil-foyer-rejoindre'] });

    test('foyer : rejoindre (possible, refus de la démo, foyer complet)', async ({ page }) => {
        await openDemo(page, '/foyer/rejoindre/RQ7MXT4K', 'Rejoindre un foyer');
        const join = page.getByRole('button', { name: 'Rejoindre', exact: true });
        await expect(join).toBeEnabled();
        await snap(page, 'foyer-rejoindre--possible');

        // Le code n'existe pas dans la démo : l'entrée est refusée, l'aperçu reste affiché.
        await join.click();
        await expect(page.getByText('Code d’invitation introuvable.', { exact: true })).toBeVisible();
        await page.mouse.move(0, 0);
        await snap(page, 'foyer-rejoindre--erreur');

        await openDemo(page, '/foyer/rejoindre/HP3ZW9FN', 'Rejoindre un foyer');
        await expect(page.getByText('Ce foyer est complet.', { exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Rejoindre', exact: true })).toBeDisabled();
        await snap(page, 'foyer-rejoindre--complet');
    });
});

test.describe('Accueil — foyer, code d’invitation expiré', () => {
    test.use({ benchData: ['accueil-foyer-code-expire'] });

    test('foyer : code d’invitation expiré', async ({ page }) => {
        await openDemo(page, '/foyer', 'Famille Démo');
        const expired = page.getByRole('main').getByText('Le code a expiré.', { exact: true });
        await expect(expired).toBeVisible();
        await scrollToTop(page, page.getByRole('main').getByRole('heading', { level: 3, name: 'Code, lien ou QR' }));
        await snap(page, 'foyer--code-expire');
    });
});
