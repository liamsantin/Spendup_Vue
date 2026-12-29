# Fichiers (PDF) — contrat front

> Code : `src/features/files/`  
> Statut : active · Relu : 2026-09-09  
> Voir aussi : `architecture/http.md`, `patterns/app-page-shell.md`, `features/transactions/contract.md`

## Boundaries

| Couche | Détail                                                                                                                       |
| ------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Route  | `/app/gestion/files` + `/app/gestion/files/:publicId` (aperçu **pleine page** dans le shell, pas de modale) → `AppFilesPage` |
| Nav    | Sidebar **Gestion** → sous-menu **Fichiers**                                                                                 |
| Store  | `useFilesStore` (state · crud · lifecycle ; pas de realtime V1)                                                              |
| API    | `filesApi` via **`fetchWrapper`** (JSON) + `postForm` / `getBlob`                                                            |
| Cloud  | Bucket Infomaniak **privé** — le front ne parle jamais au stockage, seulement à l’API                                        |

Owner only **pour la bibliothèque** (`GET /api/files`). Un autre user ou un `publicId` inconnu / soft-deleted → **404** (pas 403). Pas de corbeille / restore en V1.

**Contenu / métadonnées d’un PDF** (`GET /api/files/{id}` et `…/content`) :

- Owner → toujours OK.
- Co-détenteur **viewer+** d’une transaction à laquelle le PDF est lié → OK (même s’il n’apparaît pas dans `GET /api/files`).
- Sinon → **404**.

Avatar : **contrat inchangé** (`PUT/POST/GET/DELETE /api/auth/me/avatar`, `GET /api/users/{id}/avatar`). `profilePicture` catalogue `/avatar/…` = asset local ; hash 64 hex = blob `GET …/avatar` ; `null` = placeholder. L’avatar **n’entre pas** dans le quota fichiers.

## HTTP `/api/files`

Auth identique au reste : `Authorization: Bearer` **ou** cookie `spendup_access`. JSON camelCase, enveloppe standard — **sauf** `GET …/content` (PDF brut) et `DELETE` (`204` vide).

