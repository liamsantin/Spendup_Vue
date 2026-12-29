# Règles de catégorisation — contrat front

> Code : `src/features/categorization-rules/`
> Statut : Live (lot 3a) · Relu : 2026-12-04
> Voir aussi : `features/categories/contract.md`, `features/imports/contract.md`, `features/transactions/contract.md` ; API `Docs/Features/categories/feature-categorization-rules.md`

## Boundaries

| Couche | Détail                                                                                                   |
| ------ | -------------------------------------------------------------------------------------------------------- |
| Route  | `/app/gestion/regles` → `AppRulesPage` (Page Shell + AppBoard)                                           |
| Nav    | Sidebar **Gestion** → **Règles** (`SHELL_NAV_IDS.rules`)                                                 |
| Store  | Aucun : `RulesDirectory` charge la liste à l’ouverture (pas de temps réel)                               |
| API    | `categorizationRulesApi` via **`fetchWrapper`** — `/api/categorization-rules`                            |
| Démo   | `GET` renvoie une liste vide ; création, modification et application → 403 « Disponible avec un compte » |

## HTTP

| Méthode | Endpoint                               | Succès | Notes                                                                                     |
| ------- | -------------------------------------- | ------ | ----------------------------------------------------------------------------------------- |
| GET     | `/api/categorization-rules`            | 200    | `CategorizationRuleList`, dans l’ordre d’essai (priorité, texte le plus long, ancienneté) |
| POST    | `/api/categorization-rules`            | 200    | `CategorizationRulePayload`                                                               |
| PUT     | `/api/categorization-rules/{publicId}` | 200    | **État complet** : `null` retire une borne ou une action                                  |
| DELETE  | `/api/categorization-rules/{publicId}` | 204    | Les transactions déjà rangées ne changent pas                                             |
| POST    | `/api/categorization-rules/apply`      | 200    | `{ rulePublicId?, dryRun, overwrite }` → `{ matched, updated, dryRun, samples }`          |

## Invariants

- `labelContains` : au moins 2 lettres ou chiffres ; casse, accents et ponctuation ignorés côté API.
- Au moins une action : catégorie, tier ou nature fiscale (`buildRulePayload` le vérifie avant l’API).
- Règle du foyer (`family: true` à la création, propriétaire et admins) : catégories et tiers du foyer seulement ; elle ne s’applique qu’aux comptes communs.
- `sens` : `debit` (dépenses), `credit` (revenus), `tous`. Le formulaire ne propose que les catégories et natures compatibles avec le sens ; l’API reste l’arbitre.
- Montants : bornes positives, `minAmount ≤ maxAmount`, saisie « 1'000,50 » acceptée.
- Application : toujours une simulation (`dryRun: true`) avant l’écriture ; par défaut seuls les champs vides sont remplis.

## Points d’entrée

- **Page Règles** : créer, modifier, supprimer ; appliquer une règle (▶ sur la ligne) ou toutes (bouton de la barre).
- **Fiche d’une transaction** (modification) : « Créer une règle » ouvre `RuleFormModal` pré-rempli (`ruleFormFromSeed` : premier mot significatif du libellé, sens du type, catégorie et tier actuels).
- **Revue d’import** : la ligne expose `categorizationRule { publicId, name }` ; la modale d’édition affiche « Posée par la règle « … » » à la place de l’indice d’historique.
