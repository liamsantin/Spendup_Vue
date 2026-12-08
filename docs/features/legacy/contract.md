# Dossier pour les proches (chiffré dans le navigateur) — contrat front

> Code : `src/features/legacy/`  
> Statut : active (phase 1 de la roadmap Transmission : dossier du propriétaire seulement) · Relu : 2026-12-08  
> Voir aussi : `features/vault/contract.md`, `features/user-settings/contract.md`, `features/subscription/contract.md` · côté API : `Spendup_Api/Docs/Features/legacy/feature-legacy.md`, roadmap `Spendup_Api/Conception/Transmission/roadmap-transmission.md`

## Boundaries

| Couche | Détail                                                                                                                                                                                   |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route  | `/app/planning/dossier-proches` (nom `AppLegacy`) → `views/app/planning/dossier-proches/AppLegacyPage.vue` ; ouverte en démo (`OPEN_DEMO_PATHS`, nom `DemoAppLegacy`)                    |
| Nav    | Section Planification, entrée `SHELL_NAV_IDS.legacy` (`nav.items.legacy`, icône `LegacyNavIcon`)                                                                                         |
| Store  | `useLegacyStore` : accès (`unknown` · `noVault` · `locked` · `ready`), dossier déchiffré, clé du dossier en mémoire, offre requise, erreurs                                              |
| API    | `legacyApi` (`/api/legacy/*`) → **`fetchWrapper`**                                                                                                                                       |
| Crypto | `crypto.ts` (clé du dossier, `sealField` / `openField`, emballage par la DEK via le store du Coffre), `cipher.ts` (`isLegacyCipher`, sans dépendance), `stores/internal/legacy-codec.ts` |
| Règles | `payload.ts` (limites, validation, textes vides → `null`), `sections.ts` (14 parties, icônes, tri, complétude, ordre), `secret-check.ts` (heuristique locale), `plan.ts`                 |
| UI     | `LegacyDisclaimer`, `LegacyVaultRequired`, `LegacyDossierView`, `LegacySectionCard`, `LegacySecretWarning`, `modals/LegacyItemEditorModal`, `modals/LegacyIntroEditorModal`              |
| Démo   | `src/features/demo/legacy.ts` (`routeLegacy`), données d'exemple `src/features/demo/legacy-seed.ts`, `DemoDb.legacyDossier`                                                              |

Le serveur ne fait aucune cryptographie et refuse tout texte non nul qui n'est pas un `enc:d1:` bien formé (objectif O1). Les tables du dossier ne sont **pas** au catalogue du Coffre (`catalog.ts`) : la migration du Coffre ne les voit jamais.

## HTTP

Toutes les routes répondent 404 si le Coffre est désactivé côté serveur (`Vault:Enabled`).

| Méthode | Endpoint                       | Corps                                            | Réponse / notes                                                                                    |
| ------- | ------------------------------ | ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| GET     | `/api/legacy/dossier`          | —                                                | `{ exists, dossier }` ; jamais 404 « pas de dossier », jamais soumis à l'offre                     |
| POST    | `/api/legacy/dossier`          | `{ publicId, dkWrappedOwner, intro? }`           | `LegacyDossier` ; offre ; 400 sans Coffre ; 409 `CONFLICT` si un dossier existe ou `publicId` pris |
| PUT     | `/api/legacy/dossier`          | `{ intro }` (`null` efface)                      | `LegacyDossier` ; offre ; 404 sans dossier                                                         |
| DELETE  | `/api/legacy/dossier`          | `{ stepUp? }`                                    | 204 ; step-up (403 `STEP_UP_REQUIRED`) ; jamais soumis à l'offre ; suppression définitive          |
| POST    | `/api/legacy/items`            | `{ publicId, section, title, body?, location? }` | `LegacyItem` ; offre ; ajouté en fin de partie ; 409 si `publicId` pris                            |
| PUT     | `/api/legacy/items/{publicId}` | `{ section, title, body?, location? }`           | `LegacyItem` ; offre ; changement de partie → fin de la nouvelle partie                            |
| DELETE  | `/api/legacy/items/{publicId}` | —                                                | 204 ; jamais soumis à l'offre                                                                      |
| PUT     | `/api/legacy/items/order`      | `{ section, publicIds }`                         | `LegacyItem[]` de la partie ; 400 si `publicIds` n'est pas exactement l'ensemble de la partie      |

