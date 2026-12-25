# Routing

> Code : `src/router/` · Guard : `src/app/guards/auth-guard.ts`  
> Inventaire : `reference/routes.md` · Statut : active · Relu : 2026-12-24

## Zones

| Zone         | Fichier routes        | Layout        | Meta                                   |
| ------------ | --------------------- | ------------- | -------------------------------------- |
| Public       | `FrontPagesRoutes.ts` | `BlankLayout` | `requiresAuth: false`                  |
| Auth         | `AuthRoutes.ts`       | `BlankLayout` | public                                 |
| Application  | `AppRoutes.ts`        | `FullLayout`  | `requiresAuth: true`                   |
| Dev showcase | conditionnel          | Blank         | `devOnly` + `VITE_APP_ENV=development` |

Catch-all `/:pathMatch(.*)*` → `Error.vue` (`router/index.ts`). Adresse inconnue sous `/app` ou dans la démo → `AppNotFoundPage.vue` : le menu reste affiché.

## Guard

Branché via `router.beforeEach(authGuard)`.

| Meta           | Comportement                                       |
| -------------- | -------------------------------------------------- |
| `requiresAuth` | Session requise ; `fetchMe()` null / morte → login |
| `devOnly`      | Sinon `isDevAppEnv()` → redirect `/auth/404`       |

Ne pas dupliquer la logique de garde dans les views.

Démo : `createDemoGuard` (`src/app/guards/demo-guard.ts`) mène un lien `/app/…` à la même page de la démo. L'entrée d'historique n'est remplacée que si l'adresse est déjà `/app/…` (ouverture, retour, avance) ; sinon le retour arrière sauterait des pages.

## Menu selon la largeur

Points de rupture : `src/layouts/shell/composables/useBreakpoint.ts`, alignés avec les media queries de la coquille.

| Largeur      | Menu                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| ≥ 960 px     | Colonne déployée ou rail d'icônes, choix gardé sur l'appareil ; la page s'adapte                       |
| 768 à 959 px | Rail d'icônes ; déployé, il passe **par-dessus** la page. Un choix, Échap ou un clic à côté le referme |
| ≤ 767 px     | Volet, ouvert par l'onglet **Menu** de la barre du bas                                                 |

## Logo

`layouts/full/logo/Logo.vue` : sous `/app` → `/app` ; ailleurs → `/` (ou prop `homeTo`).

## Squelette page publique

```
AnnounceBar → Header → contenu → ContactBar → Footer
```

Wrapper racine : `.front-wraper`.

## Enregistrement

| Action                 | Fichiers                                                              |
| ---------------------- | --------------------------------------------------------------------- |
| Nouvelle page publique | `FrontPagesRoutes.ts` + nav/footer si besoin                          |
| Nouvelle page `/app`   | `AppRoutes.ts` + `sidebarItem.ts` (+ horizontal/headerData si besoin) |

Ne pas casser les URLs françaises existantes (`/fonctionnalites`, `/a-propos`, …).
