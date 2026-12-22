# Enveloppes de Vuetify (`App<Nom>`)

> Code : `src/components/shared/<dossier>/App<Nom>.vue` · Fabrique : `src/components/shared/vuetify-wrapper/wrapVuetify.ts`  
> Test : `src/components/shared/__tests__/vuetify-wrappers.test.ts` · Catalogue : `catalog.md`  
> Écrit le 2026-12-21 (sortie de Vuetify, phase 2 ; roadmap : `Spendup_Api/Conception/Interface/roadmap-sortie-vuetify.md`)

## Règle

Hors de `src/components/shared/`, aucun composant de Vuetify ne s'écrit directement (`<v-…>`, `<V…>`) et `vuetify` ne
s'importe pas : règle eslint `app/vuetify-dans-les-enveloppes` (seuls `src/plugins/vuetify.ts` et les tests en sont
exemptés). On importe l'enveloppe à la place :

```vue
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

<AppTextField v-model="montant" hide-details suffix="CHF" />
```

Textes de Vuetify (calendrier, libellés ARIA) : `useVuetifyText()` (`src/components/shared/locale-provider/useVuetifyText.ts`).

## Fonctionnement

Chaque enveloppe est faite par `wrapVuetify(nom, composant)` et rend le composant de Vuetify exactement comme s'il était
écrit dans la page (même HTML, vérifié par le test) :

- props, attributs, classes, styles et écouteurs passent bruts, sans déclaration ni conversion (un `hide-details` nu reste
  celui de Vuetify ; les défauts globaux de `src/plugins/vuetify.ts` s'appliquent) ;
- slots passés tels quels ;
- l'identifiant `scoped` du parent est redonné au composant : Vuetify le recopie sur ce qu'il rend hors de sa racine
  (surcouches téléportées, voile du tiroir), donc les styles `scoped` des pages s'y appliquent comme avant ;
- une `ref` posée sur l'enveloppe donne l'instance intérieure (`$el`, `focus`, `validate`…) ;
- le type est celui du composant de Vuetify : les pages gardent la vérification de types.

L'API à reproduire quand l'intérieur sera remplacé (phases 3 à 6) est celle que le code utilise : relevé ci-dessous,
mesuré le 2026-12-21 sur les usages directs migrés (hors `src/components/shared`).

## Composants maison (phase 3)

Depuis la phase 3 (2026-12-21), ces composants ne passent plus par Vuetify : `AppSpacer`, `AppLabel`, `AppDivider`,
`AppContainer`, `AppRow`, `AppCol`, `AppSheet`, `AppIcon`, `AppImage`, `AppAvatar`, `AppBadge`,
`AppProgressLinear`, `AppProgressCircular`, `AppCard`, `AppCardText`, `AppButton`, `AppToolbar`, `AppList`,
`AppListItem`, `AppListItemTitle`, et l'intérieur de `AppChip`, `AppAlert` et `AppBreadcrumb` (`KitChip`,
`KitAlert`, `KitBreadcrumbs`).

- Copie fidèle de Vuetify 3.12.8 (licence MIT) : même HTML, mêmes classes `v-…`, mêmes props, slots et événements ;
  fonctions de rendu en TypeScript, outils communs dans `src/components/shared/kit/` (défauts, thème, couleurs, lien,
  onde, observateurs, transitions, groupes, arborescence de liste).
- Styles : chaque composant importe la feuille compilée de Vuetify (`vuetify/lib/components/V…/V….css`), dans l'ordre où
  Vuetify les charge, jusqu'à la phase 7 qui les remplacera par des copies.
- Cohabitation : mêmes clés d'injection que Vuetify (`Symbol.for('vuetify:…')` : défauts, thème, textes, groupes de
  boutons et de puces, liste et arborescence). Les défauts globaux de `src/plugins/vuetify.ts` (`VCard`, `VListItem`…)
  et ceux posés par un composant de Vuetify parent s'appliquent toujours ; un composant de Vuetify enfant voit les défauts
  et le groupe d'un composant maison.
