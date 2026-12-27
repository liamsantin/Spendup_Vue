# User settings — contrat front

> Code : `src/features/user-settings/`  
> Statut : active · Relu : 2026-12-25  
> Voir aussi : `patterns/app-tabs-shell.md`, `features/auth/contract.md`

## Boundaries

| Couche                 | Détail                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| Routes                 | `/app/parametres/{compte,preferences,notifications,confidentialite,securite,abonnement}` |
| Store                  | `useUserSettingsStore` — settings + draft/baseline + dirty                               |
| Settings API           | `userSettingsApi` → **`fetchWrapper`** — `GET\|PUT\|PATCH /api/settings`                 |
| Compte / 2FA / devices | via **`useAuthStore` / `authApi`** — pas `userSettingsApi`                               |

Nav sidebar **Confidentialité** → `SETTINGS_PATHS.privacy` (`/app/parametres/confidentialite`). La carte visibilité / demandes d’amis / recherche n’est plus sur Préférences. Elle porte aussi `allowDebtReminders` (défaut vrai ; faux : aucun rappel de dette n’arrive, roadmap Échanges, 2026-12-10) et `receiveExchangesFrom` (`paired` / `nobody`, phase 2). Préférences de notification : `pushExchange` (défaut vrai), `emailExchange` (défaut faux, stocké) ; contrats (2026-12-12) : `pushContract` (défaut vrai), `emailContract` (défaut faux), `contractReminderDays` (30, liste 7 à 90).

## Export de compte (art. 28 LPD)

