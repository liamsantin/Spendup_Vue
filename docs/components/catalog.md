# Catalogue — composants shared

> Code : `src/components/shared/` · Preview : `/components` (dev only)  
> Relu : 2026-08-13

## Règles

| Besoin                    | Composant                                            | Doc                          |
| ------------------------- | ---------------------------------------------------- | ---------------------------- |
| Feedback / notice         | `AppAlert`                                           | `alert.md`                   |
| Case à cocher             | `AppCheckbox`                                        | `checkbox.md`                |
| Accordion / repliable     | `AppAccordion`                                       | `accordion.md`               |
| Modale métier             | `AppModalBase`                                       | `modal-base.md`              |
| Modale métier à onglets   | `AppModalTabs`                                       | `modal-tabs.md`              |
| Page `/app` multi-onglets | `AppTabsShell`                                       | `patterns/app-tabs-shell.md` |
| Page `/app` titre + body  | `AppPageShell`                                       | `patterns/app-page-shell.md` |
| Chargement d’une zone     | `AppLoading`                                         | `composants-maison.md`       |
| Tout autre composant      | `App<Nom>` (`AppTextField`, `AppButton`, `AppMenu`…) | `composants-maison.md`       |

Pour du nouveau code : `AppCheckbox` et `AppAccordion`. `AppCheckboxField` et `AppExpansionPanels` servent aux écrans qui les
emploient déjà.

Ajouter ici une entrée + fichier `<kebab>.md` pour tout nouveau shared d’usage transverse.
