# Inventaire — environnement

> Fichiers : `.env`, `.env.example` · Relu : 2026-08-13

| Variable                        | Rôle                                                                                                            |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`             | Base API (ex. `http://localhost:5124`)                                                                          |
| `VITE_API_URL`                  | Alias / legacy éventuel — vérifier `.env.example`                                                               |
| `VITE_GOOGLE_CLIENT_ID`         | GIS web — aligné API Web Client ID                                                                              |
| `VITE_GOOGLE_DESKTOP_CLIENT_ID` | OAuth Desktop PKCE (Tauri) — API doit accepter cet `aud`                                                        |
| `GOOGLE_DESKTOP_CLIENT_SECRET`  | Secret Desktop — **natif only** (build.rs / Rust, pas `VITE_`)                                                  |
| `VITE_INFOMANIAK_CLIENT_ID`     | Connexion Infomaniak — même Client ID que l’API ; vide = bouton masqué (masqué aussi en bureau)                 |
| `VITE_AUTH_COOKIE_MODE`         | `true` → cookies HttpOnly + CSRF (**prod web**, figé dans `.env.app`). `false` → Bearer (dev par défaut)        |
| `VITE_AUTH_SAME_SITE_API`       | Prod : `true` atteste que l'API est sous le domaine du site ; requis pour le cookie-mode (figé dans `.env.app`) |
| `VITE_PRICING_PAGE`             | `true`/`1` → page Tarifs                                                                                        |
| `VITE_LEGAL_NOTICE_PAGE`        | `true`/`1` → page Mentions légales (masquée par défaut, lien du pied de page et renvois compris)                |
| `VITE_WINDOWS_APP_DOWNLOAD_URL` | Adresse de l’installeur Windows ; absent → `/downloads/SpendUp-Setup-x64.msi`                                   |
| `VITE_APP_ENV`                  | `development` → routes `devOnly`                                                                                |
| `VITE_SUBSCRIPTION_MOCK`        | `false` → API réelle `/api/subscription`. Sinon (ou absent) → mock mémoire (backend à venir)                    |

**CORS Tauri :** l’origine WebView (dev `http://localhost:5173`, prod selon bundle) doit figurer dans `Cors:AllowedOrigins` API.

Toutes les `VITE_*` sont injectées dans le bundle (publiques). Un secret ne porte jamais ce préfixe, et le code lit chaque variable par son nom (`import.meta.env.VITE_X`) : `import.meta.env` pris en entier copie tout le `.env` dans le bundle (test : `src/utils/helpers/__tests__/env-exposure.test.ts`).  
`.env` local hors Git ; `.env.example` commité.
