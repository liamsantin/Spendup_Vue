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
