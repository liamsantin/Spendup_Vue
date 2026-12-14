# Projections — contrat front

> Code : `src/features/projections/`, page `src/views/app/analyses/AppProjectionsPage.vue`
> Statut : close (phases 3 à 6 ; phase 6 côté API et conformité) · Relu : 2026-12-14
> Voir aussi : roadmap API `Conception/Projection/roadmap-projection.md`, doc API `Docs/features/projections/feature-projections.md`

## Boundaries

| Couche   | Détail                                                                                                                                                                                         |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route    | `/app/planning/projections` (liste) et `/app/planning/projections/:publicId` (fiche), route `AppProjections`. Ouverte en démo (`src/features/demo/projections.ts`, deux projections d'exemple) |
| Nav      | Sidebar **Outils** → **Projections** (`SHELL_NAV_IDS.projections`, `ProjectionsNavIcon`)                                                                                                       |
| Store    | `useProjectionsStore` : liste (au plus 50) et fiche ouverte ; chaque écriture remplace la fiche par celle renvoyée par l'API                                                                   |
| API      | `projectionsApi` via **`fetchWrapper`**                                                                                                                                                        |
| Droits   | Personnel : l'auteur seul ; toute autre personne reçoit 404 (« Cette projection n'existe pas ou plus »)                                                                                        |
| Offre    | Code `tools` : création et duplication peuvent répondre 403 `PLAN_REQUIRED` quand l'abonnement est actif ; `store.planRequired` affiche `PlanUpsell` (liste et fiche)                          |
| Realtime | Aucun (outil personnel)                                                                                                                                                                        |

## HTTP utilisé

