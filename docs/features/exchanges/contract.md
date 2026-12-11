# Échanges — contrat front

> Code : `src/features/exchanges/`  
> Statut : active (roadmap Échanges, phase 2) · Relu : 2026-12-11  
> Voir aussi : `features/friends/contract.md`, `features/shared-debts/contract.md`, `features/notifications/contract.md`, `features/user-settings/contract.md`

## Boundaries

| Couche   | Détail                                                                                                                                                                                                                                                                                                                                       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route    | `/app/echanges/:publicId?` (`AppExchanges`, page `AppExchangesPage`, onglet Réseau › Échanges) ; `/app/friends/:publicId` redirige vers `/app/echanges/:publicId`                                                                                                                                                                            |
| Entrées  | Sidebar, clic sur une ligne d’ami (`exchangeConversationPath`), notification d’échange ; pastille `badgeFor(userPublicId)` sur la ligne d’ami et la conversation                                                                                                                                                                             |
| UI       | Messagerie : `ExchangeConversationList` (amis + foyer via `loadExchangeContacts`, en attente d’abord, recherche) + `ExchangeChatView` = `ExchangePersonHeader` + bulles `ExchangeEntryItem` par jour (`exchangeEntriesByDay`, plus ancien en haut) + barre d’envoi (`ExchangeSendModal`, `initialKind`). Petit écran : une colonne à la fois |
| Store    | `useExchangesStore` : `openThread`, `loadMore`, `ack`, `fetchSummary`, `closeThread`, `reset` (appelé au logout)                                                                                                                                                                                                                             |
| API      | `exchangesApi` via **`fetchWrapper`**                                                                                                                                                                                                                                                                                                        |
| Droits   | Seule la paire lit son fil (404 sinon → `notFound`). `canAck` faux si la paire est tombée : fil en lecture seule jusqu’à la purge (30 jours).                                                                                                                                                                                                |
| Realtime | `exchangeChanged` (`exchangeCreated`, `exchangeAcked`, `exchangesCleared`) et `sharedDebtChanged` rechargent le fil ouvert et les pastilles                                                                                                                                                                                                  |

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
