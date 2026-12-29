# Échanges — contrat front

> Code : `src/features/exchanges/`  
> Statut : active (roadmap Échanges, phase 2) · Relu : 2026-12-11 (phase 8)  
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

Entrée : `kind` (`file`, `tier`, `categoryTemplate`, `budgetTemplate`, `importTemplate`, `categorizationRules`, `recurringExpense`, `expenseShare`, `savingsGoal`, `tags`, `toolResult`, `contract`, `debtReminder`, `repaymentDeclared`, `repaymentContested`), `status`, `direction` (`sent` / `received`), `debt` (instantané), un champ d’instantané par nature (`importTemplate`, `categorizationRules`, `recurringExpense`, `expenseShare`, `savingsGoal`, `tags`, `toolResult`, `contract`…), `ack`, `canAck`, `erasesAt`. Texte : clé `exchanges.entry.<kind>.<direction>`.

Phase 8 (2026-12-11) :

- Envoi (`POST /api/exchanges`) : un identifiant par nature (`importTemplatePublicId`, `categorizationRulePublicIds` ≤ 20, `recurringExpensePublicId`, `transactionPublicId` + `shareAmount` + `dueDate`, `savingsGoalPublicId`, `tagPublicIds` ≤ 50, `contractPublicId`) ou `toolResult` (`tool`, `title`, `params`, `results`, 16 lignes au plus).
- Part d’une dépense (`shareAmount`) : saisie lue strictement, séparateur de milliers accepté (« 1'250.50 ») ; un texte qui n’est pas un montant bloque l’envoi.
- Fichier : `filePublicId` + `fileName`, le nom lisible (déchiffré par le navigateur). Le serveur le reprend quand le nom enregistré est chiffré par le Coffre, et refuse un nom chiffré sans lui ; Coffre fermé, un fichier au nom chiffré n’est pas proposé.
- Acceptation : une charge récurrente exige `accountPublicId` (compte personnel) et accepte `startDate` → `ExchangeRecurringAcceptModal`. Les autres natures s’acceptent sans choix.
- `toolResult` : statut `sent`, rien à accepter, accusé possible ; bouton `ExchangeToolShareButton` sur les intérêts composés, le simulateur de remboursement et le comparateur LAMal (montants en clair, le masquage ne vaut que pour l’écran).
- Contrat : pas d’envoi tant que le module Contrats n’existe pas.

## Démo

`src/features/demo/exchanges.ts` : fil de Marc (`FRDMARC`) avec la déclaration de 20 CHF de `SHDMARC` et un résultat d’intérêts composés (`EXCMARCTOOL`) ; Chloé propose une dépense à partager (`EXCCHLOSHARE`) et sa charge Netflix (`EXCCHLONETFLIX`) ; rappel, déclaration et contestation de `wealth.ts` écrivent une entrée. Tests : `src/features/demo/__tests__/exchanges.test.ts`.
