# Projections — contrat front

> Code : `src/features/projections/`, page `src/views/app/analyses/AppProjectionsPage.vue`
> Statut : active (phase 3) · Relu : 2026-12-12
> Voir aussi : roadmap API `Conception/Projection/roadmap-projection.md`, doc API `Docs/features/projections/feature-projections.md`

## Boundaries

| Couche   | Détail                                                                                                                                                                                   |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route    | `/app/planning/projections` (liste) et `/app/planning/projections/:publicId` (fiche), route `AppProjections`. En démo : « Disponible avec un compte » jusqu'à la phase 5 (handlers démo) |
| Nav      | Sidebar **Outils** → **Projections** (`SHELL_NAV_IDS.projections`, `ProjectionsNavIcon`)                                                                                                 |
| Store    | `useProjectionsStore` : liste (au plus 50) et fiche ouverte ; chaque écriture remplace la fiche par celle renvoyée par l'API                                                             |
| API      | `projectionsApi` via **`fetchWrapper`**                                                                                                                                                  |
| Droits   | Personnel : l'auteur seul ; toute autre personne reçoit 404 (« Cette projection n'existe pas ou plus »)                                                                                  |
| Realtime | Aucun (outil personnel)                                                                                                                                                                  |

## HTTP utilisé en phase 3

| Méthode             | Route                                                | Résultat                                                                                |
| ------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------- |
| GET                 | `/api/projections`                                   | `{ items, totalCount }` : cartes (solde final, point bas, `monthEndBalances`, `isPast`) |
| GET · PUT · DELETE  | `/api/projections/{publicId}`                        | Fiche (résultat calculé) · fiche · 204                                                  |
| POST                | `/api/projections`                                   | Fiche créée (capture des comptes faite par l'API)                                       |
| GET                 | `/api/projections/start-balance/accounts?currency=`  | Comptes proposés et leur solde du jour                                                  |
| POST · PUT · DELETE | `/api/projections/{publicId}/lines[/{linePublicId}]` | Fiche recalculée · fiche · 204 (puis relecture)                                         |

Import, duplication et reprise du solde (`/lines/import`, `/import-candidates`, `/duplicate`, `/start-balance/capture`) : `api.ts` les ajoutera en phase 4.

## Règles

- **Le résultat vient de l'API.** La fiche affiche `result` tel quel ; le front ne recalcule que l'aperçu d'une ligne (« 6 occurrences dans la projection, total … »). `engine.ts` est une copie exacte de `ProjectionEngine` (API), en centimes entiers ; `__tests__/engine.test.ts` rejoue `__tests__/fixtures/engine-cases.golden.json`, fichier écrit par l'API (`ProjectionEngineGoldenTests`, `SPENDUP_UPDATE_GOLDEN=1`) et à recopier ici à chaque changement.
- **Création en deux étapes** (`ProjectionCreateModal`) : nom, durée (3 / 6 / 12 / 24 mois ou libre, 1 à 120), date de départ, devise (réglages par défaut), note ; puis solde de départ : 0, montant saisi (négatif permis) ou comptes cochés (somme en direct, capture par l'API au jour même, qui devient la date de départ).
- **Modifier** (`ProjectionEditModal`) : nom, note, durée, date, solde 0 ou saisi. Devise figée. Tant que le solde vient des comptes, la date reste celle de la capture ; choisir 0 ou un montant la libère.
- **Fiche** (`ProjectionDetailView`) : solde de départ et sa source (« Comptes …, figé le … »), solde final, variation, point bas (ou « sous zéro dès le … ») ; courbe (`ProjectionBalanceChart` : départ, point bas et fin de chaque mois, ligne du zéro, point bas marqué, repère au survol et aux flèches du clavier, tableau des données) ; lignes groupées Entrées / Sorties (cadence, fin, origine « Importé de : … », ligne désactivée grisée) ; tableau mois par mois, un clic déplie les occurrences.
- **Ligne** (`ProjectionLineModal`) : libellé, entrée / sortie, montant > 0, fréquence (ponctuelle, hebdomadaire, mensuelle, trimestrielle, semestrielle, annuelle, tous les N mois), première date, fin facultative (ignorée pour une ponctuelle). `isEnabled` est conservé à la modification (l'interrupteur arrive en phase 4).
- Mention permanente : « Projection : hypothèses saisies, pas une prévision. »

## Tests

`npx vitest run src/features/projections` : parité du moteur, saisie et adresses (`format.test.ts`), rendu de la fiche et de la carte (`detail-view.test.ts`). Navigation : `src/layouts/shell/composables/__tests__/useShellNav.test.ts`.