| Méthode             | Route                                                    | Résultat                                                                                |
| ------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| GET                 | `/api/projections`                                       | `{ items, totalCount }` : cartes (solde final, point bas, `monthEndBalances`, `isPast`) |
| GET · PUT · DELETE  | `/api/projections/{publicId}`                            | Fiche (résultat calculé) · fiche · 204                                                  |
| POST                | `/api/projections`                                       | Fiche créée (capture des comptes faite par l'API)                                       |
| GET                 | `/api/projections/start-balance/accounts?currency=`      | Comptes proposés et leur solde du jour                                                  |
| POST · PUT · DELETE | `/api/projections/{publicId}/lines[/{linePublicId}]`     | Fiche recalculée · fiche · 204 (puis relecture)                                         |
| POST                | `/api/projections/{publicId}/duplicate`                  | Fiche de la copie (« … (copie) »), ouverte aussitôt                                     |
| POST                | `/api/projections/{publicId}/start-balance/capture`      | Fiche : solde relu et figé, date de départ = aujourd'hui                                |
| GET                 | `/api/projections/import-candidates?projectionPublicId=` | Récurrences importables, `alreadyImported` signalé                                      |
| POST                | `/api/projections/{publicId}/lines/import`               | Fiche recalculée (tout ou rien)                                                         |

## Règles

- **Le résultat vient de l'API.** La fiche affiche `result` tel quel ; le front ne recalcule que l'aperçu d'une ligne (« 6 occurrences dans la projection, total … »). `engine.ts` est une copie exacte de `ProjectionEngine` (API), en centimes entiers ; `__tests__/engine.test.ts` rejoue `__tests__/fixtures/engine-cases.golden.json`, fichier écrit par l'API (`ProjectionEngineGoldenTests`, `SPENDUP_UPDATE_GOLDEN=1`) et à recopier ici à chaque changement.
- **Création en deux étapes** (`ProjectionCreateModal`) : nom, durée (3 / 6 / 12 / 24 mois ou libre, 1 à 120), date de départ, devise (réglages par défaut), note ; puis solde de départ : 0, montant saisi (négatif permis) ou comptes cochés (somme en direct, capture par l'API au jour même, qui devient la date de départ).
- **Modifier** (`ProjectionEditModal`) : nom, note, durée, date, solde 0 ou saisi. Devise figée. Tant que le solde vient des comptes, la date reste celle de la capture ; choisir 0 ou un montant la libère.
- **Fiche** (`ProjectionDetailView`) : solde de départ et sa source (« Comptes …, figé le … »), solde final, variation, point bas (ou « sous zéro dès le … ») ; courbe (`ProjectionBalanceChart` : départ, point bas et fin de chaque mois, ligne du zéro, point bas marqué, repère au survol et aux flèches du clavier, tableau des données) ; lignes groupées Entrées / Sorties (cadence, fin, origine « Importé de : … », ligne désactivée grisée) ; tableau mois par mois, un clic déplie les occurrences.
- **Import** (`ProjectionImportModal`) : revenus et charges récurrents proposés par l'API, groupés Revenus / Charges, rien de coché d'office ; montant en vigueur et cadence ; non importables grisés avec leur raison (cadence quotidienne ou personnalisée, aucune échéance) ; « Déjà dans la projection » signalé, pas caché ; hausse datée annoncée (« Nouveau montant dès le … (ligne séparée) ») et comptée dans « Importer N lignes » ; charge partagée : « Montant total : ta part est peut-être plus faible ». Bouton bloqué si la limite de 200 lignes serait dépassée. Clés `kind:publicId` (`importKey`) : un revenu et une charge peuvent partager un identifiant.
- **Reprendre le solde** (`ProjectionCaptureModal`) : sous le solde de départ, « Reprendre le solde actuel » (source comptes, comptes précédents cochés d'office) ou « Prendre le solde de mes comptes » (source 0 ou saisie) ; autres comptes cochables, somme en direct ; la modale vaut confirmation et dit que la date de départ devient aujourd'hui.
- **Dupliquer** : la projection depuis le menu « … » de la fiche (la copie s'ouvre) ; une ligne par son bouton (copie en fin de liste, libellé « … (copie) » traduit, origine « saisie » : la copie n'est plus rattachée à la récurrence).
- **Interrupteur actif** (`AppSwitch` par ligne) : `PUT` de la ligne avec ses autres champs inchangés (`lineToPayload`) ; une ligne désactivée reste grisée et ne compte plus.
- **Mobile** (≤ 700 px) : onglets Résultat (chiffres, courbe, mois par mois) / Lignes ; sur grand écran tout est affiché et les onglets sont masqués.
- **Ligne** (`ProjectionLineModal`) : libellé, entrée / sortie, montant > 0, fréquence (ponctuelle, hebdomadaire, mensuelle, trimestrielle, semestrielle, annuelle, tous les N mois), première date, fin facultative (ignorée pour une ponctuelle). `isEnabled` est conservé à la modification.
- Mention permanente : « Projection : hypothèses saisies, pas une prévision. »
- **Offre** (`plan.ts`) : un refus `PLAN_REQUIRED` à la création ou à la duplication remplace le message d'erreur par le bandeau `PlanUpsell` (fonction `tools`, offre annoncée par l'API) ; la modale de création se ferme. Aucun effet tant que l'abonnement est inactif.
- **Démo** (`src/features/demo/projections.ts`) : toutes les routes, mêmes règles et messages que l'API, résultat par `engine.ts` ; import depuis les récurrences de la démo (échéancier de `RecurringSchedule`) ; « Si mon contrat s'arrête » (solde des comptes) et « Avec un nouveau loyer » (solde saisi), dates glissées avec le jeu.

## Tests

`npx vitest run src/features/projections` : parité du moteur, saisie, adresses, import et duplication (`format.test.ts`), rendu de la fiche (interrupteur, duplication, import, reprise du solde, onglets) et de la carte (`detail-view.test.ts`), actions du store et refus d'offre (`store.test.ts`). Démo : `src/features/demo/__tests__/projections.test.ts` (routes, import, hausse datée, capture, duplication, quotas, glissement des dates). Navigation : `src/layouts/shell/composables/__tests__/useShellNav.test.ts`.
