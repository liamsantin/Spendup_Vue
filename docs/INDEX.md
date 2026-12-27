# Documentation Spend.Up (Vue)

> Public : développeur expérimenté (Vue 3 / TS / Pinia).  
> Entrée unique — pas de README dans les sous-dossiers.  
> Relu : 2026-12-25

## Carte

| Besoin                                     | Dossier                                                                                                          |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Modèle mental, frontières, HTTP, realtime  | [`architecture/`](architecture/layers.md)                                                                        |
| Normes obligatoires (naming, Pinia, SCSS…) | [`conventions/`](conventions/before-implementing.md)                                                             |
| Shells UI réutilisables                    | [`patterns/`](patterns/app-tabs-shell.md)                                                                        |
| Contrat d’un domaine métier                | [`features/<domaine>/contract.md`](features/auth/contract.md)                                                    |
| Composants shared                          | [`components/`](components/catalog.md)                                                                           |
| Inventaire (routes, stores, env, licences) | [`reference/`](reference/tree.md)                                                                                |
| Checklists opérationnelles                 | [`runbooks/`](runbooks/add-app-feature.md)                                                                       |
| Décisions figées                           | [`adr/`](adr/0000-template.md)                                                                                   |
| Composants maison (origine, règles)        | [`components/composants-maison.md`](components/composants-maison.md) · [ADR 0005](adr/0005-composants-maison.md) |
| Déploiement web (`npm run deploy` → SFTP)  | [`runbooks/deploy-web.md`](runbooks/deploy-web.md)                                                               |
| Tests de bout en bout (Playwright, démo)   | [`runbooks/e2e-tests.md`](runbooks/e2e-tests.md)                                                                 |
| Banc visuel (rendu au pixel près)          | [`runbooks/visual-bench.md`](runbooks/visual-bench.md)                                                           |
| Desktop Tauri                              | [`runbooks/tauri-desktop.md`](runbooks/tauri-desktop.md) · [ADR 0004](adr/0004-tauri-desktop.md)                 |
| Mode d'emploi pour les utilisateurs        | [`guide-utilisateur/mode-d-emploi.md`](guide-utilisateur/mode-d-emploi.md)                                       |

## Features documentées

| Domaine         | Contrat                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------- |
| Auth            | [`features/auth/contract.md`](features/auth/contract.md)                                 |
| Notifications   | [`features/notifications/contract.md`](features/notifications/contract.md)               |
| Friends         | [`features/friends/contract.md`](features/friends/contract.md)                           |
| Foyer           | [`features/family/contract.md`](features/family/contract.md)                             |
| Accounts        | [`features/accounts/contract.md`](features/accounts/contract.md)                         |
| Categories      | [`features/categories/contract.md`](features/categories/contract.md)                     |
| Tiers           | [`features/tiers/contract.md`](features/tiers/contract.md)                               |
| Tags            | [`features/tags/contract.md`](features/tags/contract.md)                                 |
| Règles          | [`features/categorization-rules/contract.md`](features/categorization-rules/contract.md) |
| Files           | [`features/files/contract.md`](features/files/contract.md)                               |
| Transactions    | [`features/transactions/contract.md`](features/transactions/contract.md)                 |
| Imports         | [`features/imports/contract.md`](features/imports/contract.md)                           |
| Import données  | [`features/data-imports/contract.md`](features/data-imports/contract.md)                 |
| Accueil guidé   | [`features/onboarding/contract.md`](features/onboarding/contract.md)                     |
| Glossaire, aide | [`features/glossary/contract.md`](features/glossary/contract.md)                         |
| Recherche       | [`features/search/contract.md`](features/search/contract.md)                             |
| Annuler         | [`features/undo/contract.md`](features/undo/contract.md)                                 |
| Subscription    | [`features/subscription/contract.md`](features/subscription/contract.md)                 |
| User settings   | [`features/user-settings/contract.md`](features/user-settings/contract.md)               |
| Vault (Coffre)  | [`features/vault/contract.md`](features/vault/contract.md)                               |
| Countries       | [`features/countries/contract.md`](features/countries/contract.md)                       |
| Dashboard       | [`features/dashboard/contract.md`](features/dashboard/contract.md)                       |
| Savings goals   | [`features/savings-goals/contract.md`](features/savings-goals/contract.md)               |
| Assets          | [`features/assets/contract.md`](features/assets/contract.md)                             |
| Real estate     | [`features/real-estate/contract.md`](features/real-estate/contract.md)                   |
| Investments     | [`features/investments/contract.md`](features/investments/contract.md)                   |
| Contracts       | [`features/contracts/contract.md`](features/contracts/contract.md)                       |
| Liabilities     | [`features/liabilities/contract.md`](features/liabilities/contract.md)                   |
| Personal loans  | [`features/personal-loans/contract.md`](features/personal-loans/contract.md)             |
| Exchanges       | [`features/exchanges/contract.md`](features/exchanges/contract.md)                       |
| Exchange rates  | [`features/exchange-rates/contract.md`](features/exchange-rates/contract.md)             |
| Shared debts    | [`features/shared-debts/contract.md`](features/shared-debts/contract.md)                 |
| Net worth       | [`features/net-worth/contract.md`](features/net-worth/contract.md)                       |
| Legacy          | [`features/legacy/contract.md`](features/legacy/contract.md)                             |
| Projections     | [`features/projections/contract.md`](features/projections/contract.md)                   |

## Règles d’évolution

1. Top-level figé : `architecture`, `conventions`, `patterns`, `features`, `components`, `reference`, `runbooks`, `adr`.
2. Pas de `README.md` sous `docs/**` — uniquement cet `INDEX.md`.
3. Nouvelle feature `src/features/X` → `docs/features/X/contract.md` dans le même PR.
4. Feature absente du code → pas de dossier docs.
5. Inventaire ≠ règles ≠ contrats : pas de duplication ; croiser par liens.
6. Choix irréversible → ADR numéroté.

## Bootstrap repo

Voir le `README.md` racine (`npm run dev`, env, scripts). Validation : `npm run validate`.
