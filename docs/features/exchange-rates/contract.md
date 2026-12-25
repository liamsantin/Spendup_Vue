# Taux de change — contrat front

> Code : `src/features/exchange-rates/`  
> Statut : active · Relu : 2026-12-24  
> Voir aussi : `features/transactions/contract.md` (transfert entre devises), `features/net-worth/contract.md`, doc API `Docs/Features/exchange-rates/feature-exchange-rates.md`

## Boundaries

| Couche     | Détail                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route      | Aucune : le module sert les écrans qui montrent ou saisissent deux devises                                                                                                                                                |
| Store      | Aucun. `useExchangeRate(query)` et `useConvertedTotal(devise, soldes)` lisent les cours et les gardent le temps du composant                                                                                              |
| API        | `exchangeRatesApi.get(base, date?)` → `GET /api/exchange-rates?base=&date=` → `{ base, date, rates: [{ currency, rate, rateDate, source }] }` ; sans date : aujourd'hui                                                   |
| Conversion | **Par l'API** quand elle rend le total. Le front ne convertit que ce qu'il additionne lui-même : montant reçu proposé dans le formulaire de transfert, « Valeur nette » des comptes, « Solde visible » du tableau de bord |

Quatre devises : CHF, EUR, USD, GBP.

## Règles

- Lecture d'un cours : `1 currency = rate base`. `rateDate` peut précéder la date demandée (week-end, jour férié) : toujours affichée.
- **Devise absente = aucun cours connu** : ne rien proposer, jamais 0 ni 1. Un montant sans cours reste signalé, hors des totaux.
- **La BCE est citée partout où un de ses cours sert** (condition de réutilisation) : `useExchangeRateText()` (`quote`, `origin`, `sourceText`, `defaultSource`). Mention complète dans les Conditions d'utilisation, §9 (« Mentions légales » est masquée par défaut).
- `source` : `ecb` · `manual` (saisie de secours de l'administrateur) · `demo` (cours figés de la démo, jamais renvoyés par l'API).
- Arrondi au centime, une seule fois, la moitié s'éloignant de zéro (`roundCents`, règle de l'API). Un total est la somme de soldes convertis un à un (`convertedTotal`), avec un taux à 10 décimales ; `formatRate` en montre 4 à 6.
- Échec de lecture : muet. Le transfert se fait aussi sans cours ; un total garde alors les autres devises à part, « Sans cours connu, non compté ».
- **Rien n'est lu quand une seule devise est en jeu.** Pendant la lecture (`pending`), le total est estompé (`is-loading`) et la note n'est pas encore montrée.
- Sous un total de soldes : `ConvertedTotalNote`, une ligne par devise convertie (« Montants en EUR convertis : 1 EUR = 0.9281 CHF · cours du 18 déc. 2026 · Source : BCE. »), puis ce qui n'est pas compté.

## Où les montants convertis s'affichent

| Écran                         | Champs lus                                                                | Affichage                                                            |
| ----------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Comptes, dashboard            | Soldes convertis par le front (`useConvertedTotal`)                       | `ConvertedTotalNote` sous « Valeur nette » et « Solde visible »      |
| Mon mois, dashboard           | `convertedCurrencies` (compris) · `otherCurrencies` (sans cours)          | « Compris dans ces montants : … » avec la source                     |
| Budgets                       | `otherCurrencies[].convertedAmount` (`null` = non compté)                 | Part convertie dans la fiche                                         |
| Prévisions                    | `originalAmount` / `originalCurrency` par ligne · `unconvertedCurrencies` | Montant d'origine sous le montant converti                           |
| Patrimoine                    | `converted[]` (cours, jour, source) · `excluded[]` (sans cours)           | `NetWorthConvertedList` ; avertissement pour les éléments sans cours |
| Prêts, dettes entre personnes | `converted[]` (cours, jour, source) · `otherCurrenciesCount` (sans cours) | `ConvertedTotalNote` sous les deux totaux                            |
| Bien immobilier               | `summary.mortgageConverted[]` · `mortgageExcludedCount` (sans cours)      | Sous « Hypothèque restante »                                         |
| Transactions                  | `exchange` (transfert entre devises)                                      | Voir `features/transactions/contract.md`                             |

## Démo

`features/demo/exchange-rates.ts` : cours figés, mêmes règles d'arrondi ; compte en euros et ses opérations dans `euro-seed.ts` (absents du banc visuel).

## Tests

- `__tests__/convert.test.ts` : arrondis, taux obtenu, montant proposé, total de soldes
- `__tests__/useExchangeRate.test.ts` : relecture, réponse en retard, échec muet
- `__tests__/converted-amounts.test.ts` : les écrans ci-dessus, avec la démo à la place de l'API
- `features/demo/__tests__/exchange-rates.test.ts` : règles de l'API rejouées par la démo