Sections (ordre d'affichage = ordre de l'API) : `essentials, originals, accounts, pension, insurance, property, debts, contracts, valuables, digital, people, gifts, wishes, incapacity`. Au plus 500 éléments par dossier.

## Modèle cryptographique

| Élément            | Choix                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clé du dossier     | AES-256-GCM, 32 octets aléatoires tirés à la création, importée **non extractible** ; octets bruts mis à zéro après import                       |
| Emballage          | `dkWrappedOwner` = `base64url(iv[12] ‖ chiffré ‖ tag[16])` par la DEK du Coffre, AAD `legacy_dossier:dk_wrapped_owner:<dossierPublicId>`         |
| Champ              | `enc:d1:<base64url(iv ‖ chiffré ‖ tag)>`, AAD `table:colonne:publicId` (`legacyAad`) : `legacy_dossier:intro`, `legacy_item:title/body/location` |
| `publicId`         | GUID minuscule tiré par le client avant la création (il est dans l'AAD) ; 409 → nouvel identifiant et rechiffrement (`withFreshPublicId`)        |
| Limites (en clair) | titre ≤ 100 (obligatoire), emplacement ≤ 500, détail ≤ 2000, introduction ≤ 2000 : le chiffré tient toujours dans 512 / 8192 côté serveur        |

`enc:d1:` (clé du dossier) ne se confond jamais avec `enc:v1:` (DEK). Un texte optionnel vide part à `null` (un clair vide donnerait un chiffré sous le minimum de 29 octets du serveur). La clé du dossier ne vit qu'en mémoire, dans le store ; `reset()` l'oublie (déconnexion : `auth-session.ts`). Changement de mot de passe ou récupération : la DEK ne change pas, rien à faire. Remise à zéro du Coffre (DEK neuve) : le serveur supprime le dossier. Désactivation du Coffre : refusée par le serveur tant qu'un dossier existe.

L'emballage passe par `useVaultStore().wrapKeyBytes(aad, bytes)` / `unwrapKeyBytes(aad, wrapped)` (voir `features/vault/contract.md`) : `null` si le Coffre est fermé ou si l'emballage ne s'ouvre pas.

## Store (`useLegacyStore`)

| Action                     | Comportement                                                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `load()`                   | `vault.bootstrap()` puis `ensureReady()` → `ready`, `locked` ou `noVault` ; si `ready` : `GET`, déballage de la clé, déchiffrement ; ne lève jamais |
| `createDossier(intro?)`    | tire la clé, l'emballe (Coffre fermé → accès `locked`, erreur `LEGACY_VAULT_LOCKED`), chiffre l'introduction (omise si vide), `POST`                |
| `updateIntro(text)`        | `PUT /api/legacy/dossier`                                                                                                                           |
| `createItem(fields)`       | validation locale, `publicId` client, champs chiffrés, `POST` ; réponse déchiffrée                                                                  |
| `updateItem(id, fields)`   | état complet chiffré, `PUT` ; 404 → retiré localement                                                                                               |
| `deleteItem(id)`           | `DELETE` (404 toléré)                                                                                                                               |
| `moveItem(id, -1 \| 1)`    | ordre complet de la partie → `PUT /items/order`, rangs renvoyés appliqués                                                                           |
| `deleteDossier()`          | `withStepUpRetry` → `DELETE` avec preuve ; clé et contenu oubliés ; step-up annulé → rien, sans message                                             |
| `exportKey()`              | clé en mémoire, sinon `GET` + déballage ; `null` en démo ou si indisponible                                                                         |
| `reset()` · `clearError()` | oubli complet (déconnexion) · efface le message                                                                                                     |

Clé illisible (emballée par une autre DEK) : `keyUnreadable`, écritures refusées (`canWrite = false`), suppression du dossier toujours possible. Un champ qui ne s'ouvre pas garde sa valeur `enc:d1:` et s'affiche avec un cadenas, jamais en clair ; il repart tel quel à l'écriture.

Offre : réactive, décidée par le serveur. Un 403 `PLAN_REQUIRED` remplit `planRequired` (`legacyPlanRequirementFrom`, défaut `legacy.prepare` / `solo`) et la page affiche `<PlanUpsell>`. Lecture et suppressions ne sont jamais bloquées.

## UI

- Mention toujours visible (`LegacyDisclaimer`) : le dossier n'est pas un testament et ne remplace pas les originaux.
- États : sans Coffre (invitation à l'activer : `VaultSetupDialog` ou lien vers la carte Sécurité) · Coffre fermé (`vault.requestPhraseUnlock()`) · pas de dossier (bouton de création) · dossier (synthèse « x / 14 », introduction, 14 parties) · clé illisible.
- Partie : nombre d'éléments, « remplie » dès un élément ; boutons natifs monter / descendre / modifier / supprimer, avec `aria-label`.
- Éditeur : champs étiquetés (`useId`), erreurs `legacyPage.errors.<code>` ; avertissement **non bloquant** (`LegacySecretWarning`) quand un champ ressemble à un secret (`looksLikeSecret` : mot de passe / PIN suivi d'une valeur en fr/de/it/en, suite de 12 mots minuscules ou plus, IBAN valide, jeton long d'apparence aléatoire).
- Suppressions : `AppConfirmationModal` ; celle du dossier passe par le step-up.
- i18n : `legacyPage.*` et `nav.items.legacy` dans les 4 locales (mêmes clés).

## Démo

Pas de Coffre en démo (`/api/vault` → `exists: false`) : le store passe par un **codec identité** (textes en clair, aucune écriture sur l'appareil), accès toujours `ready`, `dkWrappedOwner = 'demo'`. Le simulateur reprend les règles de l'API (un dossier, GUID, 409, parties connues, titre obligatoire, 500 éléments, ordre exact, 404) ; les limites portent sur le texte en clair.

## Exports

Export de compte (`useAccountExport`) : après le passage du Coffre, `account-export/legacy.ts` déchiffre les `enc:d1:` de `legacy_dossier.intro` et `legacy_item.title/body/location` (AAD depuis le `public_id` de chaque ligne) avec `exportKey()` ; illisible (pas de clé, autre clé, ligne sans `public_id`) → « Chiffré » (`vault.encrypted`). Le serveur retire `dk_wrapped_owner` de l'export.

## Tests

`src/features/legacy/__tests__/` : `crypto` (aller-retour, AAD table/colonne/`publicId`, préfixe, emballage par la DEK, mauvais `publicId`), `secret-check` (positifs et négatifs en 4 langues), `payload` (limites, parties, complétude, ordre, chemins, offre), `legacy-page` (mention, états sans Coffre / fermé / démo, avertissement de secret, titre vide) ; `stores/__tests__/legacy-store` (seuls des chiffrés partent, déchiffrement, Coffre fermé, sans Coffre, `PLAN_REQUIRED`, ordre, suppression avec step-up). Ailleurs : `vault/__tests__/vault-store-key-wrap`, `demo/__tests__/legacy`, `user-settings/account-export/__tests__/legacy-export`, `useAccountExport`, `useShellNav`, `legal-pages`.

## Limites connues (phase 1)

- Dossier du propriétaire seulement : pas de contacts, de demandes, de paires de clés, de pré-remplissage ni de vue imprimable (phases suivantes).
- L'heuristique de secret avertit sans bloquer ; elle peut manquer un secret ou signaler un faux positif.
- Pas vérifié dans le navigateur contre l'API réelle à la livraison de la phase 1 (tests unitaires et démo seulement).
