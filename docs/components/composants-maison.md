# Composants maison (`App<Nom>`)

> Code : `src/components/shared/<dossier>/App<Nom>.vue` · Styles : `src/scss/components/<nom>.css` · Catalogue : `catalog.md`  
> Tests : `src/components/shared/__tests__/components-*.test.ts` · Origine et licence : `../reference/licences.md`  
> Relu : 2026-12-24

Boutons, champs, menus, surcouches, listes, onglets, calendrier, coquille : repris de Vuetify 3.12.8, réduits à ce que
l'application utilise. Rien à installer : un composant s'importe et s'écrit dans la page.

```vue
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

<AppTextField v-model="montant" hide-details suffix="CHF" />
```

## Composants

| Famille             | Composants                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Champs              | `AppTextField`, `AppTextarea`, `AppSelectField`, `AppAutocomplete`, `AppCheckboxField`, `AppForm`                 |
| Cases, choix        | `AppCheckbox`, `AppRadioButton`, `AppSwitch`                                                                      |
| Dates               | `AppDatePicker` (champ et calendrier), `AppCalendar` (calendrier seul)                                            |
| Boutons, étiquettes | `AppButton`, `AppChip`, `AppBadge`, `AppAvatar`, `AppIcon`, `AppLabel`                                            |
| Surfaces            | `AppCard`, `AppCardText`, `AppSheet`, `AppAlert`, `AppToolbar`, `AppDivider`, `AppImage`                          |
| Listes              | `AppList`, `AppListItem`, `AppListItemTitle`, `AppVirtualScroll`                                                  |
| Surcouches          | `AppMenu`, `AppTooltip`, `AppHelpTip` (« ? » à côté d'un libellé), `AppDialog`, `AppBottomSheet`, `AppOverlay`    |
| Navigation          | `AppBaseTabs`, `AppWindow`, `AppWindowItem`, `AppExpansionPanels` et ses pièces, `AppBreadcrumb`                  |
| Progression         | `AppProgressLinear`, `AppProgressCircular`, `AppLoading` (chargement d'une zone)                                  |
| Grille              | `AppContainer`, `AppRow`, `AppCol`, `AppSpacer`                                                                   |
| Coquille            | `AppRoot` (thème et mise en page), `AppLayout`, `AppTopBar`, `AppNavigationDrawer`                                |
| Contexte de la page | `AppLocaleProvider` (langue, sens d'écriture), `AppDefaultsProvider` (valeurs par défaut des composants contenus) |

Règles d'emploi (modale métier, case, accordéon…) : `catalog.md`. `Kit<Nom>` et les fichiers `.ts` voisins sont des pièces
internes, à ne pas utiliser dans les pages.

## Fonctionnement

- **Props, slots, événements** : ceux du composant de Vuetify de même usage ; l'en-tête de chaque fichier dit ce qui n'est
  pas repris (« Non repris, faute d'usage »). Une `ref` donne `focus()`, `select()`, `validate()`… sur un champ.
- **Valeurs par défaut** (`kit/defaults.ts`) : celles de l'application (`APP_DEFAULTS` : champs `outlined`, `comfortable`,
  `primary`…), puis celles d'un composant ou d'un `AppDefaultsProvider` parent, puis la prop écrite dans la page. Rangées
  sous le nom du composant (`AppButton`, `AppCard`, `KitField`…).
- **Thème et langue** (`kit/theme.ts`) : du plus proche `AppRoot`, prop `theme` ou `AppLocaleProvider`, sinon ceux de
  l'application. Textes des composants : `src/utils/locales/ui-messages.ts`, clés `$ui.…`, lus par `useUiText()` hors de
  `components/shared`. Dates : région des réglages de l'utilisateur.
- **Écran** : `useBreakpoints()` (`src/app/composables/`), dans les pages comme dans les composants.
- **Surcouches** (`overlay/`) : téléportées dans `.app-overlay-container`, empilées, fermées par Échap, clic à côté et retour
  arrière (une adresse déjà changée quand les gardes s'exécutent : `useBackButton`) ; une infobulle ouverte dans une modale se
  ferme d'abord, seule. `placement.ts` calcule leur position : un menu qui se remplit après l'ouverture est replacé, un menu
  plus grand que l'écran y est réduit.
- **Animations** : classes de `src/scss/_base.scss` (`fade-transition`…) ou fonctions de `kit/` (dépliage, dialogue).

## Clavier et lecteurs d'écran

- **Focus rendu à la fermeture** (`overlay/focusReturn.ts`) : dialogues et menus le rendent à ce qui les a ouverts, sauf s'il
  est déjà parti ailleurs. `:return-focus="false"` quand le champ garde lui-même le focus.
- **Onglets** (`tabs/useTabBar.ts`, pour `AppTabsShell`, `AppModalTabs` et une barre écrite à la main) : rôles `tab` et
  `tabpanel`, un seul arrêt de tabulation. Flèches, Début et Fin déplacent le focus ; Entrée ou Espace ouvre l'onglet.
- **Interrupteur** : rôle `switch`. **Champ en erreur** : `aria-invalid` et message relié. **Liste** : rôle et état sont sur le
  champ, rien sur son cadre.
- **Date** (`AppDatePicker`) : Entrée ou Espace ouvre et ferme le calendrier, qui porte le nom du champ. Les attributs non
  déclarés (`aria-label`, `error-messages`, `class`) vont au champ.
- **Menus à recherche** (`TierPicker`, `BankPicker`, `InstrumentPicker`) : `select/pickerMenu.ts`, flèches entre le champ et les
  entrées, barre de défilement remesurée. Le bouton s'appelle « libellé, valeur ».
- **Recherche dans une liste** : sans tenir compte des majuscules ni des accents (`select-field/listFilter.ts`). Tab quitte le
  champ et referme la liste.
- **Chargement** : `<AppLoading />` (`role="status"`, « Chargement… » pour les lecteurs d'écran ; `bare` : l'anneau seul). Ne pas
  écrire `su-loading` et `su-spin` à la main.

## Styles

- Une feuille par composant dans `src/scss/components/`, importée par le composant : elle n'est chargée qu'avec lui.
- Classes : `app-<composant>` (`app-text-field`), éléments et variantes en BEM (`app-text-field__input`, `app-button--flat`) ;
  `kit-<pièce>` pour une pièce interne (`kit-field`). Variables : `--app-theme-<couleur>` (thème), `--app-<composant>-…`.
- Retouches propres à un écran ou au kit Swiss : `src/assets/glass/` et `src/scss/`, sur ces mêmes classes.
- `class` et `style` posés sur un champ (`AppSelect`, `AppTextField`…) vont sur son cadre, les autres attributs sur le champ.
- Libellé écrit hors du champ (`<label for>` ou `aria-label`) : la liste d'`AppSelect` et d'`AppAutocomplete` prend ce nom à
  l'ouverture (`outerLabel`), rien à lui passer.
- **Intitulé d'une liste** : `label` seul ne se voit pas (il sert de nom accessible), l'écran l'écrit au-dessus du champ. Sans
  intitulé au-dessus, ajouter `float-label` : il se pose sur la bordure (`AppSelect`, `TierPicker`).
- **Colonnes d'une page** : elles suivent la largeur du corps (`container-type: inline-size` et `@container`), pas celle de la
  fenêtre. Menu latéral ouvert, le corps ne fait que 576 px sur un écran de 960 px. Exemples : `DashboardContent.vue`,
  `TransactionsTimeline.vue`, `AppExchangesPage.vue`. Un chiffre clé (`su-fig__num`) se règle seul sur sa case.
- L'ordre des `import` de feuilles en tête d'un composant est l'ordre de la cascade : ne pas le trier.
- Bouton trop large sur téléphone : `su-btn__wide-label` autour du libellé ne garde que l'icône, le texte reste lu par les
  lecteurs d'écran.

## Ajouter ou modifier

- Prop ou slot qui manque : l'ajouter au composant, avec un cas dans `components-*.test.ts`.
- Rendus figés (`__snapshots__/`) : une ligne par élément ; relire la différence avant `npx vitest run <fichier> -u`.
- Changement visible : banc visuel (`../runbooks/visual-bench.md`).
- Nouveau composant : dossier `<nom>/`, feuille `src/scss/components/<nom>.css`, ligne ci-dessus, et un cas de test
  (liste `components` de `componentsHarness.ts`).
