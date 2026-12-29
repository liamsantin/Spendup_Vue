# Inventaire — routes

> Source : `src/router/*` · Relu : 2026-08-13

## Public (`BlankLayout`)

> Absentes sous **Tauri** (`isTauri`) : `/` redirige vers `/auth/login`. Landings web uniquement.

| Route                        | Vue                                        |
| ---------------------------- | ------------------------------------------ |
| `/`                          | `PublicHomePage`                           |
| `/fonctionnalites`           | `FeaturesPage`                             |
| `/a-propos`                  | `AboutPage`                                |
| `/telechargements`           | `DownloadPage` (application Windows)       |
| `/download`                  | redirection vers `/telechargements`        |
| `/tarifs`                    | `PricingPage` (si `VITE_PRICING_PAGE`)     |
| `/conditions-utilisation`    | `TermsOfUsePage`                           |
| `/protection-des-donnees`    | `DataProtectionPage`                       |
| `/politique-confidentialite` | redirection vers `/protection-des-donnees` |
| `/components`                | showcase — `devOnly`                       |

## Auth

| Route                             | Notes                                                                       |
| --------------------------------- | --------------------------------------------------------------------------- |
| `/auth/login`                     | + notice sessionStorage                                                     |
| `/auth/register`                  | → confirm-email                                                             |
| `/auth/forgot-password`           | `?token=` / `#token=` → reset ; « J’ai déjà reçu un code » → saisie du code |
| `/auth/reset-password`            | alias forgot                                                                |
| `/auth/two-step`                  | 2FA challenge                                                               |
| `/auth/confirm-email`             |                                                                             |
| `/auth/confirm-email-change`      |                                                                             |
| `/auth/404` · `/auth/maintenance` |                                                                             |

## Application (`FullLayout`, `requiresAuth`)

| Route                                          | Feature                                        |
| ---------------------------------------------- | ---------------------------------------------- |
| `/app`                                         | dashboard                                      |
| `/app/bienvenue`                               | onboarding (`?etape=`)                         |
| `/app/aide`                                    | glossary (accueil, raccourcis, `?terme=`)      |
| `/app/parametres/compte`                       | user-settings (profil)                         |
| `/app/parametres/preferences`                  | user-settings (région, thème, dashboard)       |
| `/app/parametres/notifications`                | user-settings (alertes)                        |
| `/app/parametres/confidentialite`              | user-settings (visibilité, demandes d’amis)    |
| `/app/parametres/securite`                     | user-settings (2FA, appareils)                 |
| `/app/parametres/abonnement`                   | subscription (Page Shell, API mockée)          |
| `/app/calendrier`                              | calendar (maquette, données de test)           |
| `/app/comptes`                                 | redirect → pages paramètres (`?tab=`)          |
| `/app/finances/comptes`                        | accounts (Tabs Shell : Accounts / Invitations) |
| `/app/finances/transactions`                   | transactions                                   |
| `/app/finances/banques`                        | banks                                          |
| `/app/finances/moyens-de-paiement`             | payment-methods                                |
| `/app/finances/imports`                        | imports (historique)                           |
| `/app/finances/imports/modeles`                | imports (modèles)                              |
| `/app/finances/imports/donnees`                | data-imports (historique, fichiers à remplir)  |
| `/app/finances/imports/donnees/nouveau`        | data-imports (assistant)                       |
| `/app/finances/imports/:publicId`              | imports (mapping / revue / résultat)           |
| `/app/gestion/files`                           | files (PDF)                                    |
| `/app/gestion/files/:publicId?`                | files (aperçu)                                 |
| `/app/gestion/categories`                      | categories                                     |
| `/app/gestion/tiers`                           | tiers (contreparties)                          |
| `/app/gestion/tags`                            | tags                                           |
| `/app/notifications`                           | notifications (Page Shell)                     |
| `/app/friends`                                 | friends (Tabs Shell)                           |
| `/app/planning/budgets/:publicId?`             | budgets                                        |
| `/app/planning/objectifs/:publicId?`           | savings-goals                                  |
| `/app/planning/dossier-proches`                | legacy (dossier chiffré, ouvert en démo)       |
| `/app/patrimoine`                              | net-worth (vue d’ensemble, snapshots)          |
| `/app/patrimoine/actifs/:publicId?`            | assets (véhicules, crypto, objets, épargne…)   |
| `/app/patrimoine/immobilier/:publicId?`        | real-estate (liste des biens, fiche)           |
| `/app/patrimoine/placements/:accountPublicId?` | investments (positions, opérations)            |
| `/app/patrimoine/dettes/:publicId?`            | liabilities (onglet Passifs de la page Dettes) |
| `/app/patrimoine/dettes/prets/:publicId?`      | personal-loans (onglet Prêts)                  |
| `/app/patrimoine/dettes/amis/:publicId?`       | shared-debts (onglet Entre amis)               |
| `/app/applications`                            | redirect → `/app/parametres/compte`            |

Adresse inconnue sous `/app` → `AppNotFoundPage` (menu gardé). Catch-all → `Error`.
