# Accessibilité — Norme WCAG 2.2 niveau AA

> Guide destiné au développement frontend de **Spend.Up**.
> Objectif : toute personne doit pouvoir utiliser la plateforme, y compris au clavier seul, avec un lecteur d'écran, avec un zoom fort, en étant daltonienne ou avec des troubles moteurs ou cognitifs.

---

## 1. C'est quoi le WCAG ?

Le **WCAG** (_Web Content Accessibility Guidelines_) est la norme internationale d'accessibilité web, publiée par le W3C. La version actuelle est la **2.2** (octobre 2023).

Il a trois niveaux :

| Niveau | Signification                                                                                                  |
| ------ | -------------------------------------------------------------------------------------------------------------- |
| **A**  | Minimum vital : sans ça, certaines personnes ne peuvent pas utiliser le site du tout.                          |
| **AA** | **Notre cible.** Le niveau demandé par les lois et normes (norme suisse eCH-0059, European Accessibility Act). |
| AAA    | Niveau maximal, pas exigé pour un site entier. On applique certaines règles AAA quand c'est facile.            |

**Être conforme AA = respecter tous les critères A + tous les critères AA** (55 critères au total en WCAG 2.2).

Les critères sont rangés selon 4 principes. Le contenu doit être :

1. **Perceptible** : on peut le voir, l'entendre ou le lire avec une aide technique.
2. **Utilisable** : on peut s'en servir au clavier, à la souris, au tactile, sans limite de temps abusive.
3. **Compréhensible** : il est clair, prévisible, et aide à éviter et corriger les erreurs.
4. **Robuste** : il fonctionne avec les navigateurs et les technologies d'assistance (lecteurs d'écran).

---

## 2. Règles d'or

1. **HTML sémantique d'abord.** `<button>` pour une action, `<a href>` pour une navigation, `<label>` pour un champ, `<table>` pour des données. Jamais de `<div onclick>`.
2. **ARIA seulement en complément.** Si un élément natif fait le travail, on n'utilise pas ARIA. Un ARIA faux est pire que pas d'ARIA.
3. **Tout doit marcher au clavier.**
4. **Jamais d'information portée uniquement par la couleur.**
5. **Tout élément interactif a un nom accessible** (texte visible, `<label>`, ou `aria-label`).

---

## 3. Les critères A et AA, expliqués

Légende : **(A)** ou **(AA)** = niveau du critère.

### 3.1 Perceptible

