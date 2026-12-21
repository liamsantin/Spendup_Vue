# Catalogue — composants shared

> Code : `src/components/shared/` · Preview : `/components` (dev only)  
> Relu : 2026-08-13

## Règles

| Besoin                          | Composant                                                                                                      | Doc                          |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Feedback / notice               | `AppAlert` — **pas** `v-alert`                                                                                 | `alert.md`                   |
| Case à cocher                   | `AppCheckbox` — **pas** `v-checkbox`                                                                           | `checkbox.md`                |
| Accordion / repliable           | `AppAccordion` — **pas** `v-expansion-panels`                                                                  | `accordion.md`               |
| Modale métier                   | `AppModalBase` — **pas** `v-dialog` brut                                                                       | `modal-base.md`              |
| Modale métier à onglets         | `AppModalTabs`                                                                                                 | `modal-tabs.md`              |
| Page `/app` multi-onglets       | `AppTabsShell`                                                                                                 | `patterns/app-tabs-shell.md` |
| Page `/app` titre + body        | `AppPageShell`                                                                                                 | `patterns/app-page-shell.md` |
| Tout autre composant de Vuetify | Son enveloppe `App<Nom>` (`AppTextField`, `AppButton`, `AppMenu`…) — **jamais** `<v-…>` hors `shared` (eslint) | `vuetify-wrappers.md`        |

Cases et accordéons déjà écrits avec Vuetify brut passent par `AppCheckboxField` et `AppExpansionPanels` (même rendu
qu'avant) ; pour du nouveau code, `AppCheckbox` et `AppAccordion` restent la règle.

Ajouter ici une entrée + fichier `<kebab>.md` pour tout nouveau shared d’usage transverse.
