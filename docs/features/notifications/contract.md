# Notifications — contrat front

> Code : `src/features/notifications/`  
> Statut : active · Relu : 2026-08-18  
> Voir aussi : `architecture/realtime.md`, `architecture/http.md`, `patterns/app-page-shell.md`

## Boundaries

| Couche | Détail                                                         |
| ------ | -------------------------------------------------------------- |
| Route  | `/app/notifications` → `AppNotificationsPage` (App Page Shell) |
| Store  | `useNotificationsStore` — inbox, badge, hub, chips             |
| API    | `notificationsApi` via **`fetchWrapper`** uniquement           |
| Hub    | `hub.ts` — **non exporté** ; propriétaire unique du SignalR    |
| UI     | `InboxTab`, `FriendLiveChips` (+ dropdown header / sidebars)   |

Exports publics : voir `index.ts` (`notificationsApi`, store, normalize/link/chip helpers, composants).

## HTTP

| Méthode | Endpoint                                      |
| ------- | --------------------------------------------- |
| GET     | `/api/notifications?page&pageSize&unreadOnly` |
| GET     | `/api/notifications/unread-count`             |
| POST    | `/api/notifications/{id}/read`                |
| POST    | `/api/notifications/read-all`                 |
| DELETE  | `/api/notifications`                          |

Réponses list/read : passer par `normalize*` (metadata JSON string → objet).

## Realtime

Hub `{apiBase}/hubs/realtime` — détails `architecture/realtime.md`.

| Event                     | Effet                                             |
| ------------------------- | ------------------------------------------------- |
| `notificationReceived`    | upsert inbox / badge / chips                      |
| `friendshipChanged`       | listeners only — **pas** de badge                 |
| `accountChanged`          | fan-out stores comptes / PM / transactions        |
| `categoryChanged`         | fan-out store catégories (acteur inclus)          |
| `tagChanged`              | fan-out store tags (acteur inclus)                |
| `recurringExpenseChanged` | fan-out store récurrences (acteur inclus)         |
| `recurringIncomeChanged`  | fan-out store récurrences (acteur inclus)         |
| `budgetChanged`           | fan-out store budgets (acteur inclus)             |
| `savingsGoalChanged`      | fan-out store objectifs d’épargne (acteur inclus) |
| `importChanged`           | fan-out store imports (créateur, acteur inclus)   |
| `importTemplateChanged`   | fan-out store imports (modèles, acteur inclus)    |
| `inboxCleared`            | reset liste                                       |
| `sessionEnded`            | `forceReLogin` (all devices ou device match)      |

## Invariants

- Types inbox produit (amis) : `friendRequest`, `friendAccepted` ; anciens types friend encore deep-linkables.
- Types inbox produit (comptes) : `accountShareInvite`, `accountShareAccepted`, `accountShareRefused`, `accountShareRevoked`, `accountShareLeft`, `accountShareRoleChanged`.
- Types inbox produit (budgets) : `budgetAlert`.
- Types inbox du lot 3e : `recurringPriceIncrease` (échéance réglée plus cher que prévu, lien vers la fiche de la charge) et `paymentMethodExpiring` (carte qui expire dans les 30 jours, lien vers l'onglet Moyens de paiement du compte) ; chip et notification OS coupés par `pushFinancialAlerts`.
- Types inbox produit (objectifs) : `savingsGoalReached` (`pushFinancialAlerts`, `link` `/savings-goals/{id}`).
- Chips live : `friendRequest`, `friendAccepted`, `accountShareInvite`.
- Inbox transactionnelle : la ligne est écrite même si `pushNotifications` est off — seul le push SignalR est filtré. Incoming shares / inbox REST restent la source de vérité pour les invitations en attente.
- Prefs push (`pushNotifications` + sous-flags) :
    - **Web** : gate les **chips live** uniquement — **pas** inbox, badge, ni refresh friends / comptes.
    - **Tauri** (`isTauri`) : gate aussi les **notifications OS** natives (`plugin-notification`) sur `notificationReceived`.
    - Sous-flags : `pushFriendRequest` (amis), `pushFinancialAlerts` (partage de comptes, alertes budget, objectif atteint), `pushSecurityAlerts` (sécu).
- Hub toujours up pour `sessionEnded`.
- Upsert par `id` ; prepend sur insert realtime.
- Deep-links : `/security*` → `/app/comptes` ; friend → `/app/friends?tab=&friendship=` ; comptes → `/app/finances/comptes?tab=&share=` ; budgets → `/app/planning/budgets/{id}` ; objectifs → `/app/planning/objectifs/{id}`.
- Clic notif OS (Tauri) → navigation via `resolveNotificationLink`.

## Bootstrap

`auth-guard` → `onAuthenticatedSession()` après session valide.  
`reset()` au logout : clear state + stop hub.

## Tests critiques

- `stores/__tests__/notifications-store.test.ts`
- `__tests__/link.test.ts`
