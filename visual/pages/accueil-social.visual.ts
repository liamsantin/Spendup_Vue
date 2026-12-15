import type { Locator, Page } from '@playwright/test';
import { expect, openDemo, settle, snap, snapScrolled, test } from '../support/bench';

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
 * (le fil prend la place), on attend donc un élément du fil.
 */
async function openThread(page: Page, path: string, text: string): Promise<void> {
    await page.goto(`/demo${path}`);
    await expect(page.getByText(text).first()).toBeVisible();
    await imagesLoaded(page);
    await settle(page);
}

/** Onglet de la page Amis (`?tab=`), sélectionné quand il porte aria-current. */
async function friendsTab(page: Page, name: RegExp): Promise<void> {
    const tab = page.getByRole('navigation', { name: 'Amis' }).getByRole('button', { name });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', /.+/);
    await imagesLoaded(page);
}

test.describe('Accueil — réseau', () => {
    test('amis : liste, menu d’actions, surnom, retrait', async ({ page }) => {
        await openDemo(page, '/friends', 'Amis');
        await snapScrolled(page, 'amis');

        const main = page.getByRole('main');
        await main.getByRole('button', { name: 'Plus d’actions' }).first().click();
        const nickname = page.getByRole('button', { name: 'Surnom', exact: true });
        await expect(nickname).toBeVisible();
        await snap(page, 'amis--actions');

        await nickname.click();
        const nicknameDialog = page.getByRole('dialog', { name: 'Modifier le surnom' });
        await expect(nicknameDialog.getByRole('textbox', { name: 'Surnom' })).toBeVisible();
        await snap(page, 'amis--surnom');
        await nicknameDialog.getByRole('button', { name: 'Annuler' }).click();
        await expect(nicknameDialog).toBeHidden();

        await main.getByRole('button', { name: 'Plus d’actions' }).first().click();
        await page.getByRole('button', { name: 'Retirer', exact: true }).click();
        const confirm = page.getByRole('dialog', { name: 'Retirer cet ami ?' });
        await expect(confirm).toBeVisible();
        await snap(page, 'amis--confirmation-retrait');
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
        await snapScrolled(page, 'echanges--marc');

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
            await review.getByRole('combobox', { name: label, exact: true }).first().click();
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

    test('partages', async ({ page }) => {
        await openDemo(page, '/partages', 'Partages');
        await expect(page.getByText('Aucun partage.', { exact: false })).toBeVisible();
        await snap(page, 'partages');
    });

    test('foyer', async ({ page }) => {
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
    });

    test('foyer : code d’invitation, transfert, dissolution', async ({ page }) => {
        await openDemo(page, '/foyer', 'Famille Démo');
        const main = page.getByRole('main');

        // Le lien (et son QR) contient l'origine du serveur, donc le port du passage : masqués, sans instantané ARIA.
        await main.getByRole('button', { name: 'Activer le code' }).click();
        const qr = main.getByRole('img', { name: "QR du lien d'invitation" });
        await expect(qr).toBeVisible();
        const link = main.getByText(/\/foyer\/rejoindre\//);
        await settle(page);
        await qr.scrollIntoViewIfNeeded();
        await snap(page, 'foyer--code-actif', { mask: [link, qr], aria: false });

        const owner = await openSelect(page, main, 'Nouveau propriétaire');
        await snap(page, 'foyer--transfert');
        await owner.getByRole('option').first().click();
        await expect(owner).toBeHidden();
        await main.getByRole('button', { name: 'Transférer', exact: true }).click();
        const transfer = page.getByRole('dialog', { name: 'Transférer la propriété ?' });
        await expect(transfer).toBeVisible();
        await snap(page, 'foyer--confirmation-transfert');
        await transfer.getByRole('button', { name: 'Annuler' }).click();
        await expect(transfer).toBeHidden();

        await main.getByRole('button', { name: 'Dissoudre le foyer' }).click();
        const dissolve = page.getByRole('dialog', { name: 'Dissoudre le foyer ?' });
        await expect(dissolve).toBeVisible();
        await snap(page, 'foyer--confirmation-dissolution');
        await dissolve.getByRole('button', { name: 'Annuler' }).click();
        await expect(dissolve).toBeHidden();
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
