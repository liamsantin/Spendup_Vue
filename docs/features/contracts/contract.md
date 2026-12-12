# Contrats — contrat front

> Code : `src/features/contracts/`, page `src/views/app/gestion/contrats/AppContractsPage.vue`
> Statut : active · Relu : 2026-12-11
> Voir aussi : `features/recurring-payments/contract.md`, `features/tiers/contract.md`, `architecture/realtime.md`, roadmap API `Conception/Contrats/roadmap-module-contrats.md`

## Boundaries

| Couche   | Détail                                                                                                                                                                                         |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route    | `/app/gestion/contrats` (liste, `?tab=termines`, `?q=`, `?type=`) et `/app/gestion/contrats/:publicId` (fiche). `?charge=<id>` ouvre la création depuis une charge récurrente. Ouverte en démo |
| Nav      | Sidebar **Gestion** → **Contrats**                                                                                                                                                             |
| Store    | `useContractsStore` : une seule liste en mémoire (peu de contrats), filtres et tri côté front, `findForExpense`                                                                                |
| API      | `contractsApi` via **`fetchWrapper`**                                                                                                                                                          |
| Droits   | Personnel, ou du foyer (`family: true` à la création, propriétaire ou admin). `canManage` faux = lecture seule (pas de bouton Modifier ni de menu)                                             |
| Realtime | `contractChanged` (acteur inclus, membres du foyer) : l'écho de sa propre action est ignoré 2,5 s, sinon refetch du contrat                                                                    |

## HTTP

| Méthode            | Route                                                       | Résultat                              |
| ------------------ | ----------------------------------------------------------- | ------------------------------------- |
| GET                | `/api/contracts`                                            | `{ items }`, déjà trié par l'API      |
| GET · PUT · DELETE | `/api/contracts/{publicId}`                                 | Contrat · état complet · 204          |
| POST               | `/api/contracts`                                            | Création                              |
| POST · DELETE      | `/api/contracts/{publicId}/cancellation`                    | Enregistrer / annuler une résiliation |
| POST               | `/api/contracts/{publicId}/suspend`, `/resume`, `/personal` | Contrat                               |

## Règles

- **Les dates viennent de l'API** (`termEnd`, `nextPossibleEnd`, `cancellationDeadline`, `daysToDeadline`, statut effectif). Le front ne les recalcule que pour l'aperçu du formulaire et le mode démo : `schedule.ts` est une copie exacte de `ContractSchedule` (API), tenue par `__tests__/schedule.test.ts` qui reprend les cas de `ContractScheduleTests`.
- **L'argent reste dans les charges** (D3, D10) : un contrat liste ses charges liées (`recurringExpensePublicIds`), une charge n'a qu'un contrat. Le coût affiché est un total mensuel indicatif des charges actives.
- Liste : onglets **En cours** (actif, suspendu) / **Terminés** (résilié, expiré). En cours : section « À résilier bientôt » (dernier jour dans 60 jours, `CONTRACT_SOON_DAYS`), ton rouge sous 14 jours.
- Résiliation : envoyée le (aujourd'hui par défaut, jamais future), fin effective (prochaine fin possible par défaut), « Arrêter les charges liées » coché par défaut. Spend.Up n'envoie rien au fournisseur.
- Fiche d'une charge récurrente : `ContractExpenseBlock` montre son contrat ou propose d'en créer un (préremplissage : nom, type, fournisseur, début, charge liée).

## Rappels et tableau de bord (phase 3)

- Les rappels partent de l'API (notification `contractCancellationDeadline`, lien vers la fiche ; e-mail facultatif). Réglages dans Paramètres > Notifications : `pushContract`, `emailContract`, `contractReminderDays` (7 à 90 jours proposés). Le délai propre à un contrat reste dans son formulaire.
- Tableau de bord : carte « À résilier bientôt » (`DashboardContractsDeadlineCard`, widget `contracts`, masquable), affichée seulement si un contrat actif a son dernier jour dans les 30 jours (`dueSoonContracts`, 5 lignes au plus).

## Mode démo

`src/features/demo/contracts.ts` : quatre contrats (bail en fin de mois, LAMal reconduite, abonnement mobile, salle de sport résiliée), mêmes validations et calculs. Leurs dates ne glissent pas avec la démo (échéances calculées par rapport à aujourd'hui). Le calendrier de la démo affiche leurs repères (`markers`, copie de `ContractSchedule.Markers`). Tests : `src/features/demo/__tests__/contracts.test.ts`.

## Tests

`npx vitest run src/features/contracts src/features/demo/__tests__/contracts.test.ts`
