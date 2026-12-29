# Coffre (chiffrement dans le navigateur) — contrat front

> Code : `src/features/vault/`  
> Statut : active (étapes 5b, 5c et 5c bis : `publicId` client, version en chaîne) · Relu : 2026-12-24  
> Voir aussi : `features/legacy/contract.md`, `features/auth/contract.md`, `features/user-settings/contract.md`, `features/accounts/contract.md`, `features/tiers/contract.md`, `features/assets/contract.md`, `features/files/contract.md` · côté API : `Spendup_Api/Docs/Features/security/feature-vault.md`, `Docs/security/cartographie-chiffrement.md`

## Boundaries

| Couche    | Détail                                                                                                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Store     | `useVaultStore` : clés d’usage (mémoire + IndexedDB), état serveur, chiffrement / déchiffrement, migration, secours, désactivation          |
| Crypto    | `crypto.ts` (WebCrypto seulement), `file-content.ts` (PDF), `recovery-code.ts`, `base64url.ts`                                              |
| Catalogue | `catalog.ts` : **seule** liste des tables / colonnes chiffrables et de leur périmètre, alignée sur `Application/Vault/VaultCatalog.cs`      |
| API       | `vaultApi` (`/api/vault*`), `authApi.resetPasswordVaultParams`, champs `vault` / `vaultWrap` des routes auth                                |
| UI        | `components/VaultHost.vue` monté dans `FullLayout` (bandeaux et dialogues), carte **Coffre** de Sécurité, formulaire de réinitialisation    |
| Écrans    | `accounts/vault-fields.ts`, `assets/vault-fields.ts`, `tiers/vault-fields.ts`, `files/vault-fields.ts` : nomment les colonnes, rien d’autre |

Le serveur ne fait aucune cryptographie. Le front chiffre des champs listés au catalogue et des PDF ; tout le reste part en clair comme avant.

## Modèle cryptographique

| Élément              | Choix                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| DEK                  | AES-256-GCM, 32 octets aléatoires, importée **non extractible**, gardée dans IndexedDB (`spendup-vault`) par utilisateur               |
| KEK                  | PBKDF2-SHA-256, 600 000 itérations, sel 16 octets ; secret = mot de passe **ou** phrase de Coffre **ou** code de récupération          |
| Emballage DEK        | AES-GCM, `base64url(iv[12] ‖ chiffré ‖ tag[16])`                                                                                       |
| Champ                | `enc:v1:<base64url(iv ‖ chiffré ‖ tag)>`, AAD `table:colonne:publicId` (`vaultAad`)                                                    |
| Empreinte IBAN       | HMAC-SHA-256 avec clé HKDF(DEK, info `blind-index`), `h:` + 43 base64url, envoyée dans `ibanFingerprint`                               |
| Contenu PDF          | octets bruts `iv ‖ chiffré ‖ tag` (pas de préfixe), AAD **`file:content:<publicId>`** (repli lecture `file:content`), `encrypted=true` |
| Version de ligne     | chaîne opaque renvoyée telle quelle par les lots (ticks en décimal : un nombre JSON serait arrondi)                                    |
| Code de récupération | 8 × 4 caractères (alphabet sans 0/O/1/I/L), 130 bits, montré une fois ; normalisé (majuscules, sans tirets) avant PBKDF2               |

Les octets de la DEK ne sont en mémoire que le temps d’un (dé)ballage, puis mis à zéro. Une DEK non extractible ne peut pas être ré-emballée depuis l’appareil : tout ré-emballage part d’un emballage serveur et d’un secret saisi.

**Emballage de clés tierces** : `wrapKeyBytes(aad, bytes)` / `unwrapKeyBytes(aad, wrapped)` (store) emballent des octets bruts avec la DEK, au même format que l’emballage de la DEK (`base64url(iv ‖ chiffré ‖ tag)`, sans préfixe), sous l’AAD donnée ; `null` si le Coffre est fermé ou si l’emballage ne s’ouvre pas (jamais d’exception). Primitives `sealBytes` / `openBytes` dans `crypto.ts`. Usages : la clé du dossier pour les proches (`features/legacy/contract.md`, AAD `legacy_dossier:dk_wrapped_owner:<publicId>`) et la clé privée personnelle (AAD `user_vault:private_key_wrapped:<userPublicId>`) ; les tables du dossier (`enc:d1:`) ne sont **pas** au catalogue.