| Critère                                       | Ce qu'il faut faire concrètement                                                                                                                                                                                     |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1.1.1 Contenu non textuel** (A)             | Toute image informative a un `alt` utile. Image décorative : `alt=""`. Bouton icône : `aria-label`, et l'icône en `aria-hidden="true"`. Graphiques : résumé textuel + données accessibles.                           |
| **1.2.1 à 1.2.3 Médias préenregistrés** (A)   | Vidéo : sous-titres + transcription ou audiodescription. Audio seul : transcription.                                                                                                                                 |
| **1.2.4 Sous-titres en direct** (AA)          | Uniquement si on diffuse de la vidéo en direct.                                                                                                                                                                      |
| **1.2.5 Audiodescription** (AA)               | Vidéos préenregistrées : l'info visuelle importante est décrite.                                                                                                                                                     |
| **1.3.1 Information et relations** (A)        | La structure visible existe dans le code : titres `<h1>`–`<h6>`, listes `<ul>/<ol>`, tableaux avec `<th>`, champs reliés à leur `<label>`, groupes en `<fieldset>/<legend>`, zones `<header> <nav> <main> <footer>`. |
| **1.3.2 Ordre logique** (A)                   | L'ordre du DOM correspond à l'ordre de lecture. Pas de réordonnancement CSS qui casse le sens.                                                                                                                       |
| **1.3.3 Caractéristiques sensorielles** (A)   | Pas d'instruction basée uniquement sur la forme, la position ou la couleur (« cliquez sur le bouton rond à droite »).                                                                                                |
| **1.3.4 Orientation** (AA)                    | L'interface fonctionne en portrait **et** en paysage. Ne pas bloquer l'orientation.                                                                                                                                  |
| **1.3.5 Finalité des champs** (AA)            | Utiliser `autocomplete` sur les champs de données personnelles : `name`, `given-name`, `family-name`, `email`, `tel`, `street-address`, `postal-code`, `bday`, etc.                                                  |
| **1.4.1 Utilisation de la couleur** (A)       | La couleur n'est jamais le seul indicateur. Montant négatif : signe « − » + couleur. Erreur : message texte + bordure rouge. Liens dans un texte : soulignés.                                                        |
| **1.4.2 Contrôle du son** (A)                 | Pas de son en lecture automatique de plus de 3 s sans moyen de l'arrêter.                                                                                                                                            |
| **1.4.3 Contraste du texte** (AA)             | **4.5:1** minimum pour le texte normal, **3:1** pour le grand texte (≥ 24 px, ou ≥ 18.66 px en gras). Placeholders inclus.                                                                                           |
| **1.4.4 Redimensionnement du texte** (AA)     | Zoom texte à **200 %** sans perte de contenu. Tailles en `rem`/`em`, pas de hauteurs fixes qui coupent le texte.                                                                                                     |
| **1.4.5 Texte en image** (AA)                 | Pas de texte dans des images (sauf logo). Utiliser du vrai texte stylé en CSS.                                                                                                                                       |
| **1.4.10 Reflow** (AA)                        | À **320 px** de large (= zoom 400 %), pas de défilement horizontal. Exception : tableaux de données, graphiques, cartes.                                                                                             |
| **1.4.11 Contraste non textuel** (AA)         | **3:1** pour les bordures de champs, icônes porteuses de sens, indicateurs de focus, états (case cochée), éléments de graphiques.                                                                                    |
| **1.4.12 Espacement du texte** (AA)           | Rien ne doit se casser si l'utilisateur force : interligne 1.5, espacement paragraphes 2×, lettres 0.12em, mots 0.16em. → Éviter les hauteurs fixes sur les conteneurs de texte.                                     |
| **1.4.13 Contenu au survol ou au focus** (AA) | Infobulles et popovers : fermables avec **Échap**, on peut passer la souris dessus sans qu'ils disparaissent, ils restent visibles tant qu'on ne les quitte pas.                                                     |

### 3.2 Utilisable

