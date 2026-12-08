# Accounts — contrat front

> Code : `src/features/accounts/`  
> Statut : active · Relu : 2026-08-23  
> Voir aussi : `features/friends/contract.md`, `features/notifications/contract.md`, `patterns/app-tabs-shell.md`

## Boundaries

| Couche    | Détail                                                                                                                                                               |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route     | `/app/finances/comptes` → `AppComptesPage` (Tabs : Accounts / Invitations)                                                                                           |
| Store     | `useAccountsStore`                                                                                                                                                   |
| API       | `accountsApi` → **`fetchWrapper`**                                                                                                                                   |
| Droits UI | `rights.ts` branché sur `myRole` / `isOwned` / `isPrimary` (archive/restore/delete/primary = owner owned)                                                            |
| Realtime  | Notifs `accountShare*` (dont `accountShareRoleChanged`) + SignalR `accountChanged` + `friendshipChanged` + `tierChanged` (`tierUpdated` → refetch `institutionName`) |
| Dashboard | Module Comptes actif → `/app/finances/comptes`                                                                                                                       |

## HTTP

| Méthode  | Endpoint                                                                                                                    |
| -------- | --------------------------------------------------------------------------------------------------------------------------- |
| GET      | `/api/accounts`, `/api/accounts/{id}`, `/api/accounts/{id}/shares`, `/api/accounts/shares/incoming`                         |
| POST     | `/api/accounts`, `…/primary`, `…/archive`, `…/restore`, `…/shares`, `…/shares/leave`, `…/shares/{id}/accept\|refuse`        |
| PUT      | `/api/accounts/{id}` (état **complet**), `/api/accounts/{id}/shares/{userPublicId}`                                         |
| DELETE   | `/api/accounts/{id}`, `/api/accounts/{id}/shares/{userPublicId}` → **204**                                                  |
| GET/POST | `/api/accounts/{id}/balance-snapshots` — paginé (`page`, `pageSize`, `totalCount`) ; items incluent `createdBy*` (nullable) |
| DELETE   | `/api/accounts/{id}/balance-snapshots/{snapshotId}` → **204**                                                               |

## Relevés — pagination & auteur

- Liste : `{ items, page, pageSize, totalCount }` via `?page=&pageSize=` (défaut 50, max 200).
- L’API expose toujours l’auteur sur chaque relevé (null si inconnu / soft-deleted).
- UI : afficher l’auteur **uniquement** si le compte est partagé (`!isOwned` ou partage accepté côté owner).
- Viewer avec `balance` dans `hiddenFields` : onglet relevés masqué (API → 404).
- `computedBalance` : solde calculé à la date du relevé ; l'écart affiché est `computedBalance − balance` (`snapshotBalanceDiff`), le solde du jour ne sert qu'en repli.
- `snapshotAt` en UTC (`…Z`), pas dans le futur (sélecteur borné à aujourd’hui). Aujourd’hui → `now.toISOString()` ; jour passé → midi UTC (`…T12:00:00.000Z`).

## Champs masqués (viewer)

- `Account.hiddenFields` : `iban` | `accountNumber` | `balance`. Institution **hors** `hiddenFields` : un viewer voit toujours `institutionName`.
- Institution : pointeur optionnel `institutionTierPublicId` vers un tier **du owner**. Afficher `institutionName` (ne pas `GET /api/tiers/{id}` en editor/viewer).
- PUT owner : renvoyer l’id actuel pour le garder ; `null` détache. PUT editor : `institutionTierPublicId: null` (no-op) — jamais un autre GUID.
- Rename de tier : pas d’`accountChanged` ; le store comptes refetch sur SignalR `tierChanged` / `tierUpdated`.
- Delete tier : `400` tant qu’un compte vivant (y compris archivé) l’utilise comme institution.
- `null` **et** listé → afficher « caché » (cadenas) ; `null` hors liste → vraiment vide.
- Invite / update share : `hiddenFields` optionnel (défaut `["iban","accountNumber"]` pour viewer ; ignoré pour editor).
- Changer seulement `hiddenFields` : SignalR `accountChanged` (`visibility`) pour le destinataire — pas d’inbox. Changement de rôle → `accountShareRoleChanged` uniquement.

## Invariants

