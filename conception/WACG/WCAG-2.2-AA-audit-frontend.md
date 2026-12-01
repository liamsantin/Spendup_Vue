# Audit accessibilité WCAG 2.2 AA — Frontend Spend.Up

> Date : 27 novembre 2026 · Mis à jour : 1er décembre 2026 (état final) · Référentiel : [WCAG-2.2-AA-guide-frontend.md](WCAG-2.2-AA-guide-frontend.md)
>
> Les sections Synthèse à Definition of Done décrivent l'état **au moment de l'audit**. L'état final est dans [État final](#état-final-1er-décembre-2026) ; le détail des lots est dans [Avancement](#avancement-1er-décembre-2026) et dans la colonne « Statut » du [Plan d'action](#plan-daction).

## État final (1er décembre 2026)

Les 48 critères évalués sont **conformes ou N/A** au niveau du code. Les 18 actions du plan sont faites (P0, P1, P2). Il reste une écoute complète au lecteur d'écran par une personne : elle ne se fait pas par outil.

| Principe       | Conforme | Partiel | Non conforme | À vérifier | N/A   |
| -------------- | -------- | ------- | ------------ | ---------- | ----- |
| Perceptible    | 14       | 0       | 0            | 0          | 2     |
| Utilisable     | 19       | 0       | 0            | 0          | 0     |
| Compréhensible | 11       | 0       | 0            | 0          | 0     |
| Robuste        | 2        | 0       | 0            | 0          | 0     |
| **Total**      | **46**   | **0**   | **0**        | **0**      | **2** |

**Comment c'est vérifié**

- **Code** : lint `eslint-plugin-vuejs-accessibility` à 0, axe-core dans Vitest sur les composants partagés.
- **Navigateur** : mode démo, 35 pages, à 320 px et 1280 px :
    - axe-core (WCAG 2.0 à 2.2, A et AA) : **0 violation**, hors bouton de la DevTools Vue, présent en dev seulement ;
    - reflow : aucun défilement horizontal à 320 px. Cette largeur correspond au zoom 400 % d'un écran de 1280 px ; le zoom 200 % (640 px) affiche la même mise en page mobile ;
    - espacement du texte (interligne 1.5, lettres 0.12 em, mots 0.16 em, paragraphes 2 em) : aucun texte coupé ;
    - cibles : aucune cible de moins de 24 px sans espacement suffisant, hors ascenseur de défilement ;
    - focus : aucun élément focalisé caché sous la barre d'onglets mobile.
- **Non couvert** : écoute NVDA ou VoiceOver par une personne. Les noms, rôles, états et annonces sont vérifiés par axe et par les tests, pas à l'oreille.

**Critères « À vérifier » ou « Partiel » tranchés lors de la campagne**

| Critère                             | Final    | Constat ou correction                                                                                                                                                                                                |
| ----------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.3.2 Ordre logique                 | Conforme | Les `order` CSS ne déplacent que des métadonnées dans une carte mobile ; l'ordre du DOM reste celui de la lecture                                                                                                    |
| 1.3.3 Caractéristiques sensorielles | Conforme | « ci-dessus / ci-dessous » toujours accompagné du nom de la case ; aucune consigne par couleur ou position seule                                                                                                     |
| 1.4.4 Redimensionnement             | Conforme | 200 % = mise en page 640 px, sans perte                                                                                                                                                                              |
| 1.4.10 Reflow                       | Conforme | 35 pages à 320 px sans défilement horizontal. **Corrigé** : le champ de recherche du header, réduit à 1 px, recouvre la barre au focus (`AppHeader.vue`)                                                             |
| 1.4.12 Espacement du texte          | Conforme | **Corrigé** : le conteneur de page coupait le contenu qui dépasse (`overflow: hidden`) ; il défile désormais (`AppShell.vue`)                                                                                        |
| 1.4.13 Contenu au survol            | Conforme | **Corrigé** : infobulles survolables (`interactive`) et ouvertes au focus (`TaxHelpTip`) ; boutons « Archiver / Supprimer » bloqués en `aria-disabled` focalisable, la raison s'affiche au clavier (`AccountDetail`) |
| 2.1.2 Pas de piège                  | Conforme | Modales `persistent` : bouton Fermer toujours présent et atteignable                                                                                                                                                 |
| 2.2.1 Délai réglable                | Conforme | **Corrigé** : les notifications éphémères (8 s) restent affichées tant que le pointeur ou le focus est dessus                                                                                                        |
| 2.2.2 Pause, arrêt                  | Conforme | Notifications éphémères fermables et en pause au survol ; zone `aria-live` désormais permanente, la 1re notification est lue (`FriendLiveChips`)                                                                     |
| 2.4.4 Fonction du lien              | Conforme | **Corrigé** : écran 2FA, les liens « Cliquez ici » (`href="#"`) deviennent des boutons nommés par leur action                                                                                                        |
| 2.4.11 Focus non masqué             | Conforme | `scroll-padding-top` sous le header ; sur mobile, le contenu s'arrête au-dessus de la barre d'onglets                                                                                                                |
| 2.5.2 Annulation du pointeur        | Conforme | `AppSelect` s'ouvre au `click` ; les `pointerdown` restants sont des glisser (couleur, calendrier) avec alternative clavier ou saisie                                                                                |
| 2.5.3 Étiquette dans le nom         | Conforme | **Corrigé** : « + Nouveau » et ses items, onglets d'étapes des impôts, logo de la sidebar, cloche des notifications, cases du mois du calendrier                                                                     |
| 2.5.8 Taille des cibles             | Conforme | Mesure sur 35 pages à 320 px et 1280 px : aucune cible < 24 px en conflit                                                                                                                                            |
| 3.1.2 Langue d'un passage           | Conforme | Aucun passage en allemand dans l'interface ; JuraTax, FriTax et LAMal sont des noms propres                                                                                                                          |
| 3.2.1 / 3.2.2 Focus et saisie       | Conforme | Aucun changement de contexte au focus ni à la saisie                                                                                                                                                                 |
| 3.2.6 Aide cohérente                | Conforme | Pas de mécanisme d'aide global (contact, chat) dans l'app : rien à aligner. S'il en est ajouté un, le placer dans le shell                                                                                           |
| 3.3.2 Étiquettes                    | Conforme | Recherches : `type="search"`, icône loupe et `aria-label` ; `AppSelect` relié par `for` / `id`                                                                                                                       |
| 3.3.3 Suggestion après erreur       | Conforme | Messages de validation précis, aucun message générique « invalide »                                                                                                                                                  |
| 3.3.4 Prévention des erreurs        | Conforme | Commit d'import : récapitulatif (totaux, solde, lignes non tranchées) avant validation ; statut de déclaration modifiable, donc réversible                                                                           |
| 3.3.7 Saisie redondante             | Conforme | Parcours en étapes (impôts, import) : les données saisies sont conservées d'une étape à l'autre                                                                                                                      |
| 4.1.2 Nom, rôle, valeur             | Conforme | **Corrigé** (axe) : champ de recherche du header sans `aria-expanded` hors rôle ; grille du mois avec ses rangées `role="row"`                                                                                       |

**Definition of Done**

| Case du guide                                       | État final                                  |
| --------------------------------------------------- | ------------------------------------------- |
| HTML sémantique                                     | Oui                                         |
| `<title>` unique, `lang` défini                     | Oui                                         |
| Clavier, focus visible et non masqué                | Oui                                         |
| Contrastes (4.5:1 / 3:1)                            | Oui                                         |
| Pas d'info par la couleur seule                     | Oui                                         |
| Alternatives textuelles                             | Oui                                         |
| Labels, `autocomplete`, erreurs reliées             | Oui                                         |
| Confirmation des actions financières / destructives | Oui                                         |
| Messages dynamiques annoncés                        | Oui                                         |
| Cibles ≥ 24 px, alternative au glisser              | Oui                                         |
| OK à 200 % et 400 %                                 | Oui                                         |
| 0 erreur axe / Lighthouse                           | Oui (axe, 35 pages)                         |
| Parcours au lecteur d'écran                         | À faire par une personne (NVDA / VoiceOver) |
| Authentification accessible (bonus 3.3.8)           | Oui                                         |

## Synthèse

Le frontend **n'est pas conforme WCAG 2.2 AA** : 5 critères non conformes et 13 partiels sur les 48 évalués. La base est saine (langue, lien d'évitement, landmarks, modales Vuetify, signe `−` sur les montants, authentification). Les défauts viennent surtout de quelques composants partagés réutilisés partout. Les corriger débloque l'essentiel en 6 à 10 jours.

