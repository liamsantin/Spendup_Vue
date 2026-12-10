# Dossier pour les proches (chiffré dans le navigateur) — contrat front

> Code : `src/features/legacy/`  
> Statut : active (phases 1 à 7 de la roadmap Transmission : dossier du propriétaire, pré-remplissage, écarts et revue, impression et kit de récupération du Coffre, proches de confiance, accès d'urgence, inactivité, liste partagée, export pour le notaire et fin de vie) · Relu : 2026-12-10  
> Voir aussi : `features/vault/contract.md`, `features/user-settings/contract.md`, `features/subscription/contract.md` · côté API : `Spendup_Api/Docs/Features/legacy/feature-legacy.md`, roadmap `Spendup_Api/Conception/Transmission/roadmap-transmission.md`

## Boundaries

| Couche          | Détail                                                                                                                                                                                                                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route           | `/app/planning/dossier-proches` (nom `AppLegacy`) → `views/app/planning/dossier-proches/AppLegacyPage.vue` ; ouverte en démo (`OPEN_DEMO_PATHS`, nom `DemoAppLegacy`)                                                                                                                                                       |
| Nav             | Section Planification, entrée `SHELL_NAV_IDS.legacy` (`nav.items.legacy`, icône `LegacyNavIcon`)                                                                                                                                                                                                                            |
| Store           | `useLegacyStore` : accès (`unknown` · `noVault` · `locked` · `ready`), dossier déchiffré, clé du dossier en mémoire, offre requise, erreurs                                                                                                                                                                                 |
| API             | `legacyApi` (`/api/legacy/*`) → **`fetchWrapper`**                                                                                                                                                                                                                                                                          |
| Crypto          | `crypto.ts` (clé du dossier, `sealField` / `openField`, emballage par la DEK via le store du Coffre), `cipher.ts` (`isLegacyCipher`, sans dépendance), `stores/internal/legacy-codec.ts`                                                                                                                                    |
| Règles          | `payload.ts` (limites, validation, textes vides → `null`, lien), `snapshot.ts` (copie datée), `format.ts` (dates, montants, échéance), `sections.ts` (14 parties, icônes, tri, complétude, ordre), `secret-check.ts` (heuristique locale), `plan.ts`, `snapshot-rows.ts` (lignes lisibles d'une copie, écran et impression) |
| Pré-remplissage | `prefill/loader.ts` (lecture des modules du compte), `prefill/map-*.ts` (entités → propositions, fonctions pures), `prefill/gaps.ts` (écarts), `stores/internal/legacy-prefill.ts`                                                                                                                                          |
| UI              | `LegacyDisclaimer`, `LegacyVaultRequired`, `LegacyDossierView`, `LegacySectionCard`, `LegacySectionProposals`, `LegacyItemSnapshot`, `LegacyItemLinkField`, `LegacyGapsBanner`, `LegacyReviewCard`, `LegacySecretWarning`, `modals/LegacyItemEditorModal`, `modals/LegacyIntroEditorModal`                                  |
| Impression      | `print/print-model.ts` (modèle du document, jamais de chiffré), `print/first-days.ts` (liste « premiers jours »), `components/print/LegacyPrintFrame` (cadre `@media print`), `LegacyDossierPrint`, `LegacyVaultKitPrint`, carte `LegacyPrintCard`                                                                          |
| Démo            | `src/features/demo/legacy.ts` (`routeLegacy`), données d'exemple `src/features/demo/legacy-seed.ts`, `DemoDb.legacyDossier`                                                                                                                                                                                                 |

Le serveur ne fait aucune cryptographie et refuse tout texte non nul qui n'est pas un `enc:d1:` bien formé (objectif O1). Les tables du dossier ne sont **pas** au catalogue du Coffre (`catalog.ts`) : la migration du Coffre ne les voit jamais.

## HTTP

Toutes les routes répondent 404 si le Coffre est désactivé côté serveur (`Vault:Enabled`).

| Méthode | Endpoint                         | Corps                                                                                                                | Réponse / notes                                                                                                                                                        |
| ------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET     | `/api/legacy/dossier`            | —                                                                                                                    | `{ exists, dossier }` ; jamais 404 « pas de dossier », jamais soumis à l'offre                                                                                         |
| POST    | `/api/legacy/dossier`            | `{ publicId, dkWrappedOwner, intro? }`                                                                               | `LegacyDossier` ; offre ; 400 sans Coffre ; 409 `CONFLICT` si un dossier existe ou `publicId` pris                                                                     |
| PUT     | `/api/legacy/dossier`            | `{ intro }` (`null` efface)                                                                                          | `LegacyDossier` ; offre ; 404 sans dossier                                                                                                                             |
| POST    | `/api/legacy/dossier/review`     | `{ reviewMonths: 6 \| 12 \| 24 \| null }`                                                                            | `LegacyDossier` ; relu maintenant, échéance recalculée ; 404 sans dossier ; jamais soumis à l'offre                                                                    |
| PUT     | `/api/legacy/dossier/inactivity` | `{ months: 6 \| 12 \| null }`                                                                                        | `LegacyDossier` ; inactivité (phase 6), désactivée par défaut ; l'activer demande l'offre (403 `PLAN_REQUIRED`), la couper jamais ; 400 autre durée ; 404 sans dossier |
| DELETE  | `/api/legacy/dossier`            | `{ stepUp? }`                                                                                                        | 204 ; step-up (403 `STEP_UP_REQUIRED`) ; jamais soumis à l'offre ; suppression définitive                                                                              |
| POST    | `/api/legacy/items`              | `{ publicId, section, title, body?, location?, entityType?, entityPublicId?, snapshot? }`                            | `LegacyItem` ; offre ; ajouté en fin de partie ; 409 si `publicId` pris ou entité déjà liée                                                                            |
| PUT     | `/api/legacy/items/{publicId}`   | `{ section, title, body?, location?, entityType?, entityPublicId?, snapshot? }` (état complet : lien absent = délié) | `LegacyItem` ; offre ; changement de partie → fin de la nouvelle partie ; 409 si entité liée ailleurs                                                                  |
| DELETE  | `/api/legacy/items/{publicId}`   | —                                                                                                                    | 204 ; jamais soumis à l'offre                                                                                                                                          |
| PUT     | `/api/legacy/items/order`        | `{ section, publicIds }`                                                                                             | `LegacyItem[]` de la partie ; 400 si `publicIds` n'est pas exactement l'ensemble de la partie                                                                          |

Sections (ordre d'affichage = ordre de l'API) : `essentials, originals, accounts, pension, insurance, property, debts, contracts, valuables, digital, people, gifts, wishes, incapacity`. Au plus 500 éléments par dossier.

Lien (phase 2) : `entityType` (liste fermée `LEGACY_ENTITY_TYPES` : `account`, `asset`, `investmentPosition`, `liability`, `personalLoan`, `sharedDebt`, `insurance`, `leasing`, `recurringExpense`, `contract`, `retirementProfile`, `tier`, `file`, `taxEntry`) et `entityPublicId` (1 à 36 `[A-Za-z0-9-]`, en clair) ensemble ou absents ; une entité liée au plus une fois par dossier. `snapshot` (chiffré) seulement avec un lien ; `snapshotAt` posé par le serveur quand la copie stockée change. `LegacyDossier` porte `reviewedAt`, `reviewMonths` (12 à la création), `reviewDueAt` (calculé par le serveur) et `inactivityMonths` (null à la création). Inactivité : après la durée sans connexion (`user.last_active_at`, une écriture par jour), rappels au propriétaire à J-30, J-7 et J-1, puis avis aux proches acceptés et scellés ; rien n'est ouvert. En démo, seul le réglage est gardé.

## Modèle cryptographique

| Élément            | Choix                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clé du dossier     | AES-256-GCM, 32 octets aléatoires tirés à la création, importée **non extractible** ; octets bruts mis à zéro après import                                |
| Emballage          | `dkWrappedOwner` = `base64url(iv[12] ‖ chiffré ‖ tag[16])` par la DEK du Coffre, AAD `legacy_dossier:dk_wrapped_owner:<dossierPublicId>`                  |
| Champ              | `enc:d1:<base64url(iv ‖ chiffré ‖ tag)>`, AAD `table:colonne:publicId` (`legacyAad`) : `legacy_dossier:intro`, `legacy_item:title/body/location/snapshot` |
| `publicId`         | GUID minuscule tiré par le client avant la création (il est dans l'AAD) ; 409 → nouvel identifiant et rechiffrement (`withFreshPublicId`)                 |
| Limites (en clair) | titre ≤ 100 (obligatoire), emplacement ≤ 500, détail ≤ 2000, introduction ≤ 2000 : le chiffré tient toujours dans 512 / 8192 côté serveur                 |

`enc:d1:` (clé du dossier) ne se confond jamais avec `enc:v1:` (DEK). Un texte optionnel vide part à `null` (un clair vide donnerait un chiffré sous le minimum de 29 octets du serveur). La clé du dossier ne vit qu'en mémoire, dans le store ; `reset()` l'oublie (déconnexion : `auth-session.ts`). Changement de mot de passe ou récupération : la DEK ne change pas, rien à faire. Remise à zéro du Coffre (DEK neuve) : le serveur supprime le dossier. Désactivation du Coffre : refusée par le serveur tant qu'un dossier existe.

L'emballage passe par `useVaultStore().wrapKeyBytes(aad, bytes)` / `unwrapKeyBytes(aad, wrapped)` (voir `features/vault/contract.md`) : `null` si le Coffre est fermé ou si l'emballage ne s'ouvre pas.

## Store (`useLegacyStore`)

| Action                      | Comportement                                                                                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `load()`                    | `vault.bootstrap()` puis `ensureReady()` → `ready`, `locked` ou `noVault` ; si `ready` : `GET`, déballage de la clé, déchiffrement ; ne lève jamais |
| `createDossier(intro?)`     | tire la clé, l'emballe (Coffre fermé → accès `locked`, erreur `LEGACY_VAULT_LOCKED`), chiffre l'introduction (omise si vide), `POST`                |
| `updateIntro(text)`         | `PUT /api/legacy/dossier`                                                                                                                           |
| `createItem(fields)`        | validation locale, `publicId` client, champs chiffrés, `POST` ; réponse déchiffrée                                                                  |
| `updateItem(id, fields)`    | état complet chiffré, `PUT` ; 404 → retiré localement                                                                                               |
| `deleteItem(id)`            | `DELETE` (404 toléré)                                                                                                                               |
| `moveItem(id, -1 \| 1)`     | ordre complet de la partie → `PUT /items/order`, rangs renvoyés appliqués                                                                           |
| `deleteDossier()`           | `withStepUpRetry` → `DELETE` avec preuve ; clé et contenu oubliés ; step-up annulé → rien, sans message                                             |
| `loadEntities(labels)`      | lit les entités du compte (`loadLegacyEntities`) ; une source en échec est ignorée et sa nature reste hors de `loadedTypes` ; ne lève jamais        |
| `addProposal(p)`            | `createItem` avec titre = nom de l'entité, lien et copie (`serializeLegacySnapshot`) ; 409 local si l'entité est déjà liée                          |
| `dismissProposal(p)`        | écarte une proposition pour la session (rien n'est enregistré)                                                                                      |
| `refreshItemSnapshot(id,p)` | nouvelle copie depuis l'entité actuelle ; titre remplacé seulement s'il valait encore l'ancien nom                                                  |
| `reviewDossier(months)`     | `POST /dossier/review` ; dates et période du serveur ; jamais bloqué par l'offre                                                                    |
| `setInactivity(months)`     | `PUT /dossier/inactivity` ; 6, 12 ou `null` ; l'activer peut répondre `PLAN_REQUIRED`                                                               |
| `exportKey()`               | clé en mémoire, sinon `GET` + déballage ; `null` en démo ou si indisponible                                                                         |
| `reset()` · `clearError()`  | oubli complet (déconnexion) · efface le message                                                                                                     |

Clé illisible (emballée par une autre DEK) : `keyUnreadable`, écritures refusées (`canWrite = false`), suppression du dossier toujours possible. Un champ qui ne s'ouvre pas garde sa valeur `enc:d1:` et s'affiche avec un cadenas, jamais en clair ; il repart tel quel à l'écriture.

Copie inchangée : la valeur `enc:d1:` stockée repart telle quelle (`storedSnapshots`), pour que le serveur ne la redate pas. Getters de la phase 2 : `entitiesLoading`, `gaps` (`byItem`, `newProposals`, `counts`), `proposals`, `proposalsBySection`, `fileEntities`.

Offre : réactive, décidée par le serveur. Un 403 `PLAN_REQUIRED` remplit `planRequired` (`legacyPlanRequirementFrom`, défaut `legacy.prepare` / `solo`) et la page affiche `<PlanUpsell>`. Lecture et suppressions ne sont jamais bloquées.

## Pré-remplissage et écarts

- **Sources** (`loader.ts`, API et déchiffrement du Coffre de chaque module) : comptes et positions de placement → « comptes » ; actifs (épargne, crypto → « comptes », 3a / 3b → « prévoyance », immobilier → « immobilier », véhicules et objets → « biens de valeur ») ; passifs (hypothèque d'un bien → « immobilier », sinon « dettes »), prêts entre personnes, dettes partagées → « dettes » ; charges actives : assurance → « assurances », leasing → « dettes », loyer → « immobilier », autres → « contrats » (virements exclus) ; profil de prévoyance → « prévoyance » (libellé fixe) ; tiers contact personnel, médecin, employeur, ou personne banque / assurance → « personnes » ; fichiers → « documents originaux », proposés seulement si leur type reconnu (index de contenu de l'appareil) est une pièce de référence.
- **Absents** (pas d'API front) : `contract`, `taxEntry` (types acceptés par l'API, jamais proposés).
- **Copie** (`LegacySnapshot` v1) : nom, établissement, référence, montant + devise, au plus 8 détails ; JSON ≤ 2000 caractères (détails puis référence sautent si besoin). Une valeur restée chiffrée (`enc:v1:` / `enc:d1:`) n'est jamais copiée. Position de placement : identifiant déterministe tiré du compte et de l'instrument (`positionEntityId`).
- **Écarts** (`computeLegacyGaps`, à chaque ouverture de la page) : `removed` (entité absente d'une nature lue), `renamed` (sauf libellé fixe), `institutionChanged` ; nouvelles entités = propositions non liées. Bannière `LegacyGapsBanner`, pastilles et « Mettre à jour » par élément (`LegacyItemSnapshot`, seulement si l'entité existe encore).
- **Lien vers un fichier** : dans l'éditeur (`LegacyItemLinkField`), parmi les fichiers de la bibliothèque, dans toute partie ; le fichier reste dans la bibliothèque. Un élément lié à une autre entité affiche ce lien et « Délier ».

## UI

- Mention toujours visible (`LegacyDisclaimer`) : le dossier n'est pas un testament et ne remplace pas les originaux.
- États : sans Coffre (invitation à l'activer : `VaultSetupDialog` ou lien vers la carte Sécurité) · Coffre fermé (`vault.requestPhraseUnlock()`) · pas de dossier (bouton de création) · dossier (synthèse « x / 14 », introduction, 14 parties) · clé illisible.
- Partie : nombre d'éléments, « remplie » dès un élément ; boutons natifs monter / descendre / modifier / supprimer, avec `aria-label`.
- Éditeur : champs étiquetés (`useId`), erreurs `legacyPage.errors.<code>` ; avertissement **non bloquant** (`LegacySecretWarning`) quand un champ ressemble à un secret (`looksLikeSecret` : mot de passe / PIN suivi d'une valeur en fr/de/it/en, suite de 12 mots minuscules ou plus, IBAN valide, jeton long d'apparence aléatoire).
- Revue (`LegacyReviewCard`) : dernière revue, prochaine échéance (alerte si dépassée), période 6 / 12 / 24 mois ou aucune, « Marquer comme revu ». Le rappel (notification + e-mail génériques) est envoyé par l'API.
- Suppressions : `AppConfirmationModal` ; celle du dossier passe par le step-up.
- i18n : `legacyPage.*` et `nav.items.legacy` dans les 4 locales (mêmes clés).

## Impression (phase 3)

- **D8** : vue `@media print`, « Imprimer / Enregistrer en PDF » du navigateur, aucune bibliothèque. `LegacyPrintFrame` rend le document par `Teleport` vers `body`, pose la classe `legacy-printing` sur `body` tant qu'il est ouvert (l'impression ne montre alors que lui, A4, `@page` 15 mm), Échap ou « Fermer » le referme. Rien n'est envoyé ni écrit sur l'appareil.
- **Dossier** (`LegacyDossierPrint`) : titre et nom du propriétaire, « état au » (date de l'impression) et dernière revue, rappel que le document vieillit, avertissement juridique, mot d'introduction, liste « premiers jours », puis les parties remplies dans l'ordre ; par élément : titre, détail, copie datée (`legacySnapshotRows`, « copiée le … »), « où trouver l'original » ou « non indiqué » ; parties vides citées à la fin ; pied de page daté. Seules les données du dossier (et leurs copies datées) sont imprimées, jamais les entités vivantes du compte. Un champ resté `enc:d1:` s'imprime « illisible ».
- **Premiers jours** (`buildLegacyFirstDays`) : lignes toujours présentes `testament`, `announce`, `heirCertificate`, `repudiation`, `noDisposal`, `avs`, `forgottenAssets` ; selon les parties remplies `banks` (comptes), `pension` (prévoyance), `insurance`, `lease` (immobilier), `contracts`. Textes et sources dans `legacyPage.firstDays.items.<clé>.{title,text,source}` ; relecture juridique avant livraison (D1).
- **Kit de récupération du Coffre** (`LegacyVaultKitPrint`), document séparé : compte (nom · e-mail), date, explication, 8 × 4 cases vides où le code est recopié à la main (le code n'est montré qu'une fois et n'est jamais imprimé), date du code en cours (`vault.status.recoveryCreatedAt`) ou « aucun code », marche à suivre (Paramètres › Sécurité › Coffre › « Restaurer avec le code »), rappel que l'accès des héritiers au compte passe par une demande écrite, conseils de garde et de renouvellement.
- **Carte** (`LegacyPrintCard`) : conseils de rangement (avec le testament, chez le notaire, remis à un proche) et rappel que l'impression vieillit ; alerte avec lien vers Sécurité si le Coffre existe sans code de récupération. Jamais soumise à l'offre, visible aussi avec une clé illisible.

## Proches de confiance (phase 4)

- **Types et règles** (`contacts.ts`) : `LegacyContact` (vu par le propriétaire), `LegacyEntrusted` (vu par le proche, sans aucun champ de clé), liens `LEGACY_RELATIONS`, délais `LEGACY_WAIT_DAYS` (3, 7, 14, 30 ; 7 par défaut), 10 proches au plus, réglages par défaut (toutes les parties, les deux motifs), AAD `contactEnvelopeAad(publicId)` = `legacy_contact:dk_wrapped_contact:<publicId>`. Routes dans `api.ts` (`listContacts`, `inviteContact`, `updateContact`, `sealContact`, `revokeContact`, `listEntrusted`, `acceptEntrusted`, `declineEntrusted`, `leaveEntrusted`).
- **Store** (`useLegacyContactsStore`, remis à zéro à la déconnexion) : `loadContacts` puis **scellement automatique** des proches acceptés sans enveloppe : DK déballée par `vault.unwrapKeyBytes` le temps du scellement (octets effacés), `sealForRecipient` (`features/vault/keypair.ts`) pour la clé publique actuelle ; échec (Coffre fermé, 409 clé changée) → `sealPending`, réessai à la prochaine ouverture. `accept` crée d'abord la paire de clés (`vault.ensureKeyPair`, erreur `LEGACY_KEY_MISSING` si le Coffre est fermé). Refus, retrait et révocation retirent la ligne. `PLAN_REQUIRED` exposé pour inviter et régler seulement.
- **Empreintes (D7)** : `keyFingerprint` (SHA-256 de la clé publique, 8 groupes de 4) sous chaque proche accepté et, côté proche, pour sa propre clé, avec le rappel de les comparer de vive voix.
- **UI** : `LegacyContactsCard` dans la vue du dossier (liste, statut, réglages résumés, échéance de l'invitation, empreinte, « accès préparé » ; invitation et réglages par `LegacyContactEditorModal` ; retrait confirmé ; ouvrir, refuser, retirer l'accès, refermer, rouvrir). `LegacyEntrustedCard` sous la page, même sans dossier propre ni Coffre, masquée sans dossier confié (accepter, refuser, se retirer confirmé ; demander, annuler, lire). Textes `legacyPage.contacts.*`, `legacyPage.entrusted.*` et `legacyPage.access.*` en fr, de, it, en.

## Accès d'urgence (phase 5)

- **Types** (`contacts.ts`) : `latestRequest` sur le proche et sur le dossier confié (`LegacyRequestSummary` : motif, état, dates, `blockedUntil`). Jamais l'enveloppe dans cette réponse.
- **Routes** (`api.ts`) : `requestAccess`, `cancelAccess`, `openedContent`, `openAccess`, `refuseAccess`, `revokeAccess`, `closeAccess`, `reopenAccess`. Demande, ouverture directe et réouverture passent par `withStepUpRetry`. Refus, retrait, refermeture et annulation sont un seul clic.
- **Lecture** (`opened.ts`, `LegacyOpenedView`) : l'enveloppe s'ouvre avec la clé privée du proche (`openFromSender`, AAD `contactEnvelopeAad`), puis chaque champ `enc:d1:` avec la clé du dossier. L'impression reprend `LegacyDossierPrint` avec le dossier déjà déchiffré (`source`, `ownerName`). En démo l'extrait est en clair (`dkWrappedContact = demo`).
- **Démo** (`demo/legacy-access.ts`) : délai d'une minute, quelle que soit la durée choisie, et `POST /api/legacy/entrusted/{id}/advance` (route de démo seulement, bouton « Simuler la fin du délai »). L'acceptation en démo marque l'accès comme préparé, pour que la demande puisse s'essayer sans l'autre personne.

## Après l'ouverture (phase 7)

- **Liste partagée** (`LegacyFirstDaysChecklist`, dans `LegacyOpenedView`, accès ouvert pour **décès** seulement) : lignes générées par `buildLegacyFirstDays` à partir des parties ouvertes au proche ; case à cocher par ligne, « fait le … par … / par vous / par un proche dont le compte a été effacé ». Routes `GET /api/legacy/entrusted/{id}/tasks` et `PUT /api/legacy/entrusted/{id}/tasks/{task}` (`{ done }`), renvoyant `LegacyTask[]` (lignes cochées seulement : `task`, `doneAt`, `doneBy`, `doneByMe`) ; 400 pour une clé inconnue ou un accès pour incapacité, 404 sans accès ouvert. Liste fermée, aucun texte libre ; cocher deux fois garde le premier auteur ; chaque geste entre au journal du proche et du propriétaire. Store : `listTasks`, `setTask`.
- **Export pour le notaire** : `LegacyDossierPrint` avec `notary` (titre et mention propres, test `legacy-print-notary`) et, pour un proche, `tasks` (état de chaque ligne « premiers jours », sinon « à faire »). Annexe « pièces de la bibliothèque citées » (`buildLegacyPrintModel(...).citedFiles` : éléments liés à un `file`, nom et date du document tirés de la copie datée, élément et partie qui la citent, « où trouver l'original ») ; les fichiers eux-mêmes ne sont pas joints. Bouton dans `LegacyOpenedView` et dans `LegacyPrintCard` (propriétaire, sans état de liste).
- **Fin de vie (D9)** : `LegacyOpenedContent.erasesAt` (douze mois après la première ouverture pour décès encore active, sinon `null`), affiché en tête de la lecture. L'effacement et l'avis 30 jours avant sont faits par l'API.
- **Démo** : `demoDb.legacyTasks` (en mémoire, cochées par Sacha), même règles que l'API ; le dossier d'Hélène cite une pièce (`testament-copie.pdf`) pour montrer l'annexe ; `erasesAt` calculé comme le serveur.

## Démo

Pas de Coffre en démo (`/api/vault` → `exists: false`) : le store passe par un **codec identité** (textes en clair, aucune écriture sur l'appareil), accès toujours `ready`, `dkWrappedOwner = 'demo'`. Le simulateur reprend les règles de l'API (un dossier, GUID, 409, parties connues, titre obligatoire, 500 éléments, ordre exact, 404 ; lien, unicité, date de copie, revue et échéance ; proches : `demo/legacy-contacts.ts`, Marc accepté et scellé, Chloé invitée, invitation reçue d'Hélène, enveloppe factice `demo` jamais renvoyée, proches supprimés avec le dossier) ; les propositions se lisent sur les données de la démo ; les limites portent sur le texte en clair.

## Exports

Export de compte (`useAccountExport`) : après le passage du Coffre, `decryptEntrustedExport` ouvre d'abord les dossiers ouverts au demandeur (enveloppe `key_envelope` de la ligne `legacy_request`, AAD avec `contact_public_id`). Puis `decryptLegacyExport` déchiffre les `enc:d1:` restants de `legacy_dossier.intro` et `legacy_item.title/body/location/snapshot` avec `exportKey()` ; illisible → « Chiffré » (`vault.encrypted`). Le serveur retire toute colonne dont le nom contient `Wrapped`.

## Tests

`src/features/legacy/__tests__/` : `crypto` (aller-retour, AAD table/colonne/`publicId`, préfixe, emballage par la DEK, mauvais `publicId`), `secret-check` (positifs et négatifs en 4 langues), `payload` (limites, parties, complétude, ordre, chemins, offre, lien), `snapshot` (copie bornée, jamais de chiffré), `legacy-page` (mention, états sans Coffre / fermé / démo, avertissement de secret, titre vide), `legacy-page-prefill` (démo : ajouter / écarter une proposition, écart puis « mettre à jour », entité disparue, revue, délier), `legacy-page-print` (démo : conseils, document daté, ordre avertissement → premiers jours → parties, chaque élément avec son emplacement (O5), aucun `enc:d1:`, `window.print`, fermeture, kit sans code, carte visible malgré l'offre) ; `print/__tests__/print-model` (lignes filtrées, ordre, textes illisibles) ; `prefill/__tests__/mappers` et `gaps` ; `stores/__tests__/legacy-store` (seuls des chiffrés partent, déchiffrement, Coffre fermé, sans Coffre, `PLAN_REQUIRED`, ordre, suppression avec step-up) et `legacy-store-prefill` (copie chiffrée avec l'AAD, 409 local, copie inchangée renvoyée telle quelle, mise à jour, revue). `contacts-store` (Coffre réel : enveloppe ouverte seulement par la clé privée du proche et l'AAD de sa ligne, Coffre fermé, paire créée avant l'acceptation), `legacy-page-contacts` (démo : statuts, empreinte, scellement automatique, invitation par la modale, dossiers confiés, parcours d'un proche jusqu'à l'export pour le notaire avec la liste partagée), `legacy-page-print` (export pour le notaire du propriétaire), `print-model` (pièces citées, état de la liste). O3 et O4 : `demo/__tests__/legacy-prefill`. Proches simulés : `demo/__tests__/legacy-contacts` ; paire de clés : `vault/__tests__/keypair`. Ailleurs : `vault/__tests__/vault-store-key-wrap`, `demo/__tests__/legacy`, `user-settings/account-export/__tests__/legacy-export`, `useAccountExport`, `useShellNav`, `legal-pages`.

## Limites connues (phases 5 à 7)

- Liste partagée : pas de mise à jour en direct, la liste d'un autre proche se relit à l'ouverture du dossier ; l'export pour le notaire n'a pas été vérifié sur papier (sauts de page d'un tableau long).

- Le délai réel et les e-mails ne sont pas simulés au-delà du bouton « Simuler la fin du délai » : la démo n'envoie rien et n'échoue jamais l'avis.
- Le scellement n'a lieu qu'à l'ouverture de la page du dossier, Coffre ouvert ; un proche accepté reste « accès à préparer » jusque-là.
- Rendu imprimé réel (sauts de page, navigateurs, WebView2 de l'app de bureau) non vérifié ; textes « premiers jours » et du kit à relire par un juriste (D1).
- Propositions écartées pour la session seulement ; contrats et lignes fiscales de dons non proposés (pas d'API front).
- Les fichiers sans type reconnu sur cet appareil restent liables depuis l'éditeur mais ne sont pas proposés.
- L'heuristique de secret avertit sans bloquer ; elle peut manquer un secret ou signaler un faux positif.
- Pas vérifié dans le navigateur contre l'API réelle à la livraison des phases 1 et 2 (tests unitaires et démo seulement).
