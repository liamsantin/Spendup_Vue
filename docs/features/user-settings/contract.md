# User settings — contrat front

> Code : `src/features/user-settings/`  
> Statut : active · Relu : 2026-08-13  
> Voir aussi : `patterns/app-tabs-shell.md`, `features/auth/contract.md`

## Boundaries

| Couche                 | Détail                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| Routes                 | `/app/parametres/{compte,preferences,notifications,confidentialite,securite,abonnement}` |
| Store                  | `useUserSettingsStore` — settings + draft/baseline + dirty                               |
| Settings API           | `userSettingsApi` → **`fetchWrapper`** — `GET\|PUT\|PATCH /api/settings`                 |
| Compte / 2FA / devices | via **`useAuthStore` / `authApi`** — pas `userSettingsApi`                               |

Nav sidebar **Confidentialité** → `SETTINGS_PATHS.privacy` (`/app/parametres/confidentialite`). La carte visibilité / demandes d’amis / recherche n’est plus sur Préférences.

## Export de compte (art. 28 LPD)

- Carte `AccountExportCard` dans l'onglet Confidentialité, logique dans `useAccountExport`, briques dans `account-export/` (`zip.ts`, `decrypt.ts`, `documents.ts`, `bundle.ts`).
- Appel : `authApi.exportAccount` → `POST /api/auth/me/export` (via `useAuthStore().exportAccount`, `withStepUpRetry`). Un export par heure côté API.
- Réponse : tables et colonnes sous leur **nom SQL** ; champs du Coffre en `enc:v1:`. Déchiffrés dans le navigateur (`vault.decrypt`) avec l'AAD du catalogue : `public_id` de la ligne, ou de la ligne parente pour les tables de détail (`id_dep_asset` → `asset`, `id_dep_tier` → `tier`). Un champ illisible devient `vault.encrypted`.
- Coffre existant sans clé sur l'appareil : `requestPhraseUnlock()` **avant** l'appel (l'export de l'heure n'est pas consommé).
- Fichier : `donnees-AAAA-MM-JJ.zip` (ZIP sans compression, écrit à la main) avec `LISEZMOI.txt`, `donnees.json`, `transactions.csv` (`financial_transaction`, `;` + BOM), `documents/` et `documents/index.csv`.
- PDF (V2, 2026-12-03) : `collectDocuments` charge, un par un, chaque ligne active de `file` (statut `Active`, sans `deleted_at`) par `loadReadablePdf(publicId, { keep: false })` : copie locale de l'app de bureau, sinon `GET /api/files/{id}/content`, puis `vault.decryptPdf`, sans garder de copie dans le dossier synchronisé. Noms sûrs pour Windows, `(2)` en cas de doublon, identifiant public si le nom est illisible. Un échec n'arrête pas l'export : `documents/index.csv` (`;` + BOM) donne pour chaque ligne de `file` le chemin dans l'archive ou la raison (`notActive`, `elsewhere`, `locked`, `missing`, `error`, textes `userSettings.accountExport.documentStatus`). Avancement `Documents n/N` sur le bouton. Au-delà de 65 535 fichiers ou 4 Gio (pas de ZIP64), `ZipTooLargeError`.
- Mode démo : `buildDemoAccountExport()` (`src/features/demo/account-export.ts`) depuis la base démo, sans API ni Coffre ; collection `files` sortie sous le nom `file`, PDF lus dans `fileBlobs` par le handler démo.

## State

- `ensureLoaded()` avec mutex (promise partagée).
- PATCH = clés dirty uniquement ; `null` explicite inclus (ex. idle off) ; patch vide = no-op.
- Avant save : clamp `idleLogoutMinutes` (5–10080 ou null), `trustedDeviceDurationDays` (1–365).
- Après save : `applyUserSettingsToRuntime` (i18n/thème) + `notifications.syncRealtimePreference`.
- Langues : `locale` des réglages `fr-CH`, `de-CH`, `it-CH`, `en-US` → locale i18n `fr`, `de-CH`, `it-CH`, `en` (`localeToAppLocale`). Textes dans `src/utils/locales/{fr,en,de,it}.json` (mêmes clés, mêmes variables : `src/utils/locales/__tests__/locales.test.ts`). Allemand et italien gardent la région pour les formats `Intl` suisses. Le suisse-allemand n'a pas de forme écrite standard : l'interface est en allemand standard, conventions suisses (« ss », pas de « ß »).
- Échec `ensureLoaded` dans le guard : non bloquant ; hydrate draft depuis defaults si besoin.

## Invariants

- Merge API : `{ ...USER_SETTINGS_DEFAULTS, ...api }`.
- Prefs push : impactent chips notifications uniquement (voir contrat notifications).
- Persistence Pinia : aucune ; side-effects thème/locale via `app-settings-store` (localStorage).

## Tests critiques

- `stores/__tests__/user-settings-store.test.ts`
- `__tests__/mappers.test.ts`, `mappers.security.test.ts`, `account-profile.test.ts`
- `account-export/__tests__/account-export.test.ts`, `composables/__tests__/useAccountExport.test.ts`, `demo/__tests__/account-export.test.ts`