**Paire de clés personnelle** (`keypair.ts`, Transmission phase 4) : ECDH P-256 ; publique brute (65 octets) envoyée en clair, privée PKCS#8 scellée par la DEK (`PUT /api/vault/keypair`, `vaultApi.setKeyPair`). `ensureKeyPair()` (une exécution à la fois, ne lance jamais) la crée si le Coffre est ouvert, actif et n'en a pas : appelée par `bootstrap`, après l'ouverture, l'inscription, la création et la remise à zéro. `openPrivateKey()` rend la clé privée importée non extractible. Enveloppe pour un destinataire : `sealForRecipient` / `openFromSender` (`clé éphémère ‖ iv ‖ chiffré ‖ tag`, ECDH → HKDF-SHA-256 → AES-256-GCM, AAD donnée) ; empreinte `keyFingerprint`. Remplacer une clé existante exige un step-up côté API et n'est jamais fait par le front.

## Catalogue (`catalog.ts`)

| Table                 | Socle (`core`)                         | Étendu (`extended`)                                      | Champs Vue                                                                                                                                            |
| --------------------- | -------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account`             | `iban` (+ empreinte), `account_number` |                                                          | `Account.iban`, `accountNumber`                                                                                                                       |
| `vehicle_asset`       | `immatriculation`, `chassis_number`    |                                                          | `Asset.vehicle.plate`, `chassisNumber`                                                                                                                |
| `crypto_asset`        | `wallet_address`                       |                                                          | `Asset.crypto.walletAddress`                                                                                                                          |
| `valuable_item_asset` | `serial_number`                        | `storage_location`                                       | `Asset.valuableItem.serialNumber`, `storageLocation`                                                                                                  |
| `real_estate_asset`   |                                        | `address_line1`, `address_line2`, `postal_code`, `ville` | `Asset.realEstate.details.addressLine1/2`, `postalCode`, `city`                                                                                       |
| `asset`               |                                        | `notes`                                                  | `Asset.notes`                                                                                                                                         |
| `tier`                |                                        | `email`, `phone`, `website`, `notes`                     | `Tier.email`, `phone`, `website`, `notes`                                                                                                             |
| `tier_person`         |                                        | `first_name`, `name`                                     | `Tier.person.firstName`, `lastName`                                                                                                                   |
| `tier_company`        |                                        | `vat_number`, `company_registration_number`              | `Tier.company.vatNumber`, `companyRegistrationNumber`                                                                                                 |
| `file`                |                                        | `name_original`, `description` (+ contenu)               | `FileDto.nameOriginal`, `description`, `encrypted`                                                                                                    |
| `attachment`          |                                        | `name_fichier`                                           | migration seulement (pas d’écran)                                                                                                                     |
| `tax_return`          | `vn`, `partner_vn`, `taxpayer_number`  | `official_name`, `first_name`, `partner_*`, `notes`      | `TaxReturn.person1/2.vn`, `officialName`, `firstName`, `taxpayerNumber`, `notes` (`features/tax/vault-fields.ts`, branché dans `features/tax/api.ts`) |

Règle unique, dans le store : `encrypt(table, colonne, publicId, valeur)` chiffre si le Coffre est ouvert, si la colonne est au catalogue et si `allowedScope` couvre son périmètre ; sinon la valeur part en clair. Le **socle** ne dépend que des clés (un état serveur indisponible ne remet jamais un IBAN en clair) ; l’**étendu** exige `GET /api/vault` (`allowedScope: extended`, offre `plus`). `decrypt` relit tout `enc:v1:` ; un échec renvoie `{ ok: false }` et l’écran affiche « Illisible » (`vault.unreadable`), sans jamais montrer le chiffré. Les colonnes sans champ Vue (châssis, portefeuille, série, lieu de stockage) sont couvertes par la migration mais pas par les formulaires : à faire quand les écrans existeront.

**Éléments communs : en clair** (2026-12-28). Un compte, un tiers, un bien ou un fichier du foyer (`isFamily`, ou `family: true` à la création) et une déclaration d’impôts commune (`joint`) partent en clair : les autres membres n’ont pas la clé, et l’API refuse un chiffré. Le choix est fait par l’appelant (`accounts-crud`, `tiers-crud`, `assets-crud`, `files-crud`, `taxApi.update`), pas par le store. Mise en commun d’un compte : `openForFamily(account)` (`accounts/vault-fields.ts`) joint l’IBAN et le numéro déchiffrés à `accountsApi.moveToFamily` ; Coffre fermé, le champ est omis et l’API demande de l’ouvrir. Testé : `vault/__tests__/household-in-clear.test.ts`.

**Pièces jointes d’un élément du foyer : en clair, nom et contenu** (2026-12-28). Concerne un bien (entretiens et documents compris), un tiers, une récurrence, un crédit et une opération dont un compte est commun. Même règle pour les pièces d’une déclaration d’impôts commune (`joint`) et le PDF de ses décisions, lus par ses deux adultes seulement : `TaxDocumentsSection` et `TaxAssessmentsSection` les ouvrent. Les pièces privées à chacun (contrat, dette entre amis, événement, compte) et celles d’une déclaration personnelle restent chiffrées.

- **Envoi** depuis un élément du foyer : `uploadFile(file, onProgress, { household: true })` part en clair, dans les fichiers personnels.
- **Fichier du Coffre déjà là** : l’API répond 409 `details.reason = "file_sealed"` avec `filePublicId`. `attachReadable` (`files/household-pieces.ts`), posé sur tous les appels qui joignent un fichier, l’ouvre (`filesStore.openForHousehold` → `POST /api/files/{id}/open`) puis refait l’appel. Coffre fermé : le message de l’API remonte.
- **Compte mis en commun** : `startBackgroundMigration` appelle ensuite `openHouseholdPieces`, qui ouvre un à un les fichiers de `GET /api/files/to-open`. Ce qui échoue est repris à la prochaine ouverture du Coffre. Chaque personne n’ouvre que ses propres fichiers.
- **Renommer** une pièce du foyer (`FileDto.isHouseholdPiece`) : nom et description en clair. Après chaque rattachement, la bibliothèque déjà chargée est relue (`invalidateAllLists`), pour connaître ce lien.
- **Détachée**, elle garde un contenu en clair ; son nom est chiffré de nouveau par la migration.
- Testé : `files/__tests__/household-pieces.test.ts`, `files/sync/__tests__/sync-store-opened.test.ts`, `attachments/__tests__/household-panel.test.ts`, `tax/__tests__/joint-readonly.test.ts`.

## Cycle de vie côté Vue

| Moment                                         | Ce que fait le front                                                                                                                                                                                                                                                          |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inscription (mot de passe)                     | `prepareRegistration` → `vault` dans `POST /api/auth/register` → `commitRegistration` garde les clés sur l’appareil                                                                                                                                                           |
| Connexion mot de passe                         | `unlockWithPassword` : clés de l’appareil, sinon `GET /api/vault` + déballage ; après 2FA, le mot de passe est gardé en mémoire le temps du code                                                                                                                              |
| Connexion Google                               | clés de l’appareil ; sinon `requestPhraseUnlock` → `VaultHost` ouvre **« Ouvrir le Coffre »** (phrase) si un Coffre existe ; « Plus tard » = app en clair                                                                                                                     |
| Compte Google sans Coffre                      | proposition discrète, **une fois** (`localStorage spendup.vault.setupHint.<userId>`), et bouton **Définir une phrase de Coffre** dans Sécurité → `createWithSecret` → `POST /api/vault` (step-up via dialogue existant)                                                       |
| Compte ancien sans Coffre                      | Sécurité → **Activer le Coffre** (mot de passe) → `POST /api/vault`                                                                                                                                                                                                           |
| Migration                                      | `runVaultMigration` : lots `GET/POST /api/vault/migrate`, **toutes tables**, `encrypt` et `decrypt`, 409 → relecture du lot, `complete` quand plus rien ; aussi au changement d’offre (vers le bas : les champs étendus reviennent en clair par les mêmes lots)               |
| Changement de mot de passe                     | `rewrapForPassword(secret actuel, nouveau)` → `vaultWrap` ; secret = mot de passe, ou **phrase de Coffre** pour un compte Google qui pose son premier mot de passe (champ dédié du modal) ; sans Coffre : `vault` (création silencieuse)                                      |
| Mot de passe oublié                            | `ResetPasswordForm` : `POST /api/auth/reset-password/vault` `{ token }` (saisie manuelle : appel après 400 ms de pause) ; code saisi → `rewrapWithRecoveryCode` → `vaultWrap` ; sans code → avertissement + case à cocher obligatoire, envoi sans `vaultWrap`                 |
| Coffre verrouillé (`dekWrappedPassword: null`) | `unlockWithPassword` → `lost` ; bandeau `VaultHost` + carte Sécurité : **Restaurer avec le code** (`restoreWithRecoveryCode` → `PUT /api/vault/password-wrap`, même sel) ou **Remettre à zéro** (`resetVault` → `POST /api/vault/reset`, Coffre neuf)                         |
| Désactivation                                  | `disableVault` : `POST /api/vault/disable` → lots `decrypt` jusqu’à `pendingCount = 0` → `DELETE /api/vault` ; une valeur illisible bloque avant le DELETE (`VAULT_PENDING`), l’erreur de l’API est affichée telle quelle ; reprise possible (« Reprendre la désactivation ») |
| Déconnexion / inactivité / 401                 | `lock()` : clés effacées (mémoire + IndexedDB), état oublié                                                                                                                                                                                                                   |

Step-up : les dialogues envoient le mot de passe comme preuve quand c’est lui le secret ; pour une phrase (Google), `withStepUpRetry` ouvre le dialogue step-up existant (OTP / jeton Google).

## Écriture d’une entité : `publicId` choisi par le client

L’AAD a besoin du `publicId`. Création d’un compte, d’un actif ou d’un tiers avec un champ chiffrable en clair et un Coffre ouvert : le client tire un GUID (`generatePublicId`, format `8-4-4-4-12` minuscules), chiffre avec cet AAD et envoie tout en **un seul `POST`** avec `publicId` dans le corps. Un 409 `CONFLICT` (identifiant déjà pris) fait retirer un identifiant et rechiffrer (`withFreshPublicId`, trois nouveaux tirages). Sans Coffre ouvert ou sans champ chiffrable : `POST` sans `publicId`, le serveur le génère comme avant (`needs*VaultWrite`). Plus de PUT après création, plus de PATCH après upload.

## PDF (périmètre étendu)

- Upload (`files-crud.uploadWithVault`) : `publicId` tiré localement, `vault.encryptPdf(file, publicId)` chiffre le contenu (AAD `file:content:<publicId>`) et le nom (`file:name_original:<publicId>`, envoyé comme nom du fichier multipart), puis `POST /api/files` avec `encrypted=true` et le champ `publicId` ; 409 `CONFLICT` → nouvel identifiant et rechiffrement. Un `publicId` fourni désactive la déduplication serveur.
- Lecture : `loadReadablePdf(publicId)` télécharge, détecte `%PDF` (clair) sinon déchiffre avec l’AAD `file:content:<publicId>`, puis **replie sur l’AAD historique `file:content`** pour les PDF envoyés avant cette règle ; blob URL `blob:` créée par `useFileContentUrl`, révoquée au `reset` / unmount ; Coffre fermé → `FileContentLockedError` affichée dans l’aperçu.
- Déduplication serveur désactivée pour un fichier chiffré (deux chiffrements d’un même PDF diffèrent) ; quota inchangé.

## Exports

CSV des tiers et des fichiers : valeurs déchiffrées quand le Coffre est ouvert ; un `enc:v1:` résiduel sort marqué **« Chiffré »** (`sensitiveExportValue`, `vault.encrypted`), jamais tel quel. Les autres exports (transactions, récurrences, moyens de paiement, échéances) ne portent aucun champ du catalogue.

## Affichage

Dans le formulaire d’un tiers, un champ illisible est vide et gardé tel quel à l’enregistrement (`features/tiers/contract.md`).

`Illisible` (`vault.unreadable`) pour un chiffré qu’on n’ouvre pas (clé absente, autre ligne), `Chiffré par le propriétaire` (`vault.foreign`) pour un compte partagé. Appliqué : listes de comptes, tiers (tableau et ligne mobile), fichiers (tableau, ligne), détail d’actif (plaque, notes), détail de bien (adresse), pièces jointes des transactions / récurrences / biens.

## Tests

`src/features/vault/__tests__/` : `crypto`, `recovery-code`, `recovery-rewrap` (dérivation par code, ré-emballage), `catalog` (AAD, périmètres), `migration` et `migration-tables` (multi-tables, changement d’offre, désactivation, 409), `file-content`, `vault-store`, `vault-store-lifecycle` (phrase, secours, remise à zéro, désactivation), `vault-store-key-wrap` (emballage de clés tierces). `public-id` (format, relance sur 409). Par écran : `accounts`, `tiers`, `files` `__tests__/vault-fields.test.ts`.

## Limites connues (5c)

- Le flux « mot de passe oublié » n’a pas pu être exercé de bout en bout en local (l’API de dev n’envoie pas d’e-mail) : la dérivation et le ré-emballage sont couverts par les tests unitaires ; le formulaire a été vérifié sans Coffre (jeton invalide → aucun bloc Coffre).
- Les noms de fichiers lus hors du store `files` (pièces jointes d’une transaction, documents d’un bien, récurrences) sont déchiffrés à l’affichage par `files/file-name-display.ts` (cache réactif, catalogue `file.name_original`) ; la recherche plein texte des transactions ne voit pas ces noms en clair.
- `useAccountUsernameChange` (nom d’utilisateur + premier mot de passe en une fois) ne demande pas la phrase de Coffre : un compte Google **avec** phrase passant par là reçoit le 400 de l’API (« ré-emballé avec le nouveau mot de passe ») ; passer par le modal **Définir un mot de passe**, qui la demande.
- Champ du catalogue sans écran Vue : `attachment.name_fichier` (migration seulement).