| Principe       | Conforme | Partiel | Non conforme | À vérifier | N/A   |
| -------------- | -------- | ------- | ------------ | ---------- | ----- |
| Perceptible    | 3        | 3       | 2            | 6          | 2     |
| Utilisable     | 7        | 6       | 2            | 4          | 0     |
| Compréhensible | 3        | 3       | 0            | 5          | 0     |
| Robuste        | 0        | 1       | 1            | 0          | 0     |
| **Total**      | **13**   | **13**  | **5**        | **15**     | **2** |

**Bloquants (P0)**

1. **Bordures de champs à 1.18:1** (`inputBorder` #ebecef, exigé 3:1) : ~380 champs (1.4.11).
2. **`AppDataTable`** : en-tête et corps dans deux `<table>` distinctes, cellules sans en-tête associé (1.3.1).
3. **`AppSelect`** (151 usages) : pas de sémantique combobox, option active non annoncée, erreur non reliée (4.1.2, 3.3.1).
4. **Titre de page identique sur les 53 routes**, focus non replacé (2.4.2).
5. **Raccourcis à une lettre du calendrier** non désactivables (2.1.4).
6. **Focus des items de menu** signalé par un fond à 1.09:1, invisible (2.4.7).

Aucun outil automatique (lint a11y, axe) n'est en place : ces régressions ne sont aujourd'hui détectées nulle part.

## Périmètre et méthode

Audit statique du code de `Spendup_Vue/src` (438 composants `.vue`, Vue 3 + Vuetify 3), mesuré contre le guide interne `conception/WACG/WCAG-2.2-AA-guide-frontend.md`.

- **Couvert** : layouts (`AppShell`, `BlankLayout`), composants partagés (`AppSelect`, `AppDataTable`, `AppModalBase`, `AppConfirmationModal`, `AppAlert`), jetons de couleur (`src/layouts/shell/assets/tokens.css`, `src/theme/LightTheme.ts`), routeur, i18n, et un balayage par motifs de tous les modules `src/features/*` et `src/views/*`.
- **Contrastes** : calculés selon la formule WCAG sur les jetons de design, pas mesurés à l'écran.
- **Non couvert** : test au lecteur d'écran (NVDA, VoiceOver), zoom 200 % / 400 % réel, axe/Lighthouse, parcours clavier manuels. Les critères marqués « À vérifier » en dépendent.
- **Statuts** : Conforme · Partiel (défauts localisés) · Non conforme (défaut systémique ou bloquant) · À vérifier (non décidable sans test manuel) · N/A.

## Socle global et règles d'or

Le socle est bon : la langue, le lien d'évitement, les landmarks et les modales Vuetify sont en place. Il manque la gestion du titre et du focus par route, les réglages globaux de préférences système et tout outillage automatique.

| Élément                      | Statut       | Constat                                                                                                                                                  | Où                                                                     |
| ---------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `lang` de la page            | Conforme     | `<html lang="fr">`, mis à jour par `setI18nLocale` au changement de langue                                                                               | `index.html`, `src/plugins/i18n.ts`                                    |
| Lien « Aller au contenu »    | Conforme     | Premier élément focusable, vers `#main-content`                                                                                                          | `src/App.vue`                                                          |
| Landmarks                    | Partiel      | `header`, `nav` nommés, `main` dans les deux layouts. Mais `AuthShell` et 6 pages vitrine posent un 2e `<main>` **imbriqué** dans celui de `BlankLayout` | `src/components/auth/AuthShell.vue`, `src/views/front-pages/*Page.vue` |
| Titre par route              | Non conforme | Aucun `document.title` ni `afterEach` : toutes les pages gardent « Spend.Up - Votre future plateforme… »                                                 | `src/router/index.ts`                                                  |
| Focus au changement de route | Non conforme | Le focus reste sur le lien cliqué, rien n'est annoncé                                                                                                    | `src/router/index.ts`                                                  |
| Focus visible global         | Partiel      | Bonne base (`.su-btn`, `.su-orb` : outline 2 px `--ink`, 86 règles `:focus-visible`), mais pas de règle globale de repli et 28 `outline: none`           | `src/assets/glass/controls.css`                                        |
| `prefers-reduced-motion`     | Partiel      | Présent sur la vitrine, les onglets et le sélecteur de couleur seulement, aucune règle globale dans l'app                                                | `src/scss/frontpages/_motion.scss`                                     |
| `forced-colors`              | Non conforme | 0 règle : les focus en `box-shadow` et les fonds `--soft` disparaissent en contraste élevé Windows                                                       | —                                                                      |
| `scroll-padding-top`         | Non conforme | Absent, alors que le header fait 72 px                                                                                                                   | —                                                                      |
| Lint / tests a11y            | Non conforme | Ni `eslint-plugin-vuejs-accessibility` ni axe dans Vitest                                                                                                | `package.json`                                                         |

**Règles d'or** : `<div>`/`<article>` cliquables restants (2), ARIA mal posé sur les cartes `role="button"` (voir Robuste) et bordures de champs portées par une couleur quasi invisible (voir Perceptible). Les montants respectent la règle « jamais la couleur seule ».

## Perceptible (1.x)

Deux défauts systémiques : les bordures de champs à **1.18:1** (exigé 3:1) et l'en-tête de `AppDataTable` séparé du corps. Le texte courant passe les contrastes.

| Critère                             | Statut       | Constat                                                                                                                                                                                                                                                                                            | Où                                                                                                                                                             |
| ----------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1.1 Contenu non textuel           | Partiel      | Captures et QR codes ont un `alt` utile, icônes en `aria-hidden` (169). Mais `alt="user"`, `"breadcrumb"`, `"404"`, `"under_construction"` sont inutiles (décoratifs → `alt=""`). Graphiques : `role="img"` + libellé générique, sans résumé ni données ; le SVG des prévisions n'a ni rôle ni nom | `ContactBar.vue`, `BaseBreadcrumb.vue`, `Error.vue`, `Maintenance.vue`, `NetWorthEvolutionChart.vue`, `SavingsProjectionChart.vue`, `AppForecastsPage.vue:185` |
| 1.2.1–1.2.5 Médias                  | N/A          | Aucune vidéo ni audio                                                                                                                                                                                                                                                                              | —                                                                                                                                                              |
| 1.3.1 Information et relations      | Non conforme | `AppDataTable` rend l'en-tête et le corps dans **deux `<table>` distinctes** : les cellules ne sont reliées à aucun `<th>`. 0 `<caption>` dans l'app. `<main>` imbriqués. Titre de modale en `<h5>` sous un `<h1>` (saut de niveaux)                                                               | `src/components/shared/data-table/AppDataTable.vue:52-120`, `AppModalBase.vue:188`                                                                             |
| 1.3.2 Ordre logique                 | À vérifier   | Pas de réordonnancement CSS suspect repéré                                                                                                                                                                                                                                                         | —                                                                                                                                                              |
| 1.3.3 Caractéristiques sensorielles | À vérifier   | Relire les textes d'aide                                                                                                                                                                                                                                                                           | `src/utils/locales/fr.json`                                                                                                                                    |
| 1.3.4 Orientation                   | Conforme     | Aucun verrouillage                                                                                                                                                                                                                                                                                 | —                                                                                                                                                              |
| 1.3.5 Finalité des champs           | Partiel      | Auth correcte (`email`, `username`, `current-password`, `new-password`, `one-time-code`). Un seul `autocomplete="name"` pour les données perso, 59 `autocomplete="off"` à revoir (profil, contact)                                                                                                 | `src/features/user-settings/`, `SpendupContactContent.vue`                                                                                                     |
| 1.4.1 Utilisation de la couleur     | Conforme     | Montants avec signe `−` / `+` (`SWISS_MINUS`), liens `.su-link` en gras                                                                                                                                                                                                                            | `src/features/accounts/format.ts`, `src/assets/glass/page.css:510`                                                                                             |
| 1.4.2 Contrôle du son               | N/A          | Aucun son                                                                                                                                                                                                                                                                                          | —                                                                                                                                                              |
| 1.4.3 Contraste du texte            | Partiel      | OK : `--gray` 5.32, `--danger` 5.55, `--blue-ink` 5.80, `--ink`. KO : `--blue` #5d87ff **3.29** utilisé en couleur de texte (16 règles), `--violet` #775cff **4.41**, sombre : blanc sur `--blue-btn` #4b74ec **4.19** (boutons)                                                                   | `src/layouts/shell/assets/tokens.css`                                                                                                                          |
| 1.4.4 Redimensionnement             | À vérifier   | Tailles en `px` et hauteurs fixes (`height: 38px` recherche) : tester à 200 %                                                                                                                                                                                                                      | `controls.css`                                                                                                                                                 |
| 1.4.5 Texte en image                | Conforme     | Seules les captures de la vitrine                                                                                                                                                                                                                                                                  | —                                                                                                                                                              |
| 1.4.10 Reflow                       | À vérifier   | Layout mobile complet (barre d'onglets, modales plein écran), à tester à 320 px                                                                                                                                                                                                                    | `MobileTabBar.vue`                                                                                                                                             |
| 1.4.11 Contraste non textuel        | Non conforme | Bordure des champs `inputBorder` #ebecef = **1.18:1** (sombre : #353842 = **1.41:1**). Même jeton pour `AppSelect` et les cases à cocher. Concerne ~230 `v-text-field`/`v-textarea` et 151 `AppSelect`                                                                                             | `src/theme/LightTheme.ts:21`, `src/scss/components/_VTextField.scss:5`, `AppSelect.vue:503`, `controls.css:415`                                                |
| 1.4.12 Espacement du texte          | À vérifier   | Hauteurs fixes à tester avec le bookmarklet d'espacement                                                                                                                                                                                                                                           | —                                                                                                                                                              |
| 1.4.13 Contenu au survol            | À vérifier   | 3 `v-tooltip` et 37 `v-menu` : vérifier Échap et survol de l'infobulle                                                                                                                                                                                                                             | —                                                                                                                                                              |

## Utilisable (2.x)

Le clavier fonctionne globalement : aucun `tabindex` > 0, modales Vuetify avec piège de focus. Trois non-conformités nettes : titres de page figés, raccourcis à une lettre du calendrier, focus des menus invisible.

| Critère                       | Statut       | Constat                                                                                                                                                                  | Où                                                                                                                                                                                             |
| ----------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1.1 Clavier                 | Partiel      | `TagListItem` (`<div @click>`) et `ImportLineListItem` (`<article @click>`) : ni `tabindex` ni `keydown`. Les 8 cartes `role="button"` gèrent **Entrée mais pas Espace** | `src/features/tags/components/list/TagListItem.vue:41`, `src/features/imports/components/list/ImportLineListItem.vue:47`, `AssetListItem.vue:76` et 7 autres                                   |
| 2.1.2 Pas de piège            | Conforme     | `v-dialog` : focus piégé, Échap ferme. À vérifier sur les modales `persistent` (Échap désactivé)                                                                         | `AppModalBase.vue:164`                                                                                                                                                                         |
| 2.1.4 Raccourcis à une touche | Non conforme | `t`, `j`, `k`, `c`, `1`–`4` sur `window`, ni désactivables ni modifiables                                                                                                | `src/features/calendar/components/CalendarView.vue:482-505`                                                                                                                                    |
| 2.2.1 Délai réglable          | Conforme     | Déconnexion d'inactivité réglable et désactivable. Pas d'avertissement avant expiration : saisie en cours perdue                                                         | `src/features/auth/composables/useIdleLogout.ts`                                                                                                                                               |
| 2.2.2 Pause, arrêt            | À vérifier   | `FriendLiveChips` se met à jour en direct                                                                                                                                | `src/features/notifications/components/FriendLiveChips.vue`                                                                                                                                    |
| 2.3.1 Flashs                  | Conforme     | Aucun clignotement                                                                                                                                                       | —                                                                                                                                                                                              |
| 2.4.1 Contourner des blocs    | Conforme     | Lien d'évitement + `main` + `nav`                                                                                                                                        | `src/App.vue`                                                                                                                                                                                  |
| 2.4.2 Titre de page           | Non conforme | Titre unique pour toute l'app (53 routes)                                                                                                                                | `src/router/index.ts`                                                                                                                                                                          |
| 2.4.3 Ordre du focus          | Partiel      | Aucun `tabindex` > 0, mais focus non replacé après navigation                                                                                                            | `src/router/index.ts`                                                                                                                                                                          |
| 2.4.4 Fonction du lien        | À vérifier   | —                                                                                                                                                                        | —                                                                                                                                                                                              |
| 2.4.5 Accès multiples         | Conforme     | Sidebar + recherche du header                                                                                                                                            | `HeaderSearch.vue`                                                                                                                                                                             |
| 2.4.6 En-têtes et étiquettes  | Conforme     | `h1` par page via `AppPageShell`                                                                                                                                         | `AppPageShell.vue:54`                                                                                                                                                                          |
| 2.4.7 Focus visible           | Partiel      | Items de menu : focus = fond `--soft` **1.09:1** sur blanc (sombre 1.23:1), pratiquement invisible. `outline: none` sans remplacement apparent dans 5 fichiers           | `TransactionListItem.vue:467`, `AppTransactionsPage.vue:899`, `overlays.css:216,347`, `AppSidebar.vue:280`, `CalendarQuickCreate.vue:141`, `AppChoiceList.vue:71`, `ImportReviewPanel.vue:536` |
| 2.4.11 Focus non masqué       | Partiel      | Header 72 px sans `scroll-padding-top`                                                                                                                                   | `src/layouts/shell/assets/tokens.css`                                                                                                                                                          |
| 2.5.1 Gestes complexes        | Conforme     | Pas de geste multi-doigts                                                                                                                                                | —                                                                                                                                                                                              |
| 2.5.2 Annulation du pointeur  | À vérifier   | 14 gestionnaires `pointerdown`/`mousedown`, dont l'ouverture de `AppSelect`                                                                                              | `AppSelect.vue:378`                                                                                                                                                                            |
| 2.5.3 Étiquette dans le nom   | À vérifier   | `aria-label` reprend le libellé visible là où vérifié                                                                                                                    | `HeaderShortcuts.vue`                                                                                                                                                                          |
| 2.5.7 Glissement              | Partiel      | Import et Fichiers : bouton « Parcourir » présent. Réordonnancement de la sidebar : glisser ou Alt+↑/↓ au clavier, **aucune alternative au pointeur simple**             | `AppSidebar.vue:217`, `ImportUploadModal.vue:235`                                                                                                                                              |
| 2.5.8 Taille des cibles       | Partiel      | `.su-orb` 40 × 40 OK. Flèches de tri 12 × 7 px (toléré : le libellé de colonne fait la même action). 175 dimensions < 24 px à passer en revue                            | `AppDataTable.vue:233`                                                                                                                                                                         |

## Compréhensible (3.x)

Les champs Vuetify (≈ 390 usages de `error-messages`) relient automatiquement l'erreur au champ. Les trous viennent des composants maison, `AppSelect` en tête : **0 `aria-describedby` dans tout le code**.

| Critère                           | Statut     | Constat                                                                                                                                                                                                     | Où                                                                                  |
| --------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 3.1.1 Langue de la page           | Conforme   | `lang` synchronisé avec la locale                                                                                                                                                                           | `src/plugins/i18n.ts:24`                                                            |
| 3.1.2 Langue d'un passage         | À vérifier | Noms officiels en allemand (Impôts, LAMal) sans `lang="de"`                                                                                                                                                 | `AppTaxPage.vue`, `AppLamalComparisonPage.vue`                                      |
| 3.2.1 / 3.2.2 Focus et saisie     | À vérifier | Aucun `<select>` qui navigue détecté                                                                                                                                                                        | —                                                                                   |
| 3.2.3 / 3.2.4 Cohérence           | Conforme   | Shell commun, libellés centralisés dans l'i18n                                                                                                                                                              | `AppShell.vue`                                                                      |
| 3.2.6 Aide cohérente              | À vérifier | —                                                                                                                                                                                                           | —                                                                                   |
| 3.3.1 Identification des erreurs  | Partiel    | `AppSelect` : `aria-invalid` OK, mais le message n'est pas relié au champ ni annoncé. `ImportUploadModal` : `fileError` dans un `<p>` sans lien ni `role="alert"`. 4 `aria-invalid` seulement hors Vuetify  | `AppSelect.vue:453`, `ImportUploadModal.vue:248`                                    |
| 3.3.2 Étiquettes ou instructions  | Partiel    | `AppSelect` : légende visuelle + `aria-label`, pas de `<label for>`. Recherches (`AppBoardSearch`, `DiscoverSearchBar`) sur placeholder seul à vérifier                                                     | `AppSelect.vue:361`, `AppBoardSearch.vue:43`                                        |
| 3.3.3 Suggestion après erreur     | À vérifier | Relire les messages vee-validate                                                                                                                                                                            | `src/utils/locales/fr.json`                                                         |
| 3.3.4 Prévention des erreurs      | Partiel    | `AppConfirmationModal` utilisé dans 51 fichiers pour les suppressions, annulation sur l'ajout au budget. À vérifier : récapitulatif avant validation d'une déclaration d'impôts et avant commit d'un import | `AppConfirmationModal.vue`, `TransactionsTimeline.vue:772`, `ImportCommitModal.vue` |
| 3.3.7 Saisie redondante           | À vérifier | —                                                                                                                                                                                                           | —                                                                                   |
| 3.3.8 Authentification accessible | Conforme   | Gestionnaires de mots de passe pris en charge, OTP collable (`@paste`), pas de CAPTCHA                                                                                                                      | `OtpDigitsInput.vue:90`                                                             |

## Robuste (4.x)

4.1.2 est non conforme à cause de trois composants partagés : `AppSelect`, les cartes de liste et les modales sans nom. Les messages d'état sont nombreux (59 zones), mais souvent créés en même temps que leur texte.

| Critère                 | Statut       | Constat                                                                                                                                                                                                                                                                                                                                                                                                                           | Où                                                                                                                                                                                       |
| ----------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4.1.2 Nom, rôle, valeur | Non conforme | **`AppSelect`** : `<input>` sans `role="combobox"`, sans `aria-controls` ni `aria-activedescendant` ; l'option surlignée au clavier (`highlightedIndex`) n'est pas annoncée. **Cartes `role="button"`** contenant un bouton « Plus » (éléments interactifs imbriqués). **Modales** : pas d'`aria-labelledby`, la boîte de dialogue n'a pas de nom. **Tri** : `aria-pressed` sur les flèches, mais pas d'`aria-sort` sur le `<th>` | `AppSelect.vue:388-430`, `AssetListItem.vue:71-90` (+ Budget, Liability, PersonalLoan, Recurring, SavingsGoal, SharedDebt, TaxReturnCard), `AppModalBase.vue:164`, `AppDataTable.vue:60` |
| 4.1.3 Messages d'état   | Partiel      | 18 `role="status"`, 14 `aria-live`, 27 `role="alert"`. Mais la plupart sont rendus par `v-if` : la zone naît avec son texte et n'est souvent pas lue. Pas d'annonceur global pour « Enregistré » / « Supprimé »                                                                                                                                                                                                                   | `TransactionsTimeline.vue:772`, `FilesDirectory.vue:352`, `SpendupContactContent.vue:202`, `AppCompoundInterestPage.vue:378`                                                             |

## Patterns Spend.Up (section 4 du guide)

| Pattern                  | Statut       | Écart au guide                                                                                                        |
| ------------------------ | ------------ | --------------------------------------------------------------------------------------------------------------------- |
| Montants                 | Conforme     | Signe `−` typographique + couleur, devise affichée. Séparateur de milliers `’` (format `de-CH`) à écouter avec NVDA   |
| Tableaux de transactions | Non conforme | Pas de `caption`, pas d'`aria-sort`, en-tête dans une table séparée, pas de zone `role="region"` défilante nommée     |
| Graphiques               | Non conforme | Ni phrase de résumé, ni tableau « Voir les données », ni infobulles au clavier. Le SVG des prévisions n'a pas de nom  |
| Formulaires (Impôts)     | Partiel      | Champs Vuetify OK. Pas de récapitulatif d'erreurs en haut avec focus, `AppSelect` non relié à son erreur              |
| Import PDF / OCR         | Partiel      | « Parcourir » présent, progression `role="status"` dans Fichiers. Erreur de fichier non annoncée dans l'import        |
| Modales                  | Partiel      | `v-dialog` (équivalent à `<dialog>` : piège de focus, Échap, retour du focus). Manque `aria-labelledby` vers le titre |
| Navigation SPA           | Non conforme | Ni titre ni focus mis à jour                                                                                          |
| Focus visible            | Partiel      | Bon sur les boutons, invisible sur les items de menu, pas de `scroll-padding-top`                                     |
| Préférences utilisateur  | Partiel      | Mode sombre complet. `reduced-motion` partiel, `forced-colors` absent                                                 |

## Definition of Done (état global)

1 case sur 13 est cochée pour l'ensemble du frontend, 3 sont partielles et 3 restent à tester.

| Case du guide                                       | État     | Bloquant principal                                      |
| --------------------------------------------------- | -------- | ------------------------------------------------------- |
| HTML sémantique                                     | Non      | `AppDataTable` en deux tables, `<main>` imbriqués       |
| `<title>` unique, `lang` défini                     | Non      | `lang` OK, titre figé                                   |
| Clavier, focus visible et non masqué                | Non      | Focus des menus, 2 éléments cliquables sans clavier     |
| Contrastes (4.5:1 / 3:1)                            | Non      | Bordures 1.18:1, `--blue` en texte 3.29:1               |
| Pas d'info par la couleur seule                     | Oui      | —                                                       |
| Alternatives textuelles                             | Non      | Graphiques, 5 `alt` inutiles                            |
| Labels, `autocomplete`, erreurs reliées             | Non      | `AppSelect`, `autocomplete="off"` sur des données perso |
| Confirmation des actions financières / destructives | Partiel  | Déclaration d'impôts et commit d'import à vérifier      |
| Messages dynamiques annoncés                        | Partiel  | Zones créées par `v-if`                                 |
| Cibles ≥ 24 px, alternative au glisser              | Partiel  | Réordonnancement de la sidebar                          |
| OK à 200 % et 400 %                                 | À tester | —                                                       |
| 0 erreur axe / Lighthouse                           | À tester | Aucun outil en place                                    |
| Parcours au lecteur d'écran                         | À tester | —                                                       |
| Authentification accessible (bonus 3.3.8)           | Oui      | —                                                       |

## Avancement (1er décembre 2026)

- **P0 fait** : bordures `--field-line` (3.69:1 / 3.84:1), focus des menus, raccourcis du calendrier limités au focus, titre + focus par route (`src/app/a11y/route-a11y.ts`), `AppDataTable` en une table, `AppSelect` en combobox, socle `src/scss/layout/_a11y.scss` (scroll-padding, reduced-motion, forced-colors).
- **P1 fait** :
    - modales nommées (`aria-labelledby`, titre `h2`) ;
    - utilitaires `text-primary` / `bg-primary` sur les jetons « ink » / « btn », `--blue-btn` sombre #3d63e0 ;
    - annonceur global (`AppAnnouncer` + directive `v-announce`) ;
    - titres de cartes en vrais boutons ;
    - graphiques avec résumé et « Voir les données » (`AppChartData`) ;
    - `eslint-plugin-vuejs-accessibility` + `axe-core` dans Vitest (`src/test/axe.ts`).
- **Labels fait** : les 81 labels visuels sont reliés à leur champ (`for` / `id` via `useId()`), saisie OTP en groupe nommé, règle `label-has-for` en erreur.
- **Lint trié (0 avertissement)** : le seul vrai défaut était `TierListItem` (détail du tiers ouvrable à la souris seulement) : nom en bouton `.su-card-open`. Les 26 autres zones sont voulues (cartes et lignes dont l'action existe sur un bouton, double-clic en raccourci, zones de dépôt avec « Parcourir », voile de la sidebar, délégations d'événements) : chacune porte un `eslint-disable-next-line … -- <équivalent clavier>`. `click-events-have-key-events` et `no-static-element-interactions` sont repassées en erreur.
- **P2 fait** (sauf campagne manuelle) :
    - un seul `<main>` (celui de `BlankLayout`) ;
    - `alt=""` sur les images décoratives, sous-titre 404 / maintenance en `<p>` (saut `h1` → `h4`) ;
    - `autocomplete` du profil (`given-name`, `family-name`, `tel`, `address-line1`) ; les `off` restants portent sur des tiers, des recherches ou des secrets, hors 1.3.5 ;
    - sidebar : boutons « Monter / Descendre » au survol d'une section (`tabindex=-1`, le clavier garde Alt + ↑ / ↓, exposé par `aria-keyshortcuts`) ;
    - erreur de fichier de l'import annoncée (`v-announce="'assertive'"`) et reliée au bouton du fichier.
- **Campagne de vérification faite** (voir [État final](#état-final-1er-décembre-2026)) : 10 défauts corrigés :
    - champ de recherche à 320 px ;
    - contenu coupé avec l'espacement du texte ;
    - infobulles hors clavier ;
    - liens 2FA ;
    - pause des notifications éphémères ;
    - 5 noms accessibles sans le texte visible ;
    - 2 erreurs ARIA relevées par axe.

    Les boutons de la sidebar s'affichent bien au survol (Monter grisé sur la première section).

- **Reste** : écoute au lecteur d'écran par une personne.

### Reprise du chantier

- Commits sur `feature/calendars` : `d4a6cf11` (P0), `81c6793a` (P1), `3ff43bcf` (labels), `e969dc48` (P2), `57066f04` (tri du lint), puis la campagne de vérification.
- Briques réutilisables :
    - `src/app/a11y/route-a11y.ts` : `setPageTitle`, focus du `h1` à chaque changement de route ;
    - `src/app/a11y/announcer.ts` : `announce()`, directive `v-announce` (`.once`, valeur `'assertive'`) ;
    - `AppChartData` : tableau « Voir les données » d'un graphique ;
    - classe `.su-card-open` : titre de carte en vrai bouton ;
    - jeton `--field-line` : bordure de champ à 3:1 ;
    - `src/test/axe.ts` : `axeViolations(element)`.
- Lint : `label-has-for` en erreur (`AppSwitch` déclaré comme champ), `no-autofocus` désactivé (focus du premier champ d'une modale), zone cliquable à la souris seule = `eslint-disable-next-line` justifié.
- `npm run typecheck` et `npm run build` manquent de mémoire avec le tas Node par défaut (déjà le cas avant le chantier) : lancer avec `NODE_OPTIONS=--max-old-space-size=8192`.

## Plan d'action

Corriger 6 composants partagés et le routeur lève la majorité des non-conformités sur les ~40 modules. Effort : S < ½ jour, M = 1–2 jours, L > 2 jours.

| Priorité | Action                                                                                                                                                                            | Critères      | Fichiers                                                                             | Effort | Statut                                              |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------ | ------ | --------------------------------------------------- |
| P0       | Bordures de champs ≥ 3:1 : `inputBorder` #ebecef → #82858e (3.69:1 sur blanc), sombre #353842 → #767a85 (3.84:1) ; garder `--line` pour les filets décoratifs                     | 1.4.11        | `LightTheme.ts`, `DarkTheme.ts`, `AppSelect.vue:503`, `controls.css:415`             | S      | Fait                                                |
| P0       | `AppDataTable` : une seule `<table>` (en-tête `position: sticky`), `scope="col"`, `aria-sort` sur le `<th>` trié, prop `caption`                                                  | 1.3.1, 4.1.2  | `AppDataTable.vue`                                                                   | M      | Fait                                                |
| P0       | `AppSelect` en combobox APG : `role="combobox"`, `aria-controls`, `aria-activedescendant` + `id` par option, `aria-describedby` vers le message                                   | 4.1.2, 3.3.1  | `AppSelect.vue`                                                                      | M      | Fait                                                |
| P0       | Titre + focus par route : `meta.title` i18n sur les 53 routes, `router.afterEach` → `document.title = "<page> – Spend.Up"`, focus sur le `h1` de `AppPageShell` (`tabindex="-1"`) | 2.4.2, 2.4.3  | `src/router/*.ts`, `AppPageShell.vue`                                                | M      | Fait (titre lu depuis le `h1`, pas de `meta.title`) |
| P0       | Raccourcis calendrier : réglage pour les désactiver, ou ne les activer que quand la grille a le focus                                                                             | 2.1.4         | `CalendarView.vue:482`                                                               | S      | Fait (actifs seulement si le calendrier a le focus) |
| P0       | Focus des items de menu : ajouter `outline: 2px solid var(--ink); outline-offset: -2px` en plus du fond `--soft`                                                                  | 2.4.7, 1.4.11 | `overlays.css:214,346`, `TransactionListItem.vue:465`, `AppTransactionsPage.vue:897` | S      | Fait                                                |
| P1       | Modales : `aria-labelledby` vers le titre (id généré), titre en `<h2>`                                                                                                            | 4.1.2, 1.3.1  | `AppModalBase.vue`, `AppConfirmationModal.vue`                                       | S      | Fait                                                |
| P1       | Cartes de liste : passer de `role="button"` englobant à un vrai `<button>`/lien sur le titre (zone cliquable étendue en CSS), le menu « Plus » à côté ; Tag et ImportLine inclus  | 2.1.1, 4.1.2  | 8 `*ListItem.vue`, `TaxReturnCard.vue`, `TagListItem.vue`, `ImportLineListItem.vue`  | M      | Fait                                                |
| P1       | Annonceur global : zone `aria-live` permanente dans `App.vue` + composable `useAnnouncer()` ; remplacer les `v-if role="status"`                                                  | 4.1.3         | `App.vue`, `TransactionsTimeline.vue`, `FilesDirectory.vue`, pages Analyses          | M      | Fait (`v-announce` plutôt que `useAnnouncer()`)     |
| P1       | Graphiques : phrase de résumé calculée + bouton « Voir les données » (tableau) ; nommer le SVG des prévisions                                                                     | 1.1.1         | `NetWorthEvolutionChart.vue`, `SavingsProjectionChart.vue`, `AppForecastsPage.vue`   | M      | Fait (Prévisions avait déjà son tableau)            |
| P1       | Contrastes texte : remplacer `--blue` et `--violet` en couleur de texte par `--blue-ink` / `--violet-ink` ; sombre : `--blue-btn` #3d63e0 (5.17:1)                                | 1.4.3         | `tokens.css` + 16 règles                                                             | S      | Fait                                                |
| P1       | Outillage : `eslint-plugin-vuejs-accessibility` + `vitest-axe` sur les composants partagés et les tests du mode démo                                                              | tous          | `eslint.config.*`, `src/test/setup.ts`                                               | M      | Fait (`axe-core` direct, pas `vitest-axe`)          |
| P2       | `scroll-padding-top: var(--header-h)`, règle globale `prefers-reduced-motion`, règles `forced-colors` (focus, bordures)                                                           | 2.4.11, 2.3.3 | `src/scss/style.scss`                                                                | S      | Fait (`src/scss/layout/_a11y.scss`)                 |
| P2       | Un seul `<main>` : retirer celui des pages vitrine et d'`AuthShell`                                                                                                               | 1.3.1         | `AuthShell.vue`, 6 `*Page.vue`                                                       | S      | Fait                                                |
| P2       | `alt` : `alt=""` sur les images décoratives, texte utile sur 404 / maintenance                                                                                                    | 1.1.1         | `ContactBar.vue`, `BaseBreadcrumb.vue`, `Error.vue`, `Maintenance.vue`               | S      | Fait (tout en `alt=""` : le `h1` porte le message)  |
| P2       | `autocomplete` sur les données perso (profil, contact) au lieu de `off`                                                                                                           | 1.3.5         | `src/features/user-settings/`, `SpendupContactContent.vue`                           | S      | Fait (profil ; contact déjà correct)                |
| P2       | Sidebar : boutons « Monter / Descendre » au pointeur ; erreur d'import en `role="alert"` reliée au champ                                                                          | 2.5.7, 3.3.1  | `AppSidebar.vue`, `ImportUploadModal.vue`                                            | S      | Fait (erreur annoncée via `v-announce`)             |
| P2       | Campagne de tests manuels : NVDA, zoom 200 % / 400 %, 320 px, espacement du texte sur les 15 critères « À vérifier »                                                              | —             | —                                                                                    | L      | Fait (sauf écoute NVDA par une personne)            |
