# Banc visuel

Compare chaque écran et chaque composant à une référence, avec une tolérance de zéro pixel : un changement de style ou de
composant ne doit modifier que ce qui est voulu. Références prises avec Vuetify 3.12.8, avant son remplacement par les
composants maison (roadmap : `Spendup_Api/Conception/_Archives/Interface/roadmap-sortie-vuetify.md`).

## Ce qui est comparé

| Quoi                         | Où                                                                       | Relevé                                                         |
| ---------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Pages et leurs états ouverts | `visual/pages/*.visual.ts`                                               | image par écran (défilement), ARIA, axe                        |
| Composants (galerie)         | `visual/components/*.visual.ts` + `src/views/dev/visual-bench/sections/` | image par cas, styles calculés, ARIA, axe, 12 thèmes, allemand |
| Comportement                 | `visual/behavior/*.spec.ts`                                              | clavier, souris, focus, ARIA, `v-model`, événements            |

Références : `visual/__reference__/<plateforme>/<projet>/<fichier>/` (images, styles, axe) et `visual/__reference__/aria/` (ARIA).
Dans git (décidé le 2026-12-18) : les instantanés texte (ARIA, styles, axe), comparables d'une machine à l'autre. Les images restent hors
de git (`.gitignore`) : elles dépendent de la machine (polices, rendu). Sur un autre PC, les générer depuis le commit de
départ de la comparaison avant de comparer quoi que ce soit.

## Le build de test

- `npm run build:visual` (`--mode visual`, fichier `.env.visual`) : **jamais déployé**. Toutes les routes sur une origine
  (site public `/`, connexion `/auth`, démo `/demo`), `VITE_VISUAL_BENCH=true`.