| Critère                                         | Ce qu'il faut faire concrètement                                                                                                                                                               |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **2.1.1 Clavier** (A)                           | Toutes les fonctions sont utilisables au clavier (Tab, Maj+Tab, Entrée, Espace, flèches, Échap).                                                                                               |
| **2.1.2 Pas de piège au clavier** (A)           | On peut toujours sortir d'un composant au clavier. (Exception voulue : une modale garde le focus, mais Échap la ferme.)                                                                        |
| **2.1.4 Raccourcis à une touche** (A)           | Si un raccourci utilise une seule lettre, il doit pouvoir être désactivé/modifié, ou n'être actif que quand le composant a le focus.                                                           |
| **2.2.1 Délai réglable** (A)                    | Expiration de session : prévenir **au moins 20 s avant** et permettre de prolonger par une action simple. Ne pas perdre les données saisies.                                                   |
| **2.2.2 Mettre en pause, arrêter, masquer** (A) | Tout contenu qui bouge, défile ou se met à jour automatiquement plus de 5 s (carrousel, ticker) peut être mis en pause.                                                                        |
| **2.3.1 Pas plus de 3 flashs** (A)              | Rien ne clignote plus de 3 fois par seconde.                                                                                                                                                   |
| **2.4.1 Contourner des blocs** (A)              | Lien « Aller au contenu principal » en premier élément focusable + landmarks (`<main>`, `<nav>`).                                                                                              |
| **2.4.2 Titre de page** (A)                     | `<title>` unique et descriptif par page : « Impôts – Déclaration 2026 – Spend.Up ». En SPA : mettre à jour le titre à chaque changement de route.                                              |
| **2.4.3 Ordre du focus** (A)                    | L'ordre de tabulation suit l'ordre logique. **Pas de `tabindex` > 0.**                                                                                                                         |
| **2.4.4 Fonction du lien** (A)                  | Le texte du lien (avec son contexte) dit où il mène. Pas de « Cliquez ici » / « En savoir plus » seuls.                                                                                        |
| **2.4.5 Accès multiples** (AA)                  | Au moins deux façons de trouver une page (menu + recherche, ou menu + plan du site). Exception : étapes d'un parcours.                                                                         |
| **2.4.6 En-têtes et étiquettes** (AA)           | Titres et labels clairs et descriptifs.                                                                                                                                                        |
| **2.4.7 Focus visible** (AA)                    | Le focus clavier est **toujours visible**. Jamais `outline: none` sans remplacement.                                                                                                           |
| **2.4.11 Focus non masqué** (AA)                | L'élément qui a le focus n'est pas entièrement caché par un header collant, une bannière cookies, un chat, etc. (`scroll-padding-top` aide).                                                   |
| **2.5.1 Gestes complexes** (A)                  | Tout geste à plusieurs doigts ou à trajectoire (pincer, swipe) a une alternative par simple tap/clic.                                                                                          |
| **2.5.2 Annulation du pointeur** (A)            | L'action se déclenche au **relâchement** (`click`), pas à l'appui (`mousedown`), pour pouvoir annuler en glissant hors du bouton.                                                              |
| **2.5.3 Étiquette dans le nom** (A)             | Le nom accessible **contient** le texte visible. Un bouton « Envoyer » ne doit pas avoir `aria-label="Valider le formulaire"` (les utilisateurs de commande vocale disent « clique Envoyer »). |
| **2.5.4 Activation par le mouvement** (A)       | Si une fonction se déclenche en secouant/inclinant l'appareil, prévoir un bouton équivalent.                                                                                                   |
| **2.5.7 Mouvements de glissement** (AA)         | Tout glisser-déposer a une alternative sans glisser (bouton « Parcourir » pour l'upload, boutons « Monter/Descendre » pour réordonner, clic sur la piste d'un slider).                         |
| **2.5.8 Taille des cibles** (AA)                | Cibles cliquables d'au moins **24 × 24 px** (ou suffisamment espacées). Recommandé sur mobile : 44 × 44 px.                                                                                    |

### 3.3 Compréhensible

