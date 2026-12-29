# Accueil guidé — contrat front

> Code : `src/features/onboarding/` · page `src/views/app/bienvenue/AppWelcomePage.vue`  
> Statut : Live (lot 2, 2.1) · Relu : 2026-12-25  
> Voir aussi : `features/user-settings/contract.md`, `features/dashboard/contract.md`, `features/data-imports/contract.md`

## Boundaries

| Couche    | Détail                                                                                                               |
| --------- | -------------------------------------------------------------------------------------------------------------------- |
| Route     | `/app/bienvenue` (`ONBOARDING_PATH`), une étape précise par `?etape=` (`onboardingStepPath`)                         |
| Ouverture | Une seule fois, à la première connexion : `home-page.ts` y mène tant que `user_setting.onboardingSeen` est faux      |
| Reprise   | Carte « Pour bien démarrer » du tableau de bord, page Aide, recherche (Ctrl+K)                                       |
| Store     | Aucun : `useOnboarding()` lit les stores comptes, catégories, transactions et budgets, plus le pays de l'utilisateur |
| API       | Aucune propre au module : `PUT /api/settings` pour `onboardingSeen` et `dashboardHiddenWidgets`                      |
| Démo      | `onboardingSeen: true` et carte masquée d'avance ; l'accueil reste ouvrable depuis l'Aide                            |

## Étapes

`region` → `account` → `categories` → `transactions` → `budget` (`ONBOARDING_STEPS`). Les catégories passent avant les transactions : l'import les reconnaît alors tout seul.

- Une étape est faite quand la donnée existe (pays, un compte, une catégorie, une transaction, un budget). **Rien n'est enregistré à part** : une étape faite ailleurs est cochée ici.
- Toutes les étapes se passent. Chacune ouvre la fenêtre existante de son domaine, jamais une copie.
- « Importer mes données » mène à l'import par type (`features/data-imports`).

## Invariants

- `ready` attend les quatre listes : sans cela, tout paraîtrait à faire.
- `onboardingSeen` est écrit à l'ouverture de la page. En échec, l'accueil se rouvrira à la prochaine connexion.
- « Masquer » sur la carte ajoute `getting-started` à `dashboardHiddenWidgets` ; la carte se remet dans Préférences, comme les autres blocs.

## Tests critiques

- `__tests__/onboarding.test.ts`
