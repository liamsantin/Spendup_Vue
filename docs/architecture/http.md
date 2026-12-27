# Couche HTTP

> Helpers : `utils/helpers/axios-helpers.ts`, `fetch-helpers.ts`  
> Auth : `features/auth/contract.md` · Statut : active · Relu : 2026-12-26

## Clients

| Client                                   | Usage                                                            |
| ---------------------------------------- | ---------------------------------------------------------------- |
| `authApi` / `authHttp` (`features/auth`) | `/api/auth/*` — **sans** interceptor refresh (évite les boucles) |
| `fetchWrapper` (`fetch-helpers`)         | API domaine authentifiée + refresh sur 401 + retry               |
| `fetchWrapper.postForm`                  | Multipart (`FormData`) — boundary navigateur, timeout 120 s      |
| `fetchWrapper.getBlob`                   | GET binaire (PDF `/content`, images). 4xx JSON parsé depuis blob |
| `authAxios` / `createApiAxios`           | Instances Axios partagées (ex. blob avatar cross-user)           |

## Enveloppe API

```json
{ "success": true, "message": null, "result": {} }
```

Toujours lire **HTTP status** + `body.success`. Payload métier = `body.result`. JSON camelCase.

**Référence pour le support** : une erreur 5xx porte l'identifiant de la requête (`requestId` du corps, en-tête `X-Request-Id`). `withSupportReference` (`src/utils/errors/support-reference.ts`) l'ajoute au message (`common.supportReference`), dans `fetchWrapper` comme dans l'API d'authentification. Rien sous 500 : l'API n'écrit que ces erreurs dans son journal avec cet identifiant. Le mot « code » reste au code d'assistance, qui ouvre la consultation d'un compte.

Exceptions : réponses **binaires** (`GET /api/files/{id}/content`, avatars uploadés) et **`204`** (pas d’enveloppe).

**Action annulable** : dernier paramètre `{ undoId }` de `delete`, `post` et `put` → en-tête `X-Undo-Id`. Passer par `undoable` (`features/undo/contract.md`), jamais directement.

**Traitement long** : même paramètre, `{ timeout }` en millisecondes, au lieu des 30 s habituelles (import de données : 120 s).

## Refresh & session

1. `ensureAccessToken()` : access absent ou `expiresAt` proche (~30 s) → `refreshSession()`.
2. Mutex : un seul refresh concurrent (partagé store / `fetchWrapper`).
3. 401 domaine → refresh → retry une fois ; sinon `forceReLogin()`.
4. Mode Bearer (`VITE_AUTH_COOKIE_MODE=false`, dev et app de bureau) : header `Authorization` ; refresh `{ refreshToken }` dans le body ; pas de CSRF. Cookie-mode (`true`, **prod web** depuis la bascule « même site », figé dans `.env.app`) : credentials + cookies HttpOnly + CSRF — same-site only.

## Variables

| Variable                | Rôle                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`     | Base API (paths `/api/...`)                                                                                                           |
| `VITE_AUTH_COOKIE_MODE` | `true` = cookies + CSRF (prod web, avec `VITE_AUTH_SAME_SITE_API=true`, figés dans `.env.app`). `false` = Bearer (dev, app de bureau) |
| `VITE_GOOGLE_CLIENT_ID` | GIS — même ID que l’API                                                                                                               |

Les `VITE_*` sont publiques (bundle). Secrets → backend uniquement.
