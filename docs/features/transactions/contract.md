# Transactions — contrat front

> Code : `src/features/transactions/`  
> Statut : active · Relu : 2026-12-27  
> Voir aussi : `features/files/contract.md`, `architecture/realtime.md`, `patterns/app-page-shell.md`

## Boundaries

| Couche   | Détail                                                                                    |
| -------- | ----------------------------------------------------------------------------------------- |
| Route    | `/app/finances/transactions` → `AppTransactionsPage` (Page Shell)                         |
| Nav      | Sidebar **Finances** → **Transactions**                                                   |
| Store    | `useTransactionsStore` (state · crud · realtime · lifecycle)                              |
| API      | `transactionsApi` via **`fetchWrapper`**                                                  |
| Droits   | Lecture viewer+ ; écriture editor+ sur **tous** les comptes touchés, comptes **actifs**   |
| Realtime | Hub `accountChanged` : `transactionCreated` / `transactionUpdated` / `transactionDeleted` |

Identifiant UI = `publicId` (GUID). Jamais d’id SQL, jamais de `sha256Hash` comme clé d’écran.

## HTTP

Auth : Bearer JWT **ou** cookie `spendup_access`. JSON camelCase, enveloppe `{ success, message, result }` — **sauf** `DELETE` (`204` vide).

| Méthode | Endpoint                                              | Rôle    | Notes                                                                                                                         |
| ------- | ----------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| GET     | `/api/transactions`                                   | viewer+ | Liste paginée. `files[]` hydraté (éventuellement `[]`)                                                                        |
| GET     | `/api/transactions/{txPublicId}`                      | viewer+ | Détail. `files[]` toujours présent                                                                                            |
| POST    | `/api/transactions`                                   | editor+ | Création. `filePublicIds?: string[]` optionnel (PDF **déjà** uploadés)                                                        |
| `PUT`   | `/api/transactions/{txPublicId}`                      | editor+ | Libellé / montant / dates / PM / catégorie / **tags** / tier / récurrence / **objectif d’épargne**. **Ne touche pas** `files` |
| DELETE  | `/api/transactions/{txPublicId}`                      | editor+ | `204`. Les liens PJ disparaissent, les PDF **restent**                                                                        |
| POST    | `/api/transactions/{txPublicId}/files`                | editor+ | Body `{ filePublicId }`. `200` + TX à jour                                                                                    |
| DELETE  | `/api/transactions/{txPublicId}/files/{filePublicId}` | editor+ | Détache, `204`. Le PDF reste dans Fichiers                                                                                    |

Filtres liste : `accountPublicId`, `categoryPublicId`, `tagPublicId`, `tierPublicId`, `recurringExpensePublicId`, `recurringIncomePublicId`, `assetPublicId`, `type`, `from`, `to`, `search`, `minAmount`, `maxAmount`, `paymentMethodPublicId`, `budgetPublicId` + `budgetScope` (`in` | `out`), `savingsGoalPublicId`, `sort`, `page`, `pageSize` (défaut 50, max 200). Tous filtrés par le serveur avant la pagination (C-F4, 2026-12-04) : la liste ne charge plus jusqu'à 31 pages pour filtrer en mémoire, et `totalCount` est exact. Ils font partie de la clé de cache du store (`listCacheKey`) ; la liste garde le filtre local pour retirer aussitôt une ligne modifiée (ex. ajoutée au budget). Démo : `listTransactions` de `features/demo/handle.ts`.

`source` : `manuelle` (saisie), `recurrence` (due confirmée) ou `import` (commit d’un relevé, voir `features/imports/contract.md`). Ne **pas** envoyer `source` au POST TX. Sur une TX récurrente : `recurringExpensePublicId` / `recurringIncomePublicId` / `duePublicId`.

Lien à une récurrence : `recurringExpensePublicId` **ou** `recurringIncomePublicId` au POST et au PUT. L’API règle l’échéance ouverte la plus proche de la date. `PUT` = état complet : `null` délie et rouvre l’échéance, donc toujours renvoyer le lien connu, aussi pour un virement qui règle un virement permanent. La réponse rend le lien.