| Méthode | Endpoint                        | Notes                                                                                                                                                  |
| ------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET     | `/api/files?page=&pageSize=`    | `page` ≥ 1 (défaut 1), `pageSize` 1–200 (défaut **50**)                                                                                                |
| GET     | `/api/files/usage`              | Quota blobs PDF **uniques** (hors avatar, hors soft-delete). Ne pas dériver de la liste paginée                                                        |
| GET     | `/api/files/{publicId}`         | Métadonnées                                                                                                                                            |
| GET     | `/api/files/{publicId}/content` | PDF brut, `Content-Type: application/pdf`. **Toujours** `fetch` → blob URL, affichée dans la page (visionneuse native du navigateur, pas de modale)    |
| POST    | `/api/files`                    | `multipart/form-data`, champ **`file`**. Ne pas forcer `Content-Type`                                                                                  |
| PATCH   | `/api/files/{publicId}`         | JSON partiel (`nameOriginal`, `description`, `documentDate`, `clearDocumentDate`)                                                                      |
| GET     | `/api/files/to-open`            | Mes fichiers du Coffre devenus la pièce d’un élément du foyer ou d’une déclaration commune (`publicIds`) : à ouvrir, voir `features/vault/contract.md` |
| POST    | `/api/files/{publicId}/open`    | `multipart/form-data` : `file` (contenu déchiffré), `name`, `description`. Remplace le contenu scellé ; même identifiant, mêmes liens                  |
| DELETE  | `/api/files/{publicId}`         | `204` sans body. Soft-delete. **400** si encore lié à une transaction (« Déliez-le d'abord. »)                                                         |

Le même PDF uploadé deux fois = **deux lignes** (`publicId` différents, même `sha256Hash`). Un second blob identique **ne consomme pas** plus de quota (`fileCount` peut dépasser `uniqueBlobCount`). `publicId` = clé Vue / route. Ne pas utiliser `sha256Hash` comme id.

Pas d’URL S3 dans le JSON.

**Coffre (périmètre étendu, offre `plus`)** — voir `features/vault/contract.md` : le PDF est chiffré dans le navigateur avant le `POST` (`encrypted=true`, champ `publicId` choisi par le client, nom déjà chiffré `enc:v1:` dans le multipart), `description` part chiffrée par `PATCH`, `FileDto.encrypted` signale un contenu à déchiffrer à la lecture (`loadReadablePdf`). Un fichier chiffré n’est pas dédupliqué par le serveur.

`GET /api/files/usage` → `FileUsage` : `usedBytes`, `quotaBytes`, `remainingBytes`, `isUnlimited`, `fileCount`, `uniqueBlobCount`. Plafond config `FileStorage:DefaultQuotaBytes` (**100 Mo** par défaut). `quotaBytes: 0` + `isUnlimited: true` = pas de plafond.

## Validation UI (avant envoi)

| Règle                                         | Message (400 API si contourné)                            |
| --------------------------------------------- | --------------------------------------------------------- |
| PDF uniquement (magic bytes `%PDF`)           | 400                                                       |
| Taille max **10 Mo** (`10485760`) par fichier | 400                                                       |
| Nouveau blob qui ferait dépasser le quota     | « Quota de stockage dépassé. »                            |
| Champ manquant / vide                         | « Fichier PDF requis. »                                   |
| Rate-limit 30 uploads / user / heure          | « Trop d'uploads de fichiers. Réessayez dans une heure. » |
| `nameOriginal` présent mais vide              | « Le nom du fichier est obligatoire. »                    |
| `description` `""` / whitespace               | envoyé `null` (efface)                                    |
| `clearDocumentDate: true`                     | gagne sur `documentDate`                                  |

Côté UI, si `file.size > remainingBytes` (et quota non illimité), on n’envoie pas : estimé sans hash client — un doublon peut encore être accepté par l’API. Le serveur reste la source de vérité.

Justificatifs de transaction : upload ici, **lien** via `POST /api/transactions/{id}/files` (voir `features/transactions/contract.md`). Détacher une pièce ≠ supprimer le PDF. Delete Fichiers refusé tant que le fichier est lié.

Hors V1 : restore, fiscalité, autres mime types.

## Store

- Une liste paginée + index `knownById`. TTL 30 s. `loadMore()` page suivante.
- `usage` chargé au montage de l’écran Fichiers via `GET /api/files/usage` — **jamais** en sommant `items[].sizeBytes`.
- Recherche UI (`?q=`) et tri (`?sort=`) **côté client** sur les pages chargées.
- Upload : `FormData` + progression optionnelle. Après succès **ou** 400 quota → refetch usage. PATCH métadonnées : pas de refetch usage.
- DELETE 204 → retrait de la ligne + refetch usage. 404 → message neutre + retrait local (pas de refetch usage). 400 fichier encore lié → message i18n, **la ligne reste**, pas de refetch usage.
- `reset()` au logout (`clearSession`).

## Contenu lu sur l'appareil (lot 4, phase 7, décision D2)

- **Au dépôt** : le dernier fichier envoyé est analysé sur l'appareil (`content-index/analyze.ts`, couche texte d'un PDF seulement ; un scan ou une photo est lu par OCR sur clic « Lire le texte »). `ocr/classify.ts` reconnaît le type (15 types, libellés fr, de, it, en, pondérés, mots entiers) et propose dossier, nom (`type émetteur date.ext`) et date. `FileDocumentSuggestion` montre la proposition : « Appliquer » fait le PATCH habituel (la date déjà saisie est gardée), le lien ouvre l'écran du lecteur (`content-index/destinations.ts`). Rien sans clic.
- **Dossiers** : le type reconnu sert de dossier (filtre de la liste). Il n'existe que dans l'index de l'appareil : aucune colonne ni endpoint.
- **Index** (`content-index/index-db.ts`, `content-index-store.ts`) : IndexedDB `spendup-file-index`, par compte ; mémoire en démo. Texte réduit, numéros AVS, de carte et de compte masqués, coupé à 100 000 caractères. Fichier du Coffre : type et texte chiffrés ensemble (`vault.sealLocalText`, AAD `file:content_index:<publicId>`) ; Coffre fermé, rien n'est gardé ni lisible.
- **Suit le fichier** : effacé à la suppression (`deleteFile`), élagué quand la liste complète d'un dossier ne contient plus le fichier, effacé à la déconnexion (`clearSession`), compris dans l'export de compte (`documents/recherche.json`). Jamais envoyé.
- **Recherche** : `matchesFileSearch(file, q, foldedContent)` cherche chaque mot dans le nom, la description, la date ou le texte indexé. « Préparer la recherche dans le contenu » lit un à un les fichiers chargés pas encore indexés (couche texte, annulable) ; « Lire les scans et photos » relit par OCR ceux indexés sans texte (`readUnread`, annulable).
- **Rattacher** (`content-index/attach-targets.ts`) : la proposition charge sur clic les éléments existants du type cible (transactions autour de la date du document, charges récurrentes actives, comptes possédés, dettes, déclarations d'impôt ouvertes ; 50 au plus) et lie le fichier par l'endpoint de justificatifs de l'élément (`/api/transactions/{id}/files`, `/api/recurring-expenses/{id}/files`, `/api/attachments/{account|liability}/{id}/files`, `/api/tax-returns/{id}/documents` sans ligne). Aucun nouvel endpoint.
