# Contrats — contrat front

> Code : `src/features/contracts/`, page `src/views/app/gestion/contrats/AppContractsPage.vue`
> Statut : active · Relu : 2026-12-11
> Voir aussi : `features/recurring-payments/contract.md`, `features/tiers/contract.md`, `architecture/realtime.md`, roadmap API `Conception/_Archives/Contrats/roadmap-module-contrats.md`

## Boundaries

| Couche   | Détail                                                                                                                                                                                                                                    |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route    | `/app/gestion/contrats` (liste, `?tab=termines`, `?q=`, `?type=`) et `/app/gestion/contrats/:publicId` (fiche). `?charge=<id>` ouvre la création depuis une charge récurrente, `?revenu=<id>` depuis un revenu récurrent. Ouverte en démo |
| Nav      | Sidebar **Gestion** → **Contrats**                                                                                                                                                                                                        |
| Store    | `useContractsStore` : une seule liste en mémoire (peu de contrats), filtres et tri côté front, `findForExpense`                                                                                                                           |
| API      | `contractsApi` via **`fetchWrapper`**                                                                                                                                                                                                     |
| Droits   | Personnel, ou du foyer (`family: true` à la création, propriétaire ou admin). `canManage` faux = lecture seule (pas de bouton Modifier ni de menu)                                                                                        |
| Realtime | `contractChanged` (acteur inclus, membres du foyer) : l'écho de sa propre action est ignoré 2,5 s, sinon refetch du contrat                                                                                                               |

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
- Contrat pas encore commencé : pour la fin d'un mois, d'un trimestre ou à tout moment, le préavis se compte au plus tôt depuis le début du contrat, jamais une fin avant lui. Reconduction d'un contrat commencé un 29, 30 ou 31 : dans un mois plus court, la période finit le dernier jour du mois.
- **L'argent reste dans les charges** (D3, D10) : un contrat liste ses charges liées (`recurringExpensePublicIds`), une charge n'a qu'un contrat. Le montant affiché est un total mensuel indicatif (`monthlySummaryOf`, une seule devise) : coût des charges actives, revenu si seuls des revenus sont liés, net (« Coût net » ou « Revenu net », avec le détail sur la fiche) si les deux le sont. Le formulaire propose aussi les revenus récurrents du même périmètre, libres ou déjà liés à ce contrat (`recurringIncomePublicIds`, un revenu n'a qu'un contrat ; depuis le 2026-12-12) : par exemple la part d'un colocataire, une sous-location ou la rétribution d'une installation solaire.
- Liste : onglets **En cours** (actif, suspendu) / **Terminés** (résilié, expiré). En cours : section « À résilier bientôt » (dernier jour dans 60 jours, `CONTRACT_SOON_DAYS`), ton rouge sous 14 jours.
- Résiliation : envoyée le (aujourd'hui par défaut, jamais future), fin effective (prochaine fin possible par défaut), « Arrêter les charges liées » coché par défaut ; « Arrêter aussi les revenus liés » (`endIncomes`) décoché par défaut, affiché s'il y a des revenus actifs. Spend.Up n'envoie rien au fournisseur.
- Fiche d'une charge récurrente : `ContractExpenseBlock` montre son contrat ou propose d'en créer un (préremplissage : nom, type, fournisseur, début, charge liée). Même bloc sur la fiche d'un revenu récurrent (depuis le 2026-12-12) : son contrat, ou « Suivre le contrat de ce revenu » (type « Bail » pour un loyer encaissé, sinon « Autre » ; revenu lié).

## Rappels et tableau de bord (phase 3)

- Les rappels partent de l'API (notification `contractCancellationDeadline`, lien vers la fiche ; e-mail facultatif). Réglages dans Paramètres > Notifications : `pushContract`, `emailContract`, `contractReminderDays` (7 à 90 jours proposés). Le délai propre à un contrat reste dans son formulaire.
- Tableau de bord : carte « À résilier bientôt » (`DashboardContractsDeadlineCard`, widget `contracts`, masquable), affichée seulement si un contrat actif a son dernier jour dans les 30 jours (`dueSoonContracts`, 5 lignes au plus).

## Résiliation et documents (phase 4)

- **Lettre de résiliation** (D5) : action « Préparer la lettre de résiliation » de la fiche (tout lecteur, contrat en cours) et lien dans la modale de résiliation. `letter.ts` compose le texte en FR, DE, IT ou EN (langue de l'interface par défaut, indépendante d'elle) ; `ContractLetterModal` demande expéditeur (prérempli depuis le profil), destinataire (nom du fournisseur ; les tiers n'ont pas d'adresse postale), lieu et fin souhaitée (fin effective ou prochaine fin possible). La lettre s'affiche en A4 dans `LegacyPrintFrame` (« Imprimer / Enregistrer en PDF » du navigateur). Rien n'est enregistré ni envoyé.
- **Documents** : section « Documents » de la fiche, `EntityAttachmentsPanel` sur `entityAttachmentSource('contract', publicId)`. Sur un contrat du foyer, chacun ne voit que ses pièces. Démo : liste vide, ajout refusé (comme les autres pièces jointes de la démo).
- **Fiche d'assurance** (D1) : dans le formulaire d'une charge d'assurance liée à un contrat, le numéro de police et le renouvellement sont remplacés par ceux du contrat (lecture seule, lien vers le contrat). Sans contrat, rien ne change.

## Reprise de l'existant (phase 5)

- Onglet « En cours » de la liste : bandeau « N charges n'ont pas de contrat » si `GET /api/contracts/suggestions` renvoie quelque chose (rechargé à chaque changement du nombre de contrats ; une erreur masque le bandeau).
- `ContractSuggestionsModal` : liste à cocher (rien de coché d'office, « Tout cocher »), type, fournisseur, montant ; numéro de police et échéance repris pour une assurance. « Créer N contrats » appelle `POST /api/contracts/from-expenses` (`store.createFromExpenses`), puis le préavis se complète sur chaque contrat.
- Démo : mêmes règles dans `demo/contracts.ts` (`suggestions`, `from-expenses`).

## Intégrations (phase 6)

- **Échanges** : action « Envoyer à un ami » de la fiche (tout lecteur) → `ExchangeSendModal` avec `contract` ; aussi « Un modèle de contrat » dans la fenêtre d'envoi du fil. Part : nom, type, fournisseur, durée, reconduction, préavis, terme (D8). Accepter crée un contrat personnel qui commence le jour même ; lien « Voir le contrat ».
- **Dossier pour mes proches** : `legacy/prefill/map-contracts.ts` (voir `features/legacy/contract.md`).

## Mode démo

`src/features/demo/contracts.ts` : quatre contrats (bail en fin de mois, LAMal reconduite, abonnement mobile, salle de sport résiliée), mêmes validations et calculs. Leurs dates ne glissent pas avec la démo (échéances calculées par rapport à aujourd'hui). Le calendrier de la démo affiche leurs repères (`markers`, copie de `ContractSchedule.Markers`). Tests : `src/features/demo/__tests__/contracts.test.ts`.

## Tests

`npx vitest run src/features/contracts src/features/demo/__tests__/contracts.test.ts`
