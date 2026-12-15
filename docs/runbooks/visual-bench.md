# Banc visuel (sortie de Vuetify)

Filet de sécurité du chantier « sortie de Vuetify » (roadmap : `Spendup_Api/Conception/Interface/roadmap-sortie-vuetify.md`).
Exigence : l'application reste **identique au pixel près**. Le banc compare chaque écran et chaque composant à une référence prise
avec Vuetify, avec une tolérance de zéro pixel.

## Ce qui est comparé

| Quoi                         | Où                                                                       | Relevé                                                         |
| ---------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Pages et leurs états ouverts | `visual/pages/*.visual.ts`                                               | image par écran (défilement), ARIA, axe                        |
| Composants (galerie)         | `visual/components/*.visual.ts` + `src/views/dev/visual-bench/sections/` | image par cas, styles calculés, ARIA, axe, 12 thèmes, allemand |
| Comportement                 | `visual/behavior/*.spec.ts`                                              | clavier, souris, focus, ARIA, `v-model`, événements            |

Références : `visual/__reference__/<plateforme>/<projet>/<fichier>/` (images, styles, axe) et `visual/__reference__/aria/` (ARIA).
Elles sont ignorées par git (versionnement à trancher, roadmap 5.1) et dépendent de la machine (polices, rendu) : sur un autre PC, les
générer depuis le même commit avant de comparer quoi que ce soit.

## Le build de test

- `npm run build:visual` (`--mode visual`, fichier `.env.visual`) : **jamais déployé**. Toutes les routes sur une origine
  (site public `/`, connexion `/auth`, démo `/demo`), `VITE_VISUAL_BENCH=true`.
- Sous ce drapeau seulement :
    - toutes les pages de la démo sont ouvertes (`src/router/DemoRoutes.ts`) ;
    - un appel que la démo verrouille (403 « Disponible avec un compte. ») reçoit une réponse simulée de
      `src/features/demo/visual-bench/routes/<zone>.ts` (données fixes, typées comme l'API) ;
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
- Un fichier, un projet : `npx playwright test --config playwright.visual.config.ts visual/pages/finances.visual.ts --project=pages-w1280-light`.
- Créer une référence manquante : `--update-snapshots=all`. Jamais pendant le chantier sans accord (roadmap, 5.5).

## Projets

- `pages-w1280-light|dark`, `pages-w768-light`, `pages-w320-dark` : toutes les pages. 4 combinaisons (décision du 2026-12-15) :
  chaque largeur est couverte, le sombre en grand et en petit écran ; 768 sombre et 320 clair ne sont pas photographiés.
- `pages-bp599`, `bp600`, `bp767`, `bp959`, `bp960`, `bp1279`, `bp1920` : tests marqués `@breakpoints` (points de rupture de
  la grille et des classes Vuetify 600 / 960 / 1280 / 1920, `smAndDown`, `mdAndDown`, media queries de l'application 767 / 768).
- `components` (1280) et `components-w320` (tests marqués `@mobile`) ; `behavior-w1280` et `behavior-w320` (`@mobile`).

## Conditions figées (`visual/support/bench.ts`)

- Horloge fixe : `BENCH_NOW` = 2026-12-15 10:00 (Zurich). `Math.random` et `crypto.randomUUID` déterministes.
- Aucun appel hors du serveur du banc : l'API réelle répond 401, le reste est coupé.
- Polices : aucune police web (CSP `font-src 'self' data:`), rendu en police système de la machine.
- Animations et transitions coupées, curseur masqué au moment de la capture ; `settle()` attend chargements, polices et animations.
- Une exception JavaScript non rattrapée fait échouer le test ; les erreurs console sont jointes au rapport.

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
