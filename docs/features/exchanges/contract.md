# Échanges — contrat front

> Code : `src/features/exchanges/`  
> Statut : active (roadmap Échanges, phase 2) · Relu : 2026-12-10  
> Voir aussi : `features/friends/contract.md`, `features/shared-debts/contract.md`, `features/notifications/contract.md`, `features/user-settings/contract.md`

## Boundaries

| Couche   | Détail                                                                                                                                        |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Route    | `/app/friends/:publicId` (`AppFriendDetail`, page `AppFriendDetailPage`) ; retour via `returnTo`, sinon `/app/friends?tab=Friends`            |
| Entrées  | Clic (ou Entrée) sur une ligne d’ami, item de menu « Échanges » ; pastille `badgeFor(userPublicId)` sur la ligne                              |
| UI       | `ExchangeThreadView` = `ExchangePersonHeader` (lien, solde des dettes ouvertes, partages, lecture seule) + liste `ExchangeEntryItem`          |
| Store    | `useExchangesStore` : `openThread`, `loadMore`, `ack`, `fetchSummary`, `closeThread`, `reset` (appelé au logout)                              |
| API      | `exchangesApi` via **`fetchWrapper`**                                                                                                         |
| Droits   | Seule la paire lit son fil (404 sinon → `notFound`). `canAck` faux si la paire est tombée : fil en lecture seule jusqu’à la purge (30 jours). |
| Realtime | `exchangeChanged` (`exchangeCreated`, `exchangeAcked`, `exchangesCleared`) et `sharedDebtChanged` rechargent le fil ouvert et les pastilles   |

## HTTP

| Méthode | Route                                  | Résultat                                                                                                   |
| ------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET     | `/api/exchanges?with=&page=&pageSize=` | `{ person, openDebtBalance, openDebtCount, shareCount, retentionDays, items, page, pageSize, totalCount }` |
| GET     | `/api/exchanges/pending`               | `{ items }` (vide avant la phase 3)                                                                        |
| GET     | `/api/exchanges/summary`               | `{ items: [{ userPublicId, pendingCount, repaymentsToConfirm }] }`                                         |
| PUT     | `/api/exchanges/{publicId}/ack`        | `{ ack: received \| thanks \| onIt \| null }` → entrée                                                     |

Entrée : `kind` (`file`, `tier`, `categoryTemplate`, `budgetTemplate`, `debtReminder`, `repaymentDeclared`, `repaymentContested`), `status`, `direction` (`sent` / `received`), `debt` (instantané), `ack`, `canAck`, `erasesAt`. Texte : clé `exchanges.entry.<kind>.<direction>`.

## Démo

`src/features/demo/exchanges.ts` : fil de Marc (`FRDMARC`) avec la déclaration de 20 CHF de `SHDMARC` ; rappel, déclaration et contestation de `wealth.ts` écrivent une entrée. Tests : `src/features/demo/__tests__/exchanges.test.ts`.
