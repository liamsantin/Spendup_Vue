# Runbook — validate & ship

> Relu : 2026-12-14

| Étape          | Commande                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------ |
| Tests          | `npm test`                                                                                                         |
| Bout en bout   | `npm run test:e2e` (Playwright sur la démo, [runbook](e2e-tests.md))                                               |
| Qualité locale | `npm run validate` (= typecheck + lint + format:check + test + build)                                              |
| Dépendances    | `npm audit --audit-level=high` (haute ou critique : bloquant)                                                      |
| Pre-commit     | Husky → lint-staged (ESLint + Prettier sur staged)                                                                 |
| CI             | `.github/workflows/ci.yml` (audit des dépendances, puis validate ; parcours de bout en bout sur les pull requests) |
| Déploiement    | `npm run deploy` depuis le poste, sur `master` ([runbook](deploy-web.md))                                          |

Ne pas merger si `validate`, l’audit ou les parcours de bout en bout échouent. Pas d’API réelle dans les tests unitaires.

Audit en échec : `npm audit fix` (jamais `--force` sans relire ce qu’il change), puis relancer `validate`. Les vulnérabilités modérées ou faibles ne bloquent pas : les suivre, les corriger quand une version compatible sort.

## Release web + desktop Windows

Ordre détaillé : [`tauri-desktop.md` → Publier web + application Windows](tauri-desktop.md#publier-web--application-windows-ordre).

1. `npm audit --audit-level=high` puis `npm run validate`
2. `npm run tauri:publish-msi` (build app + MSI dans `public/downloads/`)
3. Commit du MSI (+ code)
4. Merger sur `master`, puis `npm run deploy` ([`deploy-web.md`](deploy-web.md))

Pour tester le lien de téléchargement en local : **`npm run preview` sert `dist/`, pas `public/`**. Après `tauri:publish-msi`, refaire `npm run build` puis `npm run preview` (détail : [`tauri-desktop.md`](tauri-desktop.md#tester-le-téléchargement-en-local-preview-vs-dev)). En `npm run dev`, le MSI de `public/downloads/` est servi directement.
