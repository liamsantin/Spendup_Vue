# Conventions — SCSS

> Voir : `architecture/styling.md` · Relu : 2026-08-13

- Tous les styles dans `src/scss/`, sauf le kit Swiss `assets/glass/` et les tokens `layouts/shell/assets/`.
- Miroir front-pages : `scss/frontpages/` ↔ `components/frontpages/`.
- Admin : `scss/layout/`, `components/`, `pages/`.
- Pas de `.scss`/`.css` dans `components/` ou `features/`.
- Extraire les `<style>` volumineux vers `scss/` (kit `.su-*` → `assets/glass/`).
- Préférer classes existantes (`.su-*`, utilitaires de `scss/_base.scss`) avant d’en créer. Une classe utilitaire absente de `_base.scss` n’a aucun effet : l’y ajouter (test `theme/__tests__/base-css.test.ts`).
