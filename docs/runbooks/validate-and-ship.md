# Runbook — validate & ship

> Relu : 2026-12-03

| Étape          | Commande                                                                    |
| -------------- | --------------------------------------------------------------------------- |
| Tests          | `npm test`                                                                  |
| Qualité locale | `npm run validate` (= typecheck + lint + format:check + test + build)       |
| Dépendances    | `npm audit --audit-level=high` (haute ou critique : bloquant)               |
| Pre-commit     | Husky → lint-staged (ESLint + Prettier sur staged)                          |
| CI             | `.github/workflows/ci.yml` (audit des dépendances, puis validate)           |
| Déploiement    | `.github/workflows/deploy.yml` sur push `master` ([runbook](deploy-web.md)) |

Ne pas merger si `validate` ou l’audit échoue. Pas d’API réelle dans les tests unitaires.

Audit en échec : `npm audit fix` (jamais `--force` sans relire ce qu’il change), puis relancer `validate`. Les vulnérabilités modérées ou faibles ne bloquent pas : les suivre, les corriger quand une version compatible sort.

## Release web + desktop Windows

Ordre détaillé : [`tauri-desktop.md` → Publier web + application Windows](tauri-desktop.md#publier-web--application-windows-ordre).

1. `npm audit --audit-level=high` puis `npm run validate`
2. `npm run tauri:publish-msi` (build app + MSI dans `public/downloads/`)
3. Commit du MSI (+ code)
4. Merger sur `master` : le site web se déploie tout seul ([`deploy-web.md`](deploy-web.md))

Pour tester le lien de téléchargement en local : **`npm run preview` sert `dist/`, pas `public/`**. Après `tauri:publish-msi`, refaire `npm run build` puis `npm run preview` (détail : [`tauri-desktop.md`](tauri-desktop.md#tester-le-téléchargement-en-local-preview-vs-dev)). En `npm run dev`, le MSI de `public/downloads/` est servi directement.