`PUT` : ne **pas** renvoyer `files` / `filePublicIds`. Pas de multipart sur `POST /api/transactions`.

## Justificatifs PDF

Flux : **uploader** via `/api/files` → **lier** le `publicId` à la TX → **ouvrir** via `GET /api/files/{publicId}/content` (auth obligatoire, blob URL, pas d’iframe sans token).

| Règle                  | Détail                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| Max                    | **5** fichiers par TX (UI désactive « Ajouter »)                                                    |
| Mime / taille          | PDF only, **10 Mo** / fichier — validation UI avant upload                                          |
| Propriété              | Attacher = posséder le PDF (`POST /api/files` avec **ton** compte)                                  |
| Viewer                 | Peut lire `files[]` et ouvrir le contenu d’une TX liée ; attacher → **404** (pas 403)               |
| Compte archivé         | Lecture OK ; attache / détache 400                                                                  |
| Détacher               | ≠ supprimer le PDF. Re-lier possible. Delete TX : liens tombent, PDF restent                        |
| Quota                  | `GET /api/files/usage` après upload. Ne pas sommer `sizeBytes`                                      |
| Bibliothèque vs pièces | `GET /api/files` = PDFs **du user**. Pièces d’une TX = `transaction.files` (y compris co-détenteur) |

`TransactionFile` : `{ publicId, nameOriginal, sizeBytes, mimeType }`.

Erreurs 400 typiques (lire `message`) : `Fichier déjà lié.` · `Une transaction accepte au plus 5 fichiers.` · `Quota de stockage dépassé.` · PDF invalide / trop gros.

Delete Fichiers d’un PDF encore lié → 400 « Impossible de supprimer un fichier lié à des transactions. Déliez-le d'abord. »

## Invariants

- Types : `depense` \| `revenu` \| `transfert`. Type et comptes **immuables** après création.
- Transfert : deux comptes actifs, editor+, de même devise ou non. Chacun garde sa part quand plus personne ne tient les deux comptes (compte rendu par le foyer, foyer quitté ou dissous, compte effacé) : le transfert n’a plus qu’une jambe, l’écran dit « Autre compte » à la place de l’autre et la modification garde cette jambe seule. Une part **reçue** suit les règles du compte crédité : catégories et tiers du foyer sur un compte commun (`sourceAccountId`, `TransactionFormModal.vue`).
- **Transfert entre devises** (lot 1, 1.1) : `amount` = montant **débité**, frais compris ; `counterpartyAmount` (montant reçu) obligatoire, `feeAmount` facultatif ; refusés par l'API partout ailleurs. Réponse : `exchange` (`{ counterpartyAmount, counterpartyCurrency, feeAmount, rate }`), montants `null` si un solde est masqué. Le formulaire propose le montant reçu au cours du jour de l'opération (`useExchangeRate`, source citée) et ne le remplit que sur demande ; il affiche le taux obtenu. Les frais comptent comme une dépense sans catégorie.
- **Période verrouillée** (lot 1, 1.3) : créer, supprimer, ou changer la date ou le montant dans une période pointée et verrouillée → `409 PERIOD_LOCKED`. L'écran demande confirmation (`usePeriodUnlock` + `PeriodUnlockModal`), puis renvoie la même écriture avec `unlockPeriod: true` (`?unlockPeriod=true` pour DELETE). Ce refus n'est pas rangé dans `store.error`.
- `movements[].pointed` : opération vue sur un relevé de la banque ; mention « Pointée » sur la ligne, dans la vue d'un compte.
- `categoryPublicId` / `tierPublicId` personnels (PUT `null` = détacher). Sur un compte partagé, un co-détenteur peut voir `null`.
- `tagPublicIds: string[]` (jamais `null`) : tes tags seulement, max 10. PUT état complet : omettre ou `[]` détache **tes** tags (ceux d’un co-détenteur restent). Filtre `?tagPublicId=` (un seul, du caller). Voir `features/tags/contract.md`.
- `savingsGoalPublicId` optionnel (POST / PUT). PUT état complet : omettre = `null` = détacher l’objectif. Renvoyé au propriétaire de l’objectif, ou à chaque membre pour un objectif du foyer (idem `assetPublicId`) : le formulaire le renvoie tel quel. 400 si l’objectif n’a pas de compte, devise différente, ou aucun mouvement sur ce compte.
- Montant masqué (`null`) → placeholder `—`, jamais `0`.
- 404 → message neutre + retrait local. Viewer qui tente une écriture côté store → 403 UI (l’API attache répond 404).
- `onAuthenticatedSession()` : branche realtime **sans** charger la liste.
- Virement interne (lot 1b) : `internalTransferPublicId` = autre jambe reliée (une dépense et un revenu de même montant sur deux comptes du titulaire). Une jambe reliée n'est ni une dépense ni un revenu : hors budgets (`isTransactionCountedInBudget`) et hors « Mon mois ». Routes `GET|POST|DELETE /api/transactions/{id}/internal-transfer` et `POST /api/transactions/internal-transfers/detect` (`{ linked }`) ; section « Virement interne » de la fiche (`TransactionInternalTransfer.vue`), bouton « Repérer les virements internes » de la liste. Démo : `features/demo/flows.ts`.
- Remboursement relié : sa part reliée n'est pas un revenu ; elle réduit la dépense de la catégorie de la facture le jour où il arrive (API et démo).
- Ventilation (lot 3b) : `splits[]` = parts **du lecteur**, ou celles du foyer sur un compte commun (`categoryPublicId`, `amount`, `note`), d'une dépense, 2 à 10, somme = montant ; `categoryPublicId` est alors la plus grosse part. `PUT /api/transactions/{id}/split` (`{ parts }`) et `DELETE …/split` renvoient `{ publicId, categoryPublicId, splits }` ; le store (`setTransactionSplit`) met le cache à jour. Section « Ventilation » de la fiche (`TransactionSplit.vue`, logique dans `split.ts`) ; la liste affiche « Catégorie +n ». Un autre montant ou une autre catégorie au PUT retire la ventilation (API). Budgets : une part suffit pour compter (`isTransactionCountedInBudget`), pas de « retirer de l'enveloppe » sur une dépense ventilée. Démo : routes refusées (« Disponible avec un compte »).
- Supprimer une transaction ou retirer sa ventilation s’annule pendant quelques secondes (`features/undo/contract.md`) ; la liste, les soldes et les budgets sont relus après l’annulation.

