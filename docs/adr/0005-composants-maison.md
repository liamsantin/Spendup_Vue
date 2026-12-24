# ADR 0005 — Composants maison à la place de Vuetify

- **Statut :** accepted
- **Date :** 2026-12-22

## Contexte

L’interface reposait sur Vuetify 3.12.8 : 51 composants, 181 fichiers `.vue`, 12 thèmes, environ 1 700 classes utilitaires et 655 sélecteurs `.v-*` écrits pour plier la bibliothèque à la charte Spend.Up. Décision prise le 2026-12-15 d’en sortir, avec une exigence : **aucun changement visible ni de comportement** (roadmap : `Spendup_Api/Conception/_Archives/Interface/roadmap-sortie-vuetify.md`).

## Décision

1. **Composants maison** `App<Nom>` (`src/components/shared/`), repris de Vuetify 3.12.8 (licence MIT) et réduits à ce que l’application utilise : même DOM, mêmes props, slots et événements. Pièces internes : `Kit<Nom>`.
2. **Styles maison** : une feuille par composant (`src/scss/components/<nom>.css`), base et classes utilitaires dans `src/scss/_base.scss`. Classes `app-<composant>` (BEM), variables `--app-theme-<couleur>`, classes de thème `app-theme--<NOM>`.
3. **Aucune autre bibliothèque d’interface** : placement et pile des surcouches, piège de focus, thèmes, points de rupture, icônes et textes des composants sont dans le dépôt.
4. **Identité vérifiée par le banc visuel** (`runbooks/visual-bench.md`) : images au pixel près, arbres d’accessibilité, styles calculés et comportements relevés sur la version Vuetify, rejoués après chaque étape.

## Conséquences

### Positives

- Feuilles de style allégées : 0,76 Mo au lieu de 1,12 Mo (0,15 Mo au lieu de 0,19 Mo compressées). Le JavaScript garde sa taille (moins de 1 % d’écart).
- Un composant se lit et se corrige sur place ; plus de mise à jour de bibliothèque qui change l’affichage.
- Un seul vocabulaire (`app-*`), une seule source pour les thèmes, les points de rupture et les textes.

### Négatives / trade-offs

- Environ 24 900 lignes reprises (183 fichiers, dont 8 400 lignes de styles) à maintenir ici (accessibilité, nouveaux navigateurs, versions de Vue).
- Un composant ou une classe utilitaire qui manque est à écrire, pas à importer (`components/composants-maison.md`).
- Les défauts d’origine ont été recopiés tels quels ; leur correction se fait à part.
- Licences à conserver : `reference/licences.md`.

## Alternatives rejetées

- Garder Vuetify et continuer les retouches.
- Une autre bibliothèque d’interface : même dépendance, rendu à refaire.
- Réécrire les composants sans copier : écarts visibles, clavier et accessibilité à réinventer.
- Garder les noms `.v-*` et `--v-theme-*` : ils désigneraient une bibliothèque absente.
