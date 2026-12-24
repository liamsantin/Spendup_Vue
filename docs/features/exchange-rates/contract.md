# Taux de change — contrat front

> Code : `src/features/exchange-rates/`  
> Statut : active · Relu : 2026-12-24  
> Voir aussi : `features/transactions/contract.md` (transfert entre devises), `features/net-worth/contract.md`, doc API `Docs/Features/exchange-rates/feature-exchange-rates.md`

## Boundaries

| Couche     | Détail                                                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Route      | Aucune : le module sert les écrans qui montrent ou saisissent deux devises                                                                   |
| Store      | Aucun. `useExchangeRate(query)` lit un cours et le garde le temps du composant                                                               |
| API        | `exchangeRatesApi.get(base, date)` → `GET /api/exchange-rates?base=&date=` → `{ base, date, rates: [{ currency, rate, rateDate, source }] }` |
| Conversion | **Par l'API**, au cours du jour de chaque opération. Le front ne convertit que le montant reçu proposé dans le formulaire de transfert       |

Quatre devises : CHF, EUR, USD, GBP.

## Règles

- Lecture d'un cours : `1 currency = rate base`. `rateDate` peut précéder la date demandée (week-end, jour férié) : toujours affichée.
- **Devise absente = aucun cours connu** : ne rien proposer, jamais 0 ni 1. Un montant sans cours reste signalé, hors des totaux.
- **La BCE est citée partout où un de ses cours sert** (condition de réutilisation) : `useExchangeRateText()` (`quote`, `origin`, `sourceText`, `defaultSource`). Mention complète dans les Conditions d'utilisation, §9 (« Mentions légales » est masquée par défaut).
- `source` : `ecb` · `manual` (saisie de secours de l'administrateur) · `demo` (cours figés de la démo, jamais renvoyés par l'API).
- Arrondi au centime, une seule fois, la moitié s'éloignant de zéro (`roundCents`, règle de l'API).
- Échec de lecture : muet. Le cours est une aide à la saisie, le transfert se fait aussi sans lui.

## Où les montants convertis s'affichent

| Écran               | Champs lus                                                                | Affichage                                                            |
| ------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Mon mois, dashboard | `convertedCurrencies` (compris) · `otherCurrencies` (sans cours)          | « Compris dans ces montants : … » avec la source                     |
| Budgets             | `otherCurrencies[].convertedAmount` (`null` = non compté)                 | Part convertie dans la fiche                                         |
| Prévisions          | `originalAmount` / `originalCurrency` par ligne · `unconvertedCurrencies` | Montant d'origine sous le montant converti                           |
| Patrimoine          | `converted[]` (cours, jour, source) · `excluded[]` (sans cours)           | `NetWorthConvertedList` ; avertissement pour les éléments sans cours |
| Transactions        | `exchange` (transfert entre devises)                                      | Voir `features/transactions/contract.md`                             |

## Démo

`features/demo/exchange-rates.ts` : cours figés, mêmes règles d'arrondi ; compte en euros et ses opérations dans `euro-seed.ts` (absents du banc visuel).

## Tests

- `__tests__/convert.test.ts` : arrondis, taux obtenu, montant proposé
- `__tests__/useExchangeRate.test.ts` : relecture, réponse en retard, échec muet
- `__tests__/converted-amounts.test.ts` : les quatre écrans ci-dessus, avec la démo à la place de l'API
- `features/demo/__tests__/exchange-rates.test.ts` : règles de l'API rejouées par la démo