- Carte `AccountExportCard` dans l'onglet Confidentialité, logique dans `useAccountExport`, briques dans `account-export/` (`zip.ts`, `decrypt.ts`, `documents.ts`, `bundle.ts`).
- Appel : `authApi.exportAccount` → `POST /api/auth/me/export` (via `useAuthStore().exportAccount`, `withStepUpRetry`). Un export par heure côté API.
- Réponse : tables et colonnes sous leur **nom SQL** ; champs du Coffre en `enc:v1:`. Déchiffrés dans le navigateur (`vault.decrypt`) avec l'AAD du catalogue : `public_id` de la ligne, ou de la ligne parente pour les tables de détail (`id_dep_asset` → `asset`, `id_dep_tier` → `tier`). Un champ illisible devient `vault.encrypted`.
- Coffre existant sans clé sur l'appareil : `requestPhraseUnlock()` **avant** l'appel (l'export de l'heure n'est pas consommé).
- Fichier : `donnees-AAAA-MM-JJ.zip` (ZIP sans compression, écrit à la main) avec `LISEZMOI.txt`, `donnees.json`, `transactions.csv` (`financial_transaction`, `;` + BOM), `documents/` et `documents/index.csv`.
- PDF (V2, 2026-12-03) : `collectDocuments` charge, un par un, chaque ligne active de `file` (statut `Active`, sans `deleted_at`) par `loadReadablePdf(publicId, { keep: false })` : copie locale de l'app de bureau, sinon `GET /api/files/{id}/content`, puis `vault.decryptPdf`, sans garder de copie dans le dossier synchronisé. Noms sûrs pour Windows, `(2)` en cas de doublon, identifiant public si le nom est illisible. Un échec n'arrête pas l'export : `documents/index.csv` (`;` + BOM) donne pour chaque ligne de `file` le chemin dans l'archive ou la raison (`notActive`, `elsewhere`, `locked`, `missing`, `error`, textes `userSettings.accountExport.documentStatus`). Avancement `Documents n/N` sur le bouton. Au-delà de 65 535 fichiers ou 4 Gio (pas de ZIP64), `ZipTooLargeError`.
- Mode démo : `buildDemoAccountExport()` (`src/features/demo/account-export.ts`) depuis la base démo, sans API ni Coffre ; collection `files` sortie sous le nom `file`, PDF lus dans `fileBlobs` par le handler démo.

## Première connexion

`onboardingSeen` (faux à l'inscription) : `home-page.ts` ouvre `/app/bienvenue` au lieu de la page d'accueil choisie, une seule fois. Voir `features/onboarding/contract.md`.

## State

- `ensureLoaded()` avec mutex (promise partagée).
- PATCH = clés dirty uniquement ; `null` explicite inclus (ex. idle off) ; patch vide = no-op.
- Avant save : clamp `idleLogoutMinutes` (5–10080 ou null), `trustedDeviceDurationDays` (1–365).
- Après save : `applyUserSettingsToRuntime` (i18n/thème) + `notifications.syncRealtimePreference`.
- Langues : `locale` des réglages `fr-CH`, `de-CH`, `it-CH`, `en-US` → locale i18n `fr`, `de-CH`, `it-CH`, `en` (`localeToAppLocale`). Textes dans `src/utils/locales/{fr,en,de,it}.json` (mêmes clés, mêmes variables : `src/utils/locales/__tests__/locales.test.ts`). Allemand et italien gardent la région pour les formats `Intl` suisses. Le suisse-allemand n'a pas de forme écrite standard : l'interface est en allemand standard, conventions suisses (« ss », pas de « ß »).
- Échec `ensureLoaded` dans le guard : non bloquant ; hydrate draft depuis defaults si besoin.
- Réglages d'affichage (`display-preferences.ts`) : le store recopie `locale`, `defaultCurrency`, `hideSensitiveAmounts`, `firstDayOfWeek` (watch synchrone) dans un état réactif lisible hors composant. À utiliser au lieu de valeurs en dur :
    - devise : `userCurrency()` / `currencyOrDefault(c)` (seul repli : `USER_SETTINGS_DEFAULTS.defaultCurrency`) ; les CHF fiscaux (impôts, LaMal) restent en dur ;
    - locale `Intl` : `resolveFormatLocale(locale)` → locale complète des réglages (`fr-CH`, pas `fr` / `fr-FR`) ; le calendrier la lit aussi. Les montants gardent le format unique de la D.A. (`formatSwissNumber`) ;
    - masquage : `formatAccountBalance` / `formatAmountNumber` / `splitAmountParts` rendent `••••` (`reveal` pour forcer l'affichage), `withAmountSign` n'ajoute pas de signe à un montant masqué ;
    - premier jour de semaine : ISO 1–7 ; `isoToWeekdayIndex` pour le calendrier (7 → 0), transmis à `AppDatePicker` ;
    - fuseau : `useTodayYmd(() => settings.current.timezone)` / `todayInTimeZone` (`utils/helpers/today.ts`).
- Composable `useUserPreferences()` : mêmes valeurs en `computed` pour les composants.

## Alertes, calculs et menu (phase 3)

Champs de `UserSettings` (GET complet, PUT complet, PATCH partiel), défauts dans `USER_SETTINGS_DEFAULTS`, bornes dans `PLANNING_SETTING_BOUNDS` / `NAV_MODULE_*` (`types.ts`). Nettoyage et validation dans `planning.ts` (sans dépendance, partagé avec le mode démo).

| Champ                    | Type                           | Défaut | Bornes                                                           | Effet                                                                                                                                                    |
| ------------------------ | ------------------------------ | ------ | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `budgetAlertThreshold`   | entier, %                      | 80     | 50–100                                                           | API : alertes budget, `warning` des budgets d'événement. Front : `budgetProgressTone` → `warn`, note « seuil d'alerte atteint » de la liste des budgets. |
| `lowBalanceThreshold`    | 2 décimales, devise par défaut | 0      | 0–1 000 000 000                                                  | API : `atRisk` / `firstRiskDate` de la prévision calendrier. Front : texte de la carte calendrier du tableau de bord (« sous {montant} » si > 0).        |
| `dueSoonDays`            | entier, jours                  | 7      | 1–60                                                             | API : échéances proches (impôts…). Mode démo : rappels `deadlineSoon` des tranches d'impôt.                                                              |
| `forecastAverageMonths`  | entier                         | 3      | 1–12                                                             | API : moyennes des prévisions, objectifs d'épargne, subsides. Front : textes « moyenne de vos N derniers mois ».                                         |
| `financialMonthStartDay` | entier                         | 1      | 1–28                                                             | Vue Mois et tableau de bord (D8) : voir ci-dessous.                                                                                                      |
| `hiddenModules`          | `string[]`                     | `[]`   | ≤ 30, `^[a-z][a-z0-9-]{0,39}$`, sans doublon, jamais `dashboard` | Menu seulement (D7) : sections retirées de la barre latérale, pages toujours accessibles.                                                                |
| `navOrder`               | `string[]`                     | `[]`   | ≤ 30, même motif, sans doublon                                   | Ordre des sections du menu.                                                                                                                              |

- Lecture : `withSettingsDefaults` (défauts + nettoyage ; une valeur hors bornes reprend le défaut). Envoi : `normalizePlanningSettings` borne les nombres (entier / centime) et nettoie les listes. Les listes sont comparées par valeur (`settingsEqual`, `diffSettings`) et toujours envoyées en tableau (`[]`, jamais `null`).
- Copie réactive (`display-preferences.ts`) : `userBudgetAlertThreshold()`, `userLowBalanceThreshold()`, `userDueSoonDays()`, `userForecastAverageMonths()`, `userFinancialMonthStartDay()`.
- Préférences : ouverte en démo depuis le 2026-12-15 (`OPEN_DEMO_PATHS`, réglages gardés en mémoire par le handler démo, perdus au rechargement) ; parcours e2e `e2e/language.spec.ts`. Cartes `PreferencesPlanningCard` (« Alertes et calculs », champs bornés, erreur hors bornes, ramené dans les bornes en quittant le champ) et `PreferencesModulesCard` (« Modules visibles », un interrupteur par section de `PRIMARY_NAV_SECTIONS`, tableau de bord verrouillé ; Outils absent en démo).
- Menu (`layouts/shell/navOrder.ts`, `useShellNav`) : ordre lu dans `navOrder`, enregistré par `store.patchSettings({ navOrder })` (affichage immédiat, retour à l'ordre serveur en cas d'échec) ; un brouillon des Préférences en cours garde ses autres modifications. Réordonner les sections visibles laisse les masquées à leur place (`mergeVisibleNavOrder`). Plus de localStorage : l'ancienne clé locale est envoyée une fois si `navOrder` serveur est vide, puis supprimée (sinon supprimée sans envoi ; gardée si l'envoi échoue ; pas en démo).
- Mois financier (`features/dashboard/financial-month.ts`, seul helper) : le mois `YYYY-MM` couvre du jour S au jour S-1 du mois suivant ; le mois en cours est le précédent tant que le jour (fuseau des réglages) est avant S. S = 1 : comportement inchangé.

## Invariants

- Merge API : `{ ...USER_SETTINGS_DEFAULTS, ...api }`.
- Prefs push : impactent chips notifications uniquement (voir contrat notifications).
- Persistence Pinia : aucune ; side-effects thème/locale via `app-settings-store` (localStorage).

## Tests critiques

- `stores/__tests__/user-settings-store.test.ts`
- `__tests__/mappers.test.ts`, `mappers.security.test.ts`, `account-profile.test.ts`
- `__tests__/display-preferences.test.ts`, `accounts/__tests__/format-privacy.test.ts`, `demo/__tests__/user-settings.test.ts`
- `__tests__/planning.test.ts`, `layouts/shell/__tests__/navSettings.test.ts`, `dashboard/__tests__/financial-month.test.ts`
- `account-export/__tests__/account-export.test.ts`, `composables/__tests__/useAccountExport.test.ts`, `demo/__tests__/account-export.test.ts`