| Critère                                                               | Ce qu'il faut faire concrètement                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **3.1.1 Langue de la page** (A)                                       | `<html lang="fr">` (ou `de`, `it`, `en` selon la langue affichée).                                                                                                                                                                                                                              |
| **3.1.2 Langue d'un passage** (AA)                                    | `lang="de"` sur un passage dans une autre langue (ex. nom officiel d'un formulaire en allemand).                                                                                                                                                                                                |
| **3.2.1 Au focus** (A)                                                | Recevoir le focus ne déclenche pas de changement de contexte (pas d'ouverture de page, pas de soumission).                                                                                                                                                                                      |
| **3.2.2 À la saisie** (A)                                             | Changer la valeur d'un champ ne déclenche pas de changement de contexte inattendu (ex. un `<select>` qui change de page sans bouton → interdit, sauf si on prévient avant).                                                                                                                     |
| **3.2.3 Navigation cohérente** (AA)                                   | Le menu est au même endroit et dans le même ordre sur toutes les pages.                                                                                                                                                                                                                         |
| **3.2.4 Identification cohérente** (AA)                               | Une même fonction a le même nom et la même icône partout (« Exporter » ne devient pas « Télécharger » ailleurs).                                                                                                                                                                                |
| **3.2.6 Aide cohérente** (A)                                          | Si un lien d'aide / contact / FAQ existe, il est au même endroit sur chaque page.                                                                                                                                                                                                               |
| **3.3.1 Identification des erreurs** (A)                              | Une erreur est décrite **en texte** et le champ concerné est identifié (`aria-invalid="true"`).                                                                                                                                                                                                 |
| **3.3.2 Étiquettes ou instructions** (A)                              | Chaque champ a un label visible. Le format attendu est indiqué **avant** la saisie (« Montant en CHF, ex. 1250.50 »). Les champs obligatoires sont signalés.                                                                                                                                    |
| **3.3.3 Suggestion après une erreur** (AA)                            | Le message dit comment corriger : « Le montant doit être supérieur à 0 », pas « Champ invalide ».                                                                                                                                                                                               |
| **3.3.4 Prévention des erreurs (juridique, financier, données)** (AA) | ⚠️ **Très important pour Spend.Up.** Pour toute action financière, légale ou qui modifie/supprime des données : l'action doit être **réversible**, OU **vérifiée** (contrôle des saisies), OU **confirmée** (écran récapitulatif avant validation).                                             |
| **3.3.7 Saisie redondante** (A)                                       | Ne pas redemander une info déjà donnée dans le même parcours : la pré-remplir ou proposer de la sélectionner.                                                                                                                                                                                   |
| **3.3.8 Authentification accessible** (AA)                            | Pas de test cognitif pour se connecter (mémoriser, recopier, résoudre une énigme) sans alternative. → Autoriser le **copier-coller** et les **gestionnaires de mots de passe** (`autocomplete="username"`, `"current-password"`, `"one-time-code"`). Pas de CAPTCHA de reconnaissance de texte. |

### 3.4 Robuste

| Critère                         | Ce qu'il faut faire concrètement                                                                                                                                                                                                                                                          |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **4.1.2 Nom, rôle, valeur** (A) | Chaque composant interactif expose son nom, son rôle et son état aux technologies d'assistance. Natif = automatique. Composant custom = ARIA correct (`role`, `aria-expanded`, `aria-selected`, `aria-checked`, `aria-pressed`…), mis à jour en temps réel.                               |
| **4.1.3 Messages d'état** (AA)  | Les messages qui apparaissent sans déplacer le focus (toast, « 3 résultats », « Enregistré », « Analyse en cours… ») sont annoncés via `role="status"` / `aria-live="polite"`, ou `role="alert"` pour les erreurs. La zone live doit exister dans le DOM **avant** d'y injecter le texte. |

---

## 4. Patterns spécifiques à Spend.Up

### Montants

- Négatif : **signe « − » + couleur**, jamais la couleur seule.
- Devise toujours indiquée (en-tête de colonne « Montant (CHF) » ou dans la cellule).
- Formatage avec `Intl.NumberFormat('fr-CH', { style: 'currency', currency: 'CHF' })`.
- Tester à l'oreille avec un lecteur d'écran que le montant est lu correctement (séparateur `'`, signe moins).

### Tableaux de transactions

```html
<div role="region" aria-label="Transactions de novembre" tabindex="0">
    <table>
        <caption>
            Transactions de novembre 2026
        </caption>
        <thead>
            <tr>
                <th scope="col">Date</th>
                <th scope="col">Libellé</th>
                <th scope="col" aria-sort="descending">
                    <button type="button">Montant (CHF)</button>
                </th>
            </tr>
        </thead>
        <tbody>
            …
        </tbody>
    </table>
</div>
```

### Graphiques

- Titre + **phrase de résumé** (« Le logement représente 38 % des dépenses de novembre »).
- **Tableau de données équivalent** (visible ou derrière un bouton « Voir les données »).
- Séries distinguables sans couleur (libellés directs, motifs, marqueurs différents).
- Contraste 3:1 entre les éléments du graphique et le fond.
- Infobulles atteignables au clavier, pas seulement au survol.

### Formulaires (notamment page « Impôts »)

```html
<label for="montant">Montant (CHF)</label>
<p id="montant-aide">Exemple : 1250.50</p>
<input id="montant" inputmode="decimal" aria-describedby="montant-aide montant-erreur" aria-invalid="true" required />
<p id="montant-erreur">Le montant doit être supérieur à 0.</p>
```

- Formulaire long → étapes, progression annoncée (« Étape 2 sur 5 »), brouillon sauvegardé automatiquement.
- Au submit avec erreurs : **récapitulatif en haut** avec liens vers chaque champ, focus déplacé dessus.
- Avant soumission définitive d'une déclaration : **écran récapitulatif + confirmation** (critère 3.3.4).

### Import de PDF / OCR

- Bouton « Parcourir » en plus du glisser-déposer (2.5.7).
- Progression en texte : « Analyse du document… 60 % », dans une zone `role="status"`.
- Résultat annoncé à la fin (« Import terminé : 12 champs détectés, 2 à vérifier »).

### Modales

- Utiliser `<dialog>` natif avec `showModal()`.
- Focus déplacé dans la modale à l'ouverture, Échap ferme, focus rendu au bouton déclencheur à la fermeture.
- `aria-labelledby` pointant vers le titre de la modale.

### Navigation SPA

- À chaque changement de route : mettre à jour `<title>` et déplacer le focus sur le `<h1>` (avec `tabindex="-1"`) ou annoncer la nouvelle page.

### Focus visible

```css
:focus-visible {
    outline: 2px solid currentColor; /* ou couleur de marque avec contraste ≥ 3:1 */
    outline-offset: 2px;
}
html {
    scroll-padding-top: 80px;
} /* hauteur du header collant */
```

### Préférences utilisateur

```css
@media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
        animation-duration: 0.01ms !important;
        transition-duration: 0.01ms !important;
        scroll-behavior: auto !important;
    }
}
@media (forced-colors: active) {
    /* vérifier que bordures, icônes et focus restent visibles */
}
```

---

## 5. Comment tester

> Les outils automatiques ne détectent qu'environ **un tiers** des problèmes. Les tests manuels sont obligatoires.

1. **Automatique**
    - axe DevTools ou Lighthouse (onglet Accessibilité) sur chaque page.
    - En CI : `@axe-core/playwright` (ou Cypress équivalent) dans les tests E2E.
    - Si React : `eslint-plugin-jsx-a11y`.
2. **Clavier seul** : sans souris, faire tous les parcours (connexion, ajout de transaction, import PDF, page Impôts). Focus toujours visible ? Ordre logique ? Aucun piège ?
3. **Lecteur d'écran** : NVDA + Firefox/Chrome (Windows, gratuit) ou VoiceOver + Safari (macOS/iOS, intégré). Naviguer par titres (touche H), par champs, écouter erreurs et messages d'état.
4. **Zoom** : 200 % et 400 % (ou fenêtre de 320 px de large). Rien ne se chevauche ni ne disparaît.
5. **Contrastes** : Colour Contrast Analyser, ou l'inspecteur de contraste des DevTools.
6. **Daltonisme** : DevTools Chrome → Rendering → _Emulate vision deficiencies_.
7. **Préférences système** : activer « réduire les animations », mode sombre, contraste élevé Windows.

---

## 6. Definition of Done (à cocher pour chaque écran)

- [ ] HTML sémantique (bons éléments, titres hiérarchisés, landmarks)
- [ ] `<title>` unique, `lang` défini
- [ ] Tout est utilisable au clavier, focus visible et non masqué
- [ ] Contrastes OK (texte 4.5:1, éléments d'interface 3:1)
- [ ] Aucune information portée par la couleur seule
- [ ] Images / icônes / graphiques avec alternative textuelle
- [ ] Champs avec label visible, `autocomplete`, erreurs en texte reliées au champ
- [ ] Actions financières ou destructives : confirmation ou annulation possible
- [ ] Messages dynamiques annoncés (`role="status"` / `aria-live`)
- [ ] Cibles ≥ 24 × 24 px, alternative à tout glisser-déposer
- [ ] OK à 200 % et 400 % de zoom
- [ ] 0 erreur axe/Lighthouse
- [ ] Parcours testé au lecteur d'écran

---

## 7. Références

- WCAG 2.2 (texte officiel) : https://www.w3.org/TR/WCAG22/
- Référence rapide filtrable (How to Meet WCAG) : https://www.w3.org/WAI/WCAG22/quickref/
- Patterns de composants accessibles (ARIA Authoring Practices Guide) : https://www.w3.org/WAI/ARIA/apg/
- Norme suisse eCH-0059 : https://www.ech.ch