- `Kit<Nom>` : pièce interne d'un composant maison, à ne pas utiliser dans les pages.
- Écart : `AppList` ne reprend pas la liste par données (`items`, aucun usage) ; un avertissement le signale en
  développement.

## Composants maison (phase 4)

Depuis la phase 4 (2026-12-22), les champs de saisie ne passent plus par Vuetify : `AppTextField`, `AppTextarea`,
`AppForm`, `AppCheckboxField`, `AppSelectField`, `AppAutocomplete`, `AppVirtualScroll` (prévu en phase 6, avancé : les
deux listes de choix l'emploient), et l'intérieur de `AppCheckbox`, `AppRadioButton` et `AppSwitch`. Mêmes règles que la
phase 3 (copie fidèle, mêmes classes, props, slots et événements, feuilles compilées de Vuetify).

- Pièces internes, à ne pas utiliser dans les pages : `input/` (cadre, libellé flottant, messages, compteur),
  `selection-control/` (case, radio, interrupteur et leur groupe), `KitCheckboxBtn`, `KitRadio`, `KitRadioGroup`,
  `KitSwitch`, `KitListSubheader`, et dans `select-field/` les éléments, le filtre, le clavier et le rendu du menu,
  communs à la liste de choix et à l'autocomplétion.
- Validation : `kit/validation.ts`, même clé d'injection que Vuetify (`Symbol.for('vuetify:form')`) ; un champ de Vuetify
  dans un `AppForm` y est validé, et inversement.
- Une référence de modèle (`ref`) posée sur un champ donne toujours `focus()`, `select()`, `validate()`,
  `resetValidation()`… et l'élément `<input>`.
- Preuve : `src/components/shared/__tests__/vuetify-wrappers.test.ts` compare le HTML des deux versions, au repos (variantes)
  et après chaque étape de dix parcours (focus, saisie, effacement, validation, menu ouvert, filtre, puces, clavier).

## Composants maison (phase 5)

Depuis la phase 5 (2026-12-22), les surcouches ne passent plus par Vuetify : `AppOverlay`, `AppMenu`, `AppTooltip`,
`AppBottomSheet`, et `AppDialog`, nouveau, sur lequel reposent les modales (`AppModalBase`, `AppConfirmationModal` : à
employer de préférence). Les composants partagés n'écrivent plus `<v-menu>`, `<v-dialog>` ni `<v-bottom-sheet>`. Mêmes
règles que les phases 3 et 4.

- Moteur commun dans `overlay/` : pile et ordre d'empilement (`overlayStack`), élément qui ouvre (`activator`), position
  (`placement`), défilement de la page (`scrollStrategy`), clic à côté (`clickOutside`), focus gardé et rendu
  (`focusTrap`), rendu en fin de page, retour arrière et styles `scoped` du parent (`overlayTools`).
- Cohabitation : même pile et même clé de menu que Vuetify (`Symbol.for('vuetify:stack')`, `'vuetify:v-menu'`).
- Preuve : `vuetify-wrappers-surcouches.test.ts` compare HTML et comportement (souris, clavier, Échap, retour arrière,
  surcouches imbriquées) ; `overlay-placement.test.ts` compare la position calculée, au pixel, pour chaque emplacement.

## Composants maison (phase 6)

Depuis la phase 6 (2026-12-22), plus aucun composant de Vuetify n'est rendu : `AppRoot`, `AppLayout`, `AppTopBar`,
`AppNavigationDrawer`, `AppWindow`, `AppWindowItem`, `AppExpansionPanels` et ses pièces, `AppLocaleProvider`,
`AppDefaultsProvider`, `AppCalendar`, et l'intérieur de `AppBaseTabs` et des onglets de modale (`KitTabs`, `KitTab`,
`KitSlideGroup`). Il reste de Vuetify son plugin (défauts, textes, écran) et ses feuilles de style, retirés en phase 7.