## UI

- Modale `AppModalTabs` : **Opération** (type, comptes, libellé, montant, dates) · **Classification** (moyen de paiement, catégorie, **tags**, contrepartie) · **Justificatifs** (PDF). Erreur de champ → focus de l’onglet concerné. Catégorie / moyen de paiement / contrepartie / tags : recherche + création rapide depuis le sélecteur.
- Liste : trombone + compteur si `files.length > 0`. Recherche client inclut `files[].nameOriginal`.
- Modale create : upload / picker → `publicId` en local → `POST` avec `filePublicIds`.
- Modale edit : attache / détache immédiat ; PUT du formulaire **sans** les pièces.
- Aperçu : `FilePreview` (blob authentifié), pas d’URL publique.

## Realtime

`accountChanged` :

- create TX (y compris pièces à la création) → `transactionCreated`
- attache / détache → `transactionUpdated` → refetch liste / détail pour rafraîchir `files`
- ventilation, nature fiscale, règles appliquées, virement interne ou remboursement relié ou défait → `transactionUpdated`, une fois par compte
- delete TX → `transactionDeleted`
- commit / revert d’un import → **un seul** `transactionsImported` / `transactionsReverted` par compte (autres co-détenteurs ; l’acteur le rejoue localement)
- pointage ou verrou d’une période → `reconciliationUpdated` → listes invalidées (mention « Pointée »)

## Tests critiques

- `__tests__/payload.test.ts` — PUT sans `files` / `filePublicIds`
- `__tests__/format.test.ts` — `files[]`, dédup max 5
- `stores/__tests__/transactions-store.test.ts` — create + attach / detach
- `__tests__/exchange-form.test.ts` — transfert entre devises, cours proposé, période verrouillée
- `__tests__/transaction-row-display.test.ts` — montants d’un change, mention « Pointée »