- Liste = owned + partagés **acceptés** (pas les pending) ; UI sépare `isOwned` / `!isOwned`.
- Compte **primaire** : exactement un parmi les comptes `isOwned` ; promouvoir en démote l’ancien (`POST …/primary` ou create `isPrimary: true`). Pas d’archive ni delete. Le PUT n’envoie pas un bascule `isPrimary` (400 si on tente de retirer le statut sans en promouvoir un autre).
- Archive / restore : owner owned uniquement (editor partagé : non).
- Devise **immuable** après création (UI disabled + PUT renvoie la devise d’origine).
- Delete bloqué avec mouvements → message API + proposition d’archiver.
- Archive / delete bloqué si un objectif d’épargne vivant est lié → 400 + modale pour détacher (`accountPublicId: null`) ou supprimer l’objectif.
- Partage : invite via `listAllFriends()` (pagination complète), exclus déjà présents dans `shares`.
- `onAuthenticatedSession()` (guard) : branche realtime **sans** charger les listes ; `bootstrap(tab)` page charge **l’onglet actif** (TTL + idle prefetch incoming pour le chip).
- Deep-link query : `?tab=Accounts|Invitations`, `?account=`, `?share=` → force l’onglet adapté, désactive temporairement le virtual-scroll, scroll + focus clavier, highlight ~2.8s puis clear. L’URL `tab` est synchronisée au switch.
- Hors scope : payment methods, transactions, foyer Family.
- `snapshotAt` futur : clamp client à maintenant ; sélecteur borné à aujourd’hui (max réactif).

## Fetch / cache

Mémoire process via `createResourceCache` (`src/utils/helpers/resource-cache.ts`).

- `ensure` par défaut (TTL listes **60s**, détail **30s**) ; `force` seulement mutation qui a besoin du serveur, ou realtime (`refreshAll` interne — **pas** de bouton Actualiser sur la page).
- Un `force` n’ajoute pas à un inflight soft : il attend puis refetch (évite listes stale après accept / revoke).
- Orchestration unique : `AppComptesPage` → `bootstrap(tab)` / `openTab(tab)`. Les tabs ne chargent plus au `onMounted`.
- Mutations : patch local (`upsert` / filtre incoming) ; `acceptShare` recharge la liste comptes (le nouvel accès n’est pas dans le payload).
- Après `loadAccounts`, `syncSelectedWithList()` vide la sélection si le compte a disparu (revoke / amitié).
- `accountShareRevoked` / `accountChanged.revoked` (destinataire) : `removeAccountLocal` immédiat via `metadata.accountPublicId` **uniquement si le compte n’est pas owned** ; sync liste en arrière-plan. Owner : invalidate + refetch seulement.
- `accountChanged` (`archived` / `restored`) : patch local `isActive` + refetch liste (pas d’inbox). Filet page : refetch au `visibilitychange`.
- `accountChanged` (`updated`) : co-détenteurs (sauf acteur) après `PUT` compte — invalidate + refetch liste (+ détail si modale ouverte).
- `accountChanged` (`visibility`) : destinataire refetch liste (+ détail si ouvert) quand seuls les `hiddenFields` changent — pas d’inbox. Changement de rôle → `accountShareRoleChanged` uniquement.
- `accountChanged` (`balanceSnapshotCreated` / `balanceSnapshotDeleted`) : co-détenteurs (sauf acteur) invalident le cache relevés + refetch si le compte est ouvert — pas d’inbox.
- Destinataire d’un partage actif : bouton **Quitter** → `POST …/shares/leave` ; owner reçoit `accountShareLeft` (inbox + SignalR) et rafraîchit les shares.
- Relevés : cache mémoire par compte = `{ items, page, pageSize, totalCount }` — close/reopen (TTL OK) restaure aussi la pagination (`hasMore` / Load more).
- Archive / restore UI : **owner owned** uniquement (pas l’editor partagé).

### Budget de requêtes

| Action                          | Requêtes                                            |
| ------------------------------- | --------------------------------------------------- |
| 1ère visite onglet actif        | 1 list (`GET /api/accounts` ou `…/shares/incoming`) |
| Switch onglet frais (TTL OK)    | 0                                                   |
| Open détail avec snapshot liste | 0–1 `GET /api/accounts/{id}` selon TTL 30s          |
| Create / setPrimary / refuse    | 1 mutation, 0 list                                  |
| Idle prefetch onglet inactif    | 1 list (hors tests)                                 |

## Persistence

Mémoire process. `reset()` désabonne les listeners (logout).

## Tests critiques

- `stores/__tests__/accounts-store.test.ts`
- `__tests__/rights.test.ts`
- `__tests__/format.test.ts`
- `__tests__/qa-checklist.test.ts` (checklist QA frontend, API mockée)
- `src/utils/helpers/__tests__/resource-cache.test.ts`
- `src/features/friends/__tests__/list-all.test.ts`