- Pièces communes ajoutées dans `kit/` : groupe à choix (`groupRoot`), écran (`display`), gestes tactiles (`touch`),
  défilement animé (`scrollTo`). Mise en page de la coquille : `layout/layout.ts`. Dates du calendrier :
  `date-picker/dateAdapter.ts`.
- Non repris, faute d'usage (dit en tête de chaque fichier) : flèches de `AppWindow`, tiroir réduit (`rail`), barre du haut
  qui se cache au défilement, choix multiple et numéros de semaine du calendrier.
- Preuve : `vuetify-wrappers-coquille.test.ts` (clavier, balayage au doigt, largeurs d'écran, changement de page) et
  `vuetify-wrappers-calendrier.test.ts` (tous les mois de 2024 à 2027, bornes, langues).

## Enveloppes

| Enveloppe                | Vuetify                                            | Fichier                                       | Usages migrés (balises / fichiers) |
| ------------------------ | -------------------------------------------------- | --------------------------------------------- | ---------------------------------- |
| `AppTextField`           | `v-text-field` (`VTextField`)                      | `text-field/AppTextField.vue`                 | 321 / 100                          |
| `AppTextarea`            | `v-textarea` (`VTextarea`)                         | `textarea/AppTextarea.vue`                    | 41 / 25                            |
| `AppSelectField`         | `v-select` (`VSelect`)                             | `select-field/AppSelectField.vue`             | 23 / 5                             |
| `AppAutocomplete`        | `v-autocomplete` (`VAutocomplete`)                 | `autocomplete/AppAutocomplete.vue`            | 7 / 2                              |
| `AppCheckboxField`       | `v-checkbox` (`VCheckbox`)                         | `checkbox/AppCheckboxField.vue`               | 16 / 7                             |
| `AppForm`                | `v-form` (`VForm`)                                 | `form/AppForm.vue`                            | 3 / 3                              |
| `AppButton`              | `v-btn` (`VBtn`)                                   | `button/AppButton.vue`                        | 115 / 21                           |
| `AppMenu`                | `v-menu` (`VMenu`)                                 | `menu/AppMenu.vue`                            | 54 / 35                            |
| `AppTooltip`             | `v-tooltip` (`VTooltip`)                           | `tooltip/AppTooltip.vue`                      | 5 / 3                              |
| `AppBottomSheet`         | `v-bottom-sheet` (`VBottomSheet`)                  | `bottom-sheet/AppBottomSheet.vue`             | 4 / 2                              |
| `AppOverlay`             | `v-overlay` (`VOverlay`)                           | `overlay/AppOverlay.vue`                      | 1 / 1                              |
| `AppSheet`               | `v-sheet` (`VSheet`)                               | `sheet/AppSheet.vue`                          | 56 / 36                            |
| `AppCard`                | `v-card` (`VCard`)                                 | `card/AppCard.vue`                            | 9 / 6                              |
| `AppCardText`            | `v-card-text` (`VCardText`)                        | `card/AppCardText.vue`                        | 2 / 1                              |
| `AppDivider`             | `v-divider` (`VDivider`)                           | `divider/AppDivider.vue`                      | 34 / 6                             |
| `AppSpacer`              | `v-spacer` (`VSpacer`)                             | `spacer/AppSpacer.vue`                        | 4 / 2                              |
| `AppList`                | `v-list` (`VList`)                                 | `list/AppList.vue`                            | 6 / 6                              |
| `AppListItem`            | `v-list-item` (`VListItem`)                        | `list/AppListItem.vue`                        | 20 / 7                             |
| `AppListItemTitle`       | `v-list-item-title` (`VListItemTitle`)             | `list/AppListItemTitle.vue`                   | 3 / 2                              |
| `AppLabel`               | `v-label` (`VLabel`)                               | `label/AppLabel.vue`                          | 16 / 7                             |
| `AppContainer`           | `v-container` (`VContainer`)                       | `grid/AppContainer.vue`                       | 17 / 13                            |
| `AppRow`                 | `v-row` (`VRow`)                                   | `grid/AppRow.vue`                             | 7 / 5                              |
| `AppCol`                 | `v-col` (`VCol`)                                   | `grid/AppCol.vue`                             | 9 / 5                              |
| `AppImage`               | `v-img` (`VImg`)                                   | `image/AppImage.vue`                          | 7 / 4                              |
| `AppAvatar`              | `v-avatar` (`VAvatar`)                             | `avatar/AppAvatar.vue`                        | 5 / 4                              |
| `AppBadge`               | `v-badge` (`VBadge`)                               | `badge/AppBadge.vue`                          | 4 / 2                              |
| `AppIcon`                | `v-icon` (`VIcon`)                                 | `icon/AppIcon.vue`                            | 4 / 1                              |
| `AppChip`                | `v-chip` (`VChip`)                                 | `chip/AppChip.vue`                            | 13 / 6                             |
| `AppProgressLinear`      | `v-progress-linear` (`VProgressLinear`)            | `progress/AppProgressLinear.vue`              | 6 / 3                              |
| `AppProgressCircular`    | `v-progress-circular` (`VProgressCircular`)        | `progress/AppProgressCircular.vue`            | 3 / 2                              |
| `AppVirtualScroll`       | `v-virtual-scroll` (`VVirtualScroll`)              | `virtual-scroll/AppVirtualScroll.vue`         | 5 / 3                              |
| `AppWindow`              | `v-window` (`VWindow`)                             | `window/AppWindow.vue`                        | 2 / 2                              |
| `AppWindowItem`          | `v-window-item` (`VWindowItem`)                    | `window/AppWindowItem.vue`                    | 4 / 2                              |
| `AppExpansionPanels`     | `v-expansion-panels` (`VExpansionPanels`)          | `expansion-panels/AppExpansionPanels.vue`     | 3 / 2                              |
| `AppExpansionPanel`      | `v-expansion-panel` (`VExpansionPanel`)            | `expansion-panels/AppExpansionPanel.vue`      | 3 / 2                              |
| `AppExpansionPanelTitle` | `v-expansion-panel-title` (`VExpansionPanelTitle`) | `expansion-panels/AppExpansionPanelTitle.vue` | 3 / 2                              |
| `AppExpansionPanelText`  | `v-expansion-panel-text` (`VExpansionPanelText`)   | `expansion-panels/AppExpansionPanelText.vue`  | 3 / 2                              |
| `AppToolbar`             | `v-toolbar` (`VToolbar`)                           | `toolbar/AppToolbar.vue`                      | 3 / 2                              |
| `AppTopBar`              | `v-app-bar` (`VAppBar`)                            | `top-bar/AppTopBar.vue`                       | 3 / 2                              |
| `AppNavigationDrawer`    | `v-navigation-drawer` (`VNavigationDrawer`)        | `navigation-drawer/AppNavigationDrawer.vue`   | 2 / 2                              |
| `AppRoot`                | `v-app` (`VApp`)                                   | `root/AppRoot.vue`                            | 3 / 3                              |
| `AppLayout`              | `v-layout` (`VLayout`)                             | `layout/AppLayout.vue`                        | 3 / 1                              |
| `AppLocaleProvider`      | `v-locale-provider` (`VLocaleProvider`)            | `locale-provider/AppLocaleProvider.vue`       | 2 / 2                              |
| `AppDefaultsProvider`    | `v-defaults-provider` (`VDefaultsProvider`)        | `defaults-provider/AppDefaultsProvider.vue`   | 1 / 1                              |
| `AppCalendar`            | `v-date-picker` (`VDatePicker`)                    | `date-picker/AppCalendar.vue`                 | 2 / 1                              |

`AppChip` existait déjà (enveloppe de `v-chip` avec `visible` en plus) : les `v-chip` directs y sont passés. `AppCheckbox`
(case maison) et `AppDatePicker` (champ + calendrier) restent des composants à part : les `v-checkbox` et `v-date-picker`
directs passent par `AppCheckboxField` et `AppCalendar`.

## Usages relevés par enveloppe

### AppTextField

- Vuetify : `v-text-field` (dont 11 écrits `<VTextField>`) ; 321 balises dans 100 fichiers.
- Props, attributs et événements : `hide-details` ×311, `variant` ×310, `color` ×284, `v-model` ×238, `id` ×220, `error-messages` ×117, `error` ×116, `type` ×92, `inputmode` ×86, `model-value` ×83, `maxlength` ×76, `placeholder` ×74, `autocomplete` ×74, `min` ×49, `suffix` ×48, `aria-label` ×46, `step` ×45, `label` ×44, `@update:model-value` ×38, `class` ×36, `disabled` ×30, `density` ×28, `hint` ×17, `persistent-hint` ×13, `max` ×10, `@blur` ×10, `required` ×9, `readonly` ×8, `autofocus` ×8, `data-test` ×7, `spellcheck` ×6, `rules` ×6, `clearable` ×5, `@keydown.enter.prevent` ×5, `counter` ×4, `@keyup.enter` ×2, `@update:focused` ×2, `@change`, `@keydown.enter`, `prefix`, `@click:clear`, `@keydown`.
- Slots : `prepend-inner` ×5, `append-inner`.

### AppTextarea

- Vuetify : `v-textarea` ; 41 balises dans 25 fichiers.
- Props, attributs et événements : `variant` ×41, `rows` ×41, `color` ×38, `auto-grow` ×38, `hide-details` ×38, `maxlength` ×33, `v-model` ×30, `id` ×25, `error-messages` ×15, `error` ×13, `aria-label` ×13, `counter` ×11, `model-value` ×11, `hint` ×7, `persistent-hint` ×7, `placeholder` ×6, `@update:model-value` ×5, `label` ×3, `counter-value` ×3, `data-test` ×3, `density` ×2, `@update:rows`.

### AppSelectField

- Vuetify : `v-select` ; 23 balises dans 5 fichiers.
- Props, attributs et événements : `items` ×23, `color` ×23, `variant` ×23, `hide-details` ×23, `v-model` ×21, `id` ×19, `@update:model-value` ×14, `multiple` ×10, `chips` ×10, `closable-chips` ×10, `placeholder` ×10, `clearable` ×7, `label` ×4, `disabled` ×3, `model-value` ×2, `data-test`.

### AppAutocomplete

- Vuetify : `v-autocomplete` ; 7 balises dans 2 fichiers.
- Props, attributs et événements : `id` ×7, `v-model` ×7, `items` ×7, `item-title` ×7, `item-value` ×7, `color` ×7, `variant` ×7, `hide-details` ×7, `clearable` ×7, `auto-select-first` ×7, `no-data-text` ×7, `loading` ×6, `disabled` ×6, `@update:model-value` ×6.

### AppCheckboxField

- Vuetify : `v-checkbox` ; 16 balises dans 7 fichiers.
- Props, attributs et événements : `color` ×16, `density` ×16, `hide-details` ×13, `label` ×11, `model-value` ×10, `@update:model-value` ×8, `v-model` ×6, `data-test` ×3, `rules` ×2, `class` ×2, `error-messages` ×2.
- Slots : `label` ×5, `terms`, `privacy`, `link`.

### AppForm

- Vuetify : `v-form` ; 3 balises dans 3 fichiers.
- Props, attributs et événements : `v-model` ×3, `@submit.prevent` ×3, `class`, `@update:model-value`.

### AppButton

- Vuetify : `v-btn` ; 115 balises dans 21 fichiers.
- Props, attributs et événements : `class` ×98, `color` ×70, `size` ×56, `flat` ×52, `variant` ×48, `href` ×46, `@click` ×37, `to` ×24, `aria-label` ×24, `disabled` ×18, `icon` ×18, `block` ×14, `rounded` ×9, `density` ×6, `append-icon` ×6, `text` ×6, `type` ×5, `aria-expanded` ×4, `loading` ×3, `download` ×3, `aria-controls` ×3, `@click.stop` ×2, `target` ×2, `rel` ×2.

### AppMenu

- Vuetify : `v-menu` ; 54 balises dans 35 fichiers.
- Props, attributs et événements : `location` ×50, `offset` ×46, `@update:model-value` ×23, `close-on-content-click` ×20, `model-value` ×13, `v-model` ×11, `scrim` ×10, `opacity` ×7, `content-class` ×5, `disabled` ×4, `class` ×4, `min-width` ×2.
- Slots : `activator` ×54.

### AppTooltip

- Vuetify : `v-tooltip` ; 5 balises dans 3 fichiers.
- Props, attributs et événements : `location` ×5, `interactive` ×5, `activator`, `open-delay`, `content-class`.
- Slots : `activator` ×4.

### AppBottomSheet

- Vuetify : `v-bottom-sheet` ; 4 balises dans 2 fichiers.
- Props, attributs et événements : `aria-label` ×4, `model-value` ×3, `@update:model-value` ×3, `v-model`.

### AppOverlay

- Vuetify : `v-overlay` ; 1 balises dans 1 fichiers.
- Props, attributs et événements : `model-value`, `contained`, `persistent`, `close-on-back`, `no-click-animation`, `class`, `scrim`, `opacity`.

### AppSheet

- Vuetify : `v-sheet` ; 56 balises dans 36 fichiers.
- Props, attributs et événements : `class` ×56, `elevation` ×29, `width` ×14, `rounded` ×11, `@click.stop`, `role`, `aria-label`.

### AppCard

- Vuetify : `v-card` ; 9 balises dans 6 fichiers.
- Props, attributs et événements : `elevation` ×9, `class` ×9, `rounded` ×3.

### AppCardText

- Vuetify : `v-card-text` ; 2 balises dans 1 fichiers.
- Props, attributs et événements : aucun.

### AppDivider

- Vuetify : `v-divider` ; 34 balises dans 6 fichiers.
- Props, attributs et événements : `class` ×34.

### AppSpacer

- Vuetify : `v-spacer` ; 4 balises dans 2 fichiers.
- Props, attributs et événements : aucun.

### AppList

- Vuetify : `v-list` ; 6 balises dans 6 fichiers.
- Props, attributs et événements : `density` ×4, `min-width` ×4, `class` ×2, `bg`.

### AppListItem

- Vuetify : `v-list-item` ; 20 balises dans 7 fichiers.
- Props, attributs et événements : `title` ×17, `@click` ×13, `class` ×9, `disabled` ×4, `subtitle` ×4, `lines`, `link`, `color`, `rounded`, `data-friendship-id`, `@click.prevent`.
- Slots : `prepend` ×2.

### AppListItemTitle

- Vuetify : `v-list-item-title` ; 3 balises dans 2 fichiers.
- Props, attributs et événements : `class` ×5.

### AppLabel

- Vuetify : `v-label` ; 16 balises dans 7 fichiers.
- Props, attributs et événements : `class` ×16.

### AppContainer

- Vuetify : `v-container` ; 17 balises dans 13 fichiers.
- Props, attributs et événements : `class` ×17, `id`.

### AppRow

- Vuetify : `v-row` ; 7 balises dans 5 fichiers.
- Props, attributs et événements : `class` ×6, `justify`, `align`.

### AppCol

- Vuetify : `v-col` ; 9 balises dans 5 fichiers.
- Props, attributs et événements : `cols` ×9, `md` ×8, `class` ×4, `lg`.

### AppImage

- Vuetify : `v-img` ; 7 balises dans 4 fichiers.
- Props, attributs et événements : `src` ×7, `alt` ×7, `cover` ×5, `width` ×3, `height` ×3, `eager` ×3, `max-width` ×2, `max-height` ×2, `contain` ×2, `class` ×2.

### AppAvatar

- Vuetify : `v-avatar` ; 5 balises dans 4 fichiers.
- Props, attributs et événements : `size` ×5, `color` ×4, `class` ×3, `start`.

### AppBadge

- Vuetify : `v-badge` ; 4 balises dans 2 fichiers.
- Props, attributs et événements : `class` ×4, `content` ×4, `model-value` ×4.

### AppIcon

- Vuetify : `v-icon` ; 4 balises dans 1 fichiers.
- Props, attributs et événements : `class` ×4, `icon` ×4.

### AppChip

- Vuetify : `v-chip` ; 13 balises dans 6 fichiers.
- Props, attributs et événements : `class` ×13, `color` ×12, `rounded` ×9, `variant` ×8, `size` ×7, `label` ×5.

### AppProgressLinear

- Vuetify : `v-progress-linear` ; 6 balises dans 3 fichiers.
- Props, attributs et événements : `color` ×6, `height` ×6, `model-value` ×4, `rounded` ×4, `aria-label` ×4, `indeterminate` ×2, `class` ×2.

### AppProgressCircular

- Vuetify : `v-progress-circular` ; 3 balises dans 2 fichiers.
- Props, attributs et événements : `indeterminate` ×3, `size` ×3, `width` ×3, `color` ×3.

### AppVirtualScroll

- Vuetify : `v-virtual-scroll` ; 5 balises dans 3 fichiers.
- Props, attributs et événements : `items` ×5, `height` ×5, `item-height` ×5, `class` ×5.
- Slots : `default` ×5.

### AppWindow

- Vuetify : `v-window` ; 2 balises dans 2 fichiers.
- Props, attributs et événements : `v-model`, `model-value`.

### AppWindowItem

- Vuetify : `v-window-item` ; 4 balises dans 2 fichiers.
- Props, attributs et événements : `value` ×4.

### AppExpansionPanels

- Vuetify : `v-expansion-panels` ; 3 balises dans 2 fichiers.
- Props, attributs et événements : `elevation` ×3, `multiple` ×3, `v-model` ×2, `class`.

### AppExpansionPanel

- Vuetify : `v-expansion-panel` ; 3 balises dans 2 fichiers.
- Props, attributs et événements : `elevation` ×3, `class` ×3, `value` ×2, `disabled`.

### AppExpansionPanelTitle

- Vuetify : `v-expansion-panel-title` ; 3 balises dans 2 fichiers.
- Props, attributs et événements : `class` ×3, `collapse-icon` ×3, `expand-icon` ×3.

### AppExpansionPanelText

- Vuetify : `v-expansion-panel-text` ; 3 balises dans 2 fichiers.
- Props, attributs et événements : `class` ×3.

### AppToolbar

- Vuetify : `v-toolbar` ; 3 balises dans 2 fichiers.
- Props, attributs et événements : `class` ×3.

### AppTopBar

- Vuetify : `v-app-bar` ; 3 balises dans 2 fichiers.
- Props, attributs et événements : `class` ×4, `height` ×3, `color` ×3, `flat` ×3, `fixed` ×3, `elevation` ×3.

### AppNavigationDrawer

- Vuetify : `v-navigation-drawer` ; 2 balises dans 2 fichiers.
- Props, attributs et événements : `class` ×2, `location` ×2, `temporary` ×2, `width` ×2, `v-model`, `model-value`, `@update:model-value`.

### AppRoot

- Vuetify : `v-app` ; 3 balises dans 3 fichiers.
- Props, attributs et événements : `class` ×4, `theme` ×2.

### AppLayout

- Vuetify : `v-layout` ; 3 balises dans 1 fichiers.
- Props, attributs et événements : aucun.

### AppLocaleProvider

- Vuetify : `v-locale-provider` ; 2 balises dans 2 fichiers.
- Props, attributs et événements : `locale` ×2.

### AppDefaultsProvider

- Vuetify : `v-defaults-provider` ; 1 balises dans 1 fichiers.
- Props, attributs et événements : `defaults`.

### AppCalendar

- Vuetify : `v-date-picker` ; 2 balises dans 1 fichiers.
- Props, attributs et événements : `color` ×2, `show-adjacent-months` ×2, `first-day-of-week` ×2, `model-value`, `max`, `@update:model-value`.
- Slots : `controls` ×2.
