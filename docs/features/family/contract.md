# Foyer — contrat front

> Code : `src/features/family/`  
> Statut : active (phases 3 et 4 de la roadmap Foyer, 2026-12-01) · Relu : 2026-12-01  
> Voir aussi : `features/friends/contract.md`, API `Spendup_Api/Docs/features/family/feature-family.md`, roadmap `Spendup_Api/Conception/_Archives/Foyer/roadmap-module-foyer.md`

## Boundaries

| Couche  | Détail                                                                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Routes  | `/app/foyer` → `AppFamilyPage` (sans foyer : `FamilyStart` ; avec : `FamilyOverview`) ; `/app/foyer/rejoindre/:code` → `AppFamilyJoinPage` |
| Nav     | Section Réseau, entrée « Foyer » (`SHELL_NAV_IDS.household`)                                                                               |
| Store   | `useFamilyStore` (foyer, membres, invitations envoyées et reçues, code)                                                                    |
| API     | `familyApi` → **`fetchWrapper`**                                                                                                           |
| Bandeau | `FamilyInvitationBanner` sur le tableau de bord (invitations reçues → `/app/foyer`)                                                        |
| Démo    | `src/features/demo/family.ts` : Sacha propriétaire, Marc admin, Chloé membre ; toutes les routes simulées                                  |

## HTTP

Foyer **courant** : aucune route ne prend d'identifiant de foyer.

| Méthode                     | Endpoint                                                                                             |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| GET · POST · PATCH · DELETE | `/api/family` (GET → 204 sans foyer ; PATCH avec `rowVersion`, 409 si périmé ; DELETE = dissolution) |
| GET                         | `/api/family/members`, `/invitations/received`, `/code`, `/join/{code}`                              |
| PATCH · DELETE              | `/api/family/members/{memberPublicId}`                                                               |
| POST                        | `/leave`, `/transfer`, `/invitations`, `/invitations/{id}/accept\|decline`, `/code`, `/join`         |
| DELETE                      | `/invitations/{id}`, `/code`                                                                         |

Ressources communes (phase 6) : `family: true` sur `POST /api/accounts`, `/api/budgets`, `/api/savings-goals` ; `POST /api/accounts/{id}/family` (mise en commun, avec `iban` et `accountNumber` déchiffrés si le Coffre les protège, [vault](../vault/contract.md)) ; `isFamily` sur les réponses ; `familyCanManage` sur un compte commun (propriétaire ou admin) ; `permissions.canManageResources`. Temps réel : `accountChanged`, `budgetChanged`, `savingsGoalChanged` poussés à tous les membres actifs pour une ressource commune.

Offre Famille (phase 7) : `POST /api/family` → 403 `PLAN_REQUIRED` (`details.featureCode`, `details.requiredPlanCode`) sans l'offre ; `GET /api/family` → `plan: { state: 'ok' | 'grace' | 'readOnly', readOnlyFrom, dissolvesAt }` et `maxMembers` du plan ; notifications `familyPlanLapsed` (perte de l’offre) et `familyPlanReadOnly` (passage en lecture seule). Toujours `ok` tant que l'abonnement est désactivé côté API.

## Invariants

- Rôles API : `chef` (propriétaire), `admin`, `membre`. Actions sur un membre calculées par `memberActions` à partir de `permissions` (admin n'exclut qu'un `membre`, seul le propriétaire gère les rôles).
- Code : normalisé comme l'API (`normalizeFamilyCode` : majuscules, espaces et tirets ignorés), 8 caractères sans 0/O/1/I/L ; affiché `ABCD-EFGH`. Lien `/app/foyer/rejoindre/{code}` (préfixe démo via `appToDemoPath`), QR généré localement (`qrcode`).
- Un code valide fait entrer **directement** après l'aperçu (P3) ; déjà dans un foyer ou foyer complet → bouton désactivé.
- Le lien d'invitation passe par le garde d'authentification : connexion ou inscription, puis retour (`returnUrl`).
- Pas de foyer : les réglages de partage du calendrier renvoient vers `/app/foyer`.
- Zone sensible : le propriétaire transfère la propriété (il devient admin, puis peut quitter) ou dissout le foyer (`DELETE /api/family`), chacun après confirmation ; un admin ou un membre quitte. D’un virement entre un compte personnel et un compte commun, chacun garde alors sa part (voir `features/transactions/contract.md`).

- Section « En commun » (`FamilySharedResources.vue`) : lit les listes habituelles (comptes, budgets actifs, objectifs) et garde `isFamily` (`pickFamilyResources`) ; création et mise en commun réservées à `canManageResources`. Un membre a le rôle `editor` sur un compte commun mais ne le modifie pas : `rights.ts` lit `familyCanManage` (pas de « Modifier », « Archiver », « Supprimer », « Quitter »). La section se recharge sur les événements temps réel des trois ressources (`useLiveReload`), comme la page Partages.
- Option « commun » des formulaires de création (comptes, budgets, objectifs, catégories, tiers, règles, récurrences, biens, dettes, contrats) : `FamilyShareSwitch.vue` + `useFamilySharing` (`sharing.ts`, `store.ensureFamily`), visible si `canManageResources`.
- Modifier, supprimer, ajouter ou joindre une pièce sur un élément du foyer : `useFamilyManagement().canManage(item)` (`sharing.ts`), vrai pour les siens, `canManageResources` pour ceux du foyer. Un bien donne sa propre réponse (`canManage` de l’API).
- Personnel et foyer ne se mélangent pas dans une écriture (l'API refuse). `inScope` (`scope.ts`) trie catégories et tiers : un formulaire ne propose que ceux du compte choisi, ou de l'option « commun » (transaction, ventilation, récurrence, contrat, dette, ligne d'import). Un virement se classe dans le plan de son compte de départ.
- Page Partages, **Retirer** un compte : les récurrences qui partent avec lui sont nommées dans la confirmation (`recurrencesOnAccount`). Si leur lecture échoue, rien n'est retiré.

- Calendrier : l’API rend les échéances du foyer à chaque membre, rappels compris (décidé le 2026-12-26). « Partager avec la famille » d’une source (`CalendarSourcesSettings.vue`) ne montre aux autres que ce qui est personnel.
- Offre (phase 7) : `store.planRequired` (rempli par `planRequirementFrom` sur une erreur `PLAN_REQUIRED`) affiche `PlanUpsell` dans `FamilyStart.vue` ; `familyPlanNotice` affiche le bandeau de grâce ou de lecture seule dans `FamilyOverview.vue`.

## Persistence

Mémoire process. Pas de temps réel dédié : les notifications `family*` arrivent dans l'inbox ; la page se recharge à l'ouverture. Les éléments du foyer arrivent par leurs propres événements, envoyés à chaque membre (`architecture/realtime.md`).

## Tests critiques

- `src/features/family/__tests__/rules.test.ts` : code, lien, tri des membres, actions par rôle.
- `src/features/family/__tests__/family-management.test.ts` : actions d’un simple membre et d’un responsable sur les listes du foyer.
- `src/features/demo/__tests__/family.test.ts` : parcours démo (invitation, rôle, exclusion, `rowVersion`, code, aperçu, création, départ, dissolution) et store.
- `src/layouts/shell/composables/__tests__/useShellNav.test.ts` : entrée de navigation.
- `src/views/app/partages/__tests__/shares-page.test.ts` : page Partages, retrait et changement fait par un autre membre.
- `src/features/notifications/__tests__/use-live-reload.test.ts` : rechargement groupé.
