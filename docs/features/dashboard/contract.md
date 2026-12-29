# Dashboard — contrat front

> Code : `src/features/dashboard/`  
> Statut : active · Relu : 2026-12-25

## Boundaries

| Élément    | Détail                                                                     |
| ---------- | -------------------------------------------------------------------------- |
| Route      | `/app` → `AppDashboardView` → `DashboardContent`                           |
| API        | **aucune** — agrège les stores déjà live                                   |
| Composable | `useDashboardOverview` (données) · `useDashboardModules` (raccourcis live) |

## Données

Lecture seule : comptes, transactions, fichiers (`usage`), amis, notifications, catégories, tiers, moyens de paiement, budgets, objectifs d’épargne.

- « Solde visible » : somme des comptes **possédés actifs**, hors `hiddenFields.balance`, dans la devise principale (`pickPrimaryCurrency`) ; les autres devises y sont converties au cours du jour (`useConvertedTotal`), cours et source cités dessous. Respecte `showBalanceOnDashboard` et `hideSensitiveAmounts`.
- Transactions récentes : 6 premières de la liste store (pageSize par défaut — ne pas charger une page de 6, ça polluerait le cache).
- Quota fichiers : `GET /api/files/usage`, jamais la somme de `GET /api/files`.

## Invariants

- Raccourcis de la colonne droite = modules **live** (dont `budgets` et `goals`).
- Carte budgets et page Budgets : le total du mois compte le montant disponible (`availableAmount`, report compris) et n’additionne pas un budget dont la catégorie parente a déjà un budget mensuel dans la même somme (`selectMonthBudgets`).
- `defaultDashboardView` reste dans **user-settings** : `overview` (ordre par défaut), `budget` (carte budgets dans la colonne principale), `transactions` (transactions récentes en tête de la colonne principale).
- Masquage `hideSensitiveAmounts` centralisé dans `formatAccountBalance` / `formatAmountNumber` / `splitAmountParts` (`features/accounts/format.ts`) : toutes les pages qui passent par ces formats sont masquées (`••••`).
- « Aujourd’hui » (mois en cours, échéances, carte calendrier) calculé dans le fuseau des réglages (`todayInTimeZone` / `useTodayYmd`).
- Mois financier (`financialMonthStartDay`, S) : chiffres du mois (`useDashboardMonth` / `monthToDateRanges`), carte « Reste à dépenser » et page Mois (`useFinancialMonth`) suivent `financial-month.ts`. `insightsApi.month` reçoit le mois financier (`YYYY-MM` = mois du jour S) et un `to` dans la période (sinon 400 de l'API). Période précédente : même nombre de jours depuis son début, bornée à sa fin. Avec S ≠ 1, libellés de période (« 25 nov. – 24 déc. », clés `dashboard.financialMonth.*`) ; S = 1 : mois civil, comportement et textes inchangés. Les prévisions annuelles restent en mois civils.
- Autres devises (lot 1, 1.1) : l'API convertit chaque opération au cours de son jour. « Mon mois » et la carte « Reste à dépenser » disent ce qui en vient (`convertedCurrencies`) et citent la source ; `otherCurrencies` = montants sans cours connu, hors des totaux. Voir `features/exchange-rates/contract.md`.
- Carte calendrier : l'alerte de solde projeté dit « sous {montant} » quand le solde plancher (`lowBalanceThreshold`) est > 0.
- Carte « Pour bien démarrer » (`features/onboarding`) en tête de la colonne principale, bloc `getting-started` des Préférences.
- Pas d’écriture métier depuis le dashboard.

## Tests

`src/features/dashboard/__tests__/format.test.ts` — totaux par devise, salut, compte principal.
`src/features/dashboard/__tests__/financial-month.test.ts`, `user-preferences.test.ts` — mois financier (S = 25 et S = 1, paramètres envoyés à l'API).