- Sous ce drapeau seulement :
    - toutes les pages de la démo sont ouvertes (`src/router/DemoRoutes.ts`) ;
    - un appel que la démo verrouille (403 « Disponible avec un compte. ») reçoit une réponse simulée de
      `src/features/demo/visual-bench/routes/<zone>.ts` (données fixes, typées comme l'API) ;
    - une route marquée `replaces: '<nom>'` remplace une réponse que la démo donne déjà (200, ex. liste vide de partages
      ou d'invitations), mais seulement dans les tests qui demandent ce jeu de données : `test.use({ benchData: ['<nom>'] })`
      dans un `test.describe` ; les autres tests gardent la réponse de la démo (état vide) ;
    - le test impose le thème de la démo (`localStorage` lu à la création des données, `src/utils/helpers/visual-bench-helpers.ts`) ;
    - la galerie `/banc-visuel/<Section>?theme=<THEME>&lang=<langue>` est disponible.

## Lancer

```powershell
npm run test:visual
```

- Construit le build de test, le sert (`vite preview`, port 4320) et compare tout.
- Plusieurs passages en parallèle : un port par passage (`VISUAL_PORT=4321`, `4322`…). Build, résultats et rapport vont dans
  des dossiers suffixés par le port.
- `VISUAL_SKIP_BUILD=1` : réutilise le build du port (aucun fichier de `src/` modifié depuis).
- Sans traces (`--trace=off`) : 40 % de temps en moins, mêmes images (mesuré le 2026-12-22, 5 passages en parallèle).
  Aussi pour `visual/behavior` depuis le 2026-12-24 : les deux parcours qui comptaient sur ce délai attendent maintenant
  l'écran (palette de couleurs au clavier dans une modale, flèches des onglets).
- Un fichier, un projet : `npx playwright test --config playwright.visual.config.ts visual/pages/finances.visual.ts --project=pages-w1280-light`.
- Créer une référence manquante : `--update-snapshots=missing`. Refaire une référence existante : seulement pour un changement
  voulu et accepté, sur les écrans concernés (supprimer ses fichiers de référence, puis la même commande).

## Projets

- `pages-w1280-light|dark`, `pages-w768-light`, `pages-w320-dark` : toutes les pages. 4 combinaisons (décision du 2026-12-15) :
  chaque largeur est couverte, le sombre en grand et en petit écran ; 768 sombre et 320 clair ne sont pas photographiés.
- `pages-bp599`, `bp600`, `bp767`, `bp959`, `bp960`, `bp1279`, `bp1920` : tests marqués `@breakpoints` (points de rupture de
  la grille et des classes utilitaires 600 / 960 / 1280 / 1920, `smAndDown`, `mdAndDown`, media queries de l'application 767 / 768).
- `components` (1280) et `components-w320` (tests marqués `@mobile`) ; `behavior-w1280` et `behavior-w320` (`@mobile`).

## Conditions figées (`visual/support/bench.ts`)

- Horloge fixe : `BENCH_NOW` = 2026-12-15 10:00 (Zurich) pour `new Date()`. `Date.now()` avance d'un 4096e de milliseconde
  à chaque appel (dates affichées inchangées) : Vue n'exécute un gestionnaire que pour un événement postérieur à son
  attachement, et une horloge immobile ne laissait tourner que le premier gestionnaire de chaque événement (clic sur un
  champ date sans effet, menu resté ouvert…). Corrigé le 2026-12-15 : un clic se comporte comme dans l'application.
- `Math.random` et `crypto.randomUUID` déterministes.
- Aucun appel hors du serveur du banc : l'API réelle répond 401, le reste est coupé.
- Défilements instantanés : `scrollTo`, `scrollBy`, `scrollIntoView` (y compris le routeur) et `scroll-behavior: smooth`
  du CSS sont ramenés à un saut immédiat ; l'état final est celui de l'application.
- Polices : aucune police web (CSP `font-src 'self' data:`), rendu en police système de la machine.
- Animations et transitions coupées, curseur masqué au moment de la capture.
- `settle()`, appelé avant chaque capture, attend : premier chargement, images visibles chargées et décodées (avatars
  apparus après coup), polices, positions de défilement immobiles sur deux images, rail de perfect-scrollbar rangé
  (`.ps--scrolling-*`, environ 1 s après un défilement), effet d'onde fini (`.kit-ripple__animation`), animations finies.
  Au-delà de 20 s, échec explicite (jamais une capture au hasard).
- Instantanés ARIA : pour écrire une référence (`--update-snapshots=all`, ou référence absente), Playwright 1.66 compare
  la page à un modèle impossible jusqu'à expiration du délai d'expect (20 s par instantané). `snap` et `snapElement`
  ramènent ce délai à 1 s dans ce cas (le premier relevé va toujours à son terme ; la page est au repos) : une génération
  dure à peu près un rejeu. Une comparaison à une référence existante garde 20 s. Une cible dont l'arbre accessible est
  vide (`locator.ariaSnapshot()` vide, scène purement décorative) n'a pas d'instantané ARIA (2026-12-16) : Playwright
  écrivait un `.aria.yml` de 0 octet, tenu pour absent à chaque rejeu (« A snapshot doesn't exist… writing actual ») ;
  la capture et axe restent faits. Aucun `.aria.yml` de 0 octet ne doit exister dans `visual/__reference__/aria`.
- Défiler comme l'application : `scrollLikeApp(page, { space })` (2026-12-16). L'application défile dans `<main>`
  (AppShell : 100dvh, overflow hidden), le banc sur le document ; un menu se place par rapport au document.
  L'aide fait défiler `.visual-bench__main` (hauteur 100vh) et attend que le document ne défile plus. `space: 'after'`
  ajoute un écran vide après la section (derniers cas amenés en haut de l'écran, choix-dates), `space: 'before'` un
  écran vide avant (cas amenés en bas de l'écran, menus ouverts au-dessus de leur activateur, superpositions). Seule
  aide pour les états ouverts des familles superpositions, listes et choix-dates : pas de copie locale.
- Styles calculés (`expectStyles`) : animations infinies suspendues pendant le relevé (valeurs de base), puis rendues
  dans leur état. `toHaveScreenshot` relance (`play()`) toutes les animations infinies, même celles que le CSS met en
  pause (traits de la barre de chargement cachée de chaque `kit-field`) : sans cela, les largeurs relevées changeaient
  d'un passage à l'autre. Noms d'animation relevés sans le suffixe `scoped` (`-` et 8 caractères hexadécimaux) que Vue
  ajoute aux animations d'un style `scoped` : il change dès que le fichier du composant change (2026-12-21, phase 3,
  `AppAlert`), sans effet visible.
- Une exception JavaScript non rattrapée fait échouer le test ; les erreurs console sont jointes au rapport.
- Chromium est lancé avec `--disable-partial-raster` (2026-12-16) : la rastérisation partielle des tuiles faisait varier
  de 1 à 2 niveaux de gris les coins et contours des états forcés (survol, focus) des boutons, jamais les mêmes captures.
  Mesuré sur les 4 tests « états forcés » des boutons, 5 rejeux, machine au repos : sans réglage 16 écarts (références
  neuves), `--disable-gpu` 5, `--disable-gpu-rasterization --disable-gpu-compositing` 19, `--disable-partial-raster` 0.
  `--disable-threaded-compositing` empêche Chromium de fonctionner. Toutes les références sont prises avec ce réglage.
- Tolérance mesurée (`maxDiffPixels` de `snap`, `snapElement`, `snapScrolled`), 2026-12-18 : seule exception à la
  tolérance zéro, pour un bruit de dessin de Chrome établi par passages répétés. Il faut une mise en page identique au
  millième de pixel et une image qui varie quand même. Jamais pour un contenu instable. La valeur est mesurée, justifiée
  en commentaire à l'appel et limitée au projet où l'écart a été vu. Trois cas aujourd'hui :
    - transactions à 599 et 600 px (300 px) : texte « Ajouter » dessiné 1 px plus haut ou plus bas ;
    - interrupteur des paramètres du calendrier à 768 px (60 px) : anticrénelage du rond ;
    - liste des amis à 320 px (4 px), 2026-12-21 : rééchantillonnage d'un avatar, qui dépend des images déjà décodées
      par le navigateur (vu au banc complet, pas avec le fichier seul).
- Ouvrir une superposition accrochée à un champ (calendrier) seulement quand la modale a fini de s'ouvrir (`settle`) :
  sous 960 px, une modale plein écran est animée depuis son bouton ; un menu ouvert pendant l'animation garde la
  position que le champ avait à cet instant (calendriers décalés de 2 à 3 px à 768 px, 2026-12-17).
- Dans une modale, cliquer un champ seulement quand il est immobile : `untilStill(champ)`, après `settle`. `settle`
  n'attend que les animations déjà commencées ; si l'entrée de la modale démarre une image plus tard, le clic part
  pendant le mouvement. Playwright juge alors la cible instable et réessaie en la faisant défiler à chaque essai (bord
  bas, centre, puis haut de son conteneur) : à 320 px, la modale finit défilée de 0 à 125 px selon la charge de la
  machine (listes des catégories et des budgets, 2026-12-21).
- Même règle après un changement d'onglet dans une modale : le panneau glisse pendant 300 ms, et une liste ouverte avant
  l'arrêt garde la position du moment (« Correspondance » d'un tiers décalée de 14 px, 2026-12-22 ; même écart avec le
  menu de Vuetify).
- Clic juste après la fermeture d'une modale : rien à ajouter, le socle attend la fin du voile (`addLocatorHandler` dans
  `visual/support/bench.ts`). Sans cela, Playwright fait défiler la page pour atteindre le bouton (décalage de 16 px à
  768 px, un passage sur trois).
- Menu dont le contenu se charge après l'ouverture (notifications, listes à options chargées) : un ou deux événements
  `resize` avant la capture (`menuAtRest` dans `visual/support/bench.ts`, `overlayAtRest` dans les fichiers de pages).
  L'horloge simulée de Playwright remplace aussi `requestAnimationFrame` : le menu peut manquer son dernier replacement et
  rester décalé (notifications à 320 px, 44 px, un passage sur une centaine, 2026-12-22 ; même blocage avec le menu de
  Vuetify, jamais avec l'horloge réelle).
- Sur le PC de 16 Go, `boutons.visual.ts:140` et `:152` échouent à chaque passage, sans régression : la pastille de la
  cloche demande `Roboto, sans-serif`, et la police de repli diffère de celle du PC de 32 Go, où les images ont été prises.
- Menu des banques du foyer (`foyer--creer-en-commun--banque`) à 1280 px : les images d'avant le 2026-12-23 le montrent
  avant son dernier replacement (777 px du bord au lieu de 750). Refaites ce jour-là sur le PC de 16 Go, avec `menuAtRest`.
  Sur un PC qui a encore les anciennes, le test échoue à chaque passage : supprimer ces deux images (projets
  `pages-w1280-light` et `pages-w1280-dark`), puis lancer « foyer : listes de la page » avec `--update-snapshots=missing`.
- Bugs corrigés le 2026-12-23 (tiers, banques, événement du calendrier, lien de réinitialisation) : images refaites ce
  jour-là sur le PC de 16 Go. Sur un PC qui a encore les anciennes, supprimer dans tous les projets
  `tiers--modale-creation`, `tiers--modale-modification`, `banques--creation--erreurs`, `banques--modification`,
  `calendrier--evenement` (avec `--defile-*`, `--confirmation-suppression`, `--objectif`, `--role`, `--sondage`,
  `--sondage--modification`) et `reinitialisation--lien-avec-jeton`, puis relancer `gestion-tiers`, `finances` et
  `accueil` avec `--update-snapshots=missing`.
- Modales à onglets sous 960 px : l'onglet défile depuis le 2026-12-23. La suite de chaque onglet est une image de plus
  (`--defile-1`…), à créer avec la même option. Dix images déjà là ont changé de position ou de lissage, à supprimer
  avant : à 320 px `moyens-de-paiement--creation--calendrier`, `recurrences--creation--facture-unique`,
  `recurrences--creation--pause-et-tarif`, `transactions--creation--actif`, `transactions--creation--date-de-valeur`,
  `transactions--modification--nature-fiscale`, `transactions--modification--ventilation` et
  `transactions--modification--ventilation--erreur` ; à 320 et 768 px `immobilier--modale-modification`
  (`patrimoine-immobilier`).
- Après une liste refermée (Échap), attendre la fin de son effacement (`settle`) avant de cliquer ailleurs. Au banc
  complet du 2026-12-21, à 320 px, la liste en cours d'effacement recouvrait le bouton « Débit / crédit » des imports au
  point du clic, et le clic est resté sans effet (cause exacte non établie) ; `snapComboboxes` finit désormais par
  `settle`.
- Galerie : la section ne se monte qu'une fois sa langue appliquée (`VisualBenchPage`). Les messages allemands arrivent
  en différé ; une section qui traduit des libellés à sa création (onglets de `NavigationBench`) les gardait en
  français ou en allemand selon le chargement fini le premier (2026-12-21).
- Après un clic suivi d'un défilement (`center`, `scrollIntoView`), écarter la souris (`page.mouse.move(0, 0)`) avant
  la capture. Chrome recalcule le survol avec un délai après un défilement : l'élément arrivé sous la souris (bouton,
  interrupteur) était capturé survolé ou non selon la charge (fiche des projections à 768 px, banc complet de la
  phase 2, 2026-12-21 ; référence refaite sans survol).

## Écrire un scénario de page

```ts
import { expect, openDemo, snap, snapScrolled, test } from '../support/bench';

test('comptes', async ({ page }) => {
    await openDemo(page, '/finances/comptes', 'Comptes');
    await snapScrolled(page, 'comptes'); // tous les écrans de la page
    await page.getByRole('button', { name: 'Nouveau compte' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await snap(page, 'comptes--modale-creation'); // un état ouvert
});
```

- `openDemo(page, chemin, repère)` : le repère est le nom du titre de niveau 1, ou un `Locator` quand ce titre est masqué
  à certaines largeurs (calendrier dès 768 px, fil d'échanges jusqu'à 899 px).
- `snapScrolled` ramène d'abord la souris en (0, 0), puis défile `container` ou, sinon, le conteneur qui défile ayant la plus
  grande surface visible (le rail de navigation fermé, hors écran sous 960 px, est écarté).
- Un test par page (ou par onglet d'une page) ; il ouvre ensuite chaque état : menus, modales (création, édition,
  confirmation), listes déroulantes, calendriers, infobulles, panneaux du bas (320), tiroir de navigation, onglets,
  panneaux dépliés, messages d'erreur d'un formulaire envoyé vide, états vides joignables.
- Noms de capture : kebab-case, parties séparées par `--` (`comptes--menu-actions`), uniques dans le fichier.
- Rien d'aléatoire ni de dépendant du temps réel ; pas de `waitForTimeout` (attendre un état visible).
- Actions destructives (supprimer) : ouvrir la confirmation, la capturer, annuler.
- Marquer `@breakpoints` dans le titre les tests de pages à grille responsive, tableau de données, modales ou écrans
  qui utilisent `useDisplay` (un petit nombre par zone).
- Pages hors démo (`/auth/*`, site public) : réponses de l'API simulées dans le test (`page.route`), thème clair seulement.

## Écrire une section de la galerie

- `src/views/dev/visual-bench/sections/<Famille>Bench.vue` : une `BenchCase` par variante réellement utilisée dans
  l'application (mêmes props, mêmes enveloppes `App*` quand elles existent), un cas par état statique (désactivé, lecture
  seule, erreur, rempli, vide, chargement). `id` : `<composant>--<variante>`. `value` : valeur ou journal d'événements.
- `visual/components/<famille>.visual.ts` : `sweepSection(page, '<Famille>Bench')` (cas en BLUE / DARK_BLUE, styles calculés,
  section dans les 12 thèmes et en allemand), puis états forcés (`forceState` : survol, focus clavier, appui) et états
  ouverts (`snap` de la page : les surcouches sont hors de la scène).
- `visual/behavior/<famille>.spec.ts` : caractérisation du comportement actuel (clavier, clic à côté, Échap, focus piégé
  et rendu, retour arrière, `v-model` et événements lus dans `benchOutput`). Le test décrit ce qui se passe aujourd'hui,
  même si c'est étrange ; l'écart est signalé, pas corrigé.

## Quand une comparaison échoue

1. Ouvrir le rapport (`playwright-report/visual*`) : image attendue, obtenue, différence.
2. Corriger jusqu'à zéro différence. Exception inévitable : capture avant / après montrée à l'utilisateur, accord écrit dans
   la roadmap (section 8), puis seulement mise à jour de la référence.
