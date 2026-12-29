# Glossaire et aide — contrat front

> Code : `src/features/glossary/` · page `src/views/app/aide/AppHelpPage.vue`  
> Statut : Live (lot 2, 2.1) · Relu : 2026-12-25  
> Voir aussi : `features/onboarding/contract.md`, `features/search/contract.md`

## Boundaries

| Couche  | Détail                                                                                                                    |
| ------- | ------------------------------------------------------------------------------------------------------------------------- |
| Route   | `/app/aide` (`HELP_PATH`) : accueil guidé, raccourcis clavier, glossaire. Une fiche : `?terme=<id>` (`glossaryEntryPath`) |
| Données | Dans le front : `data/catalogue.ts` (thème, termes voisins, source) et un fichier de textes par langue (`data/fr.ts`…)    |
| API     | Aucune                                                                                                                    |
| UI      | `<GlossaryTip term="…" />` à côté d'un libellé, `GlossaryList` dans la page, `GlossaryEntryModal` pour la fiche           |

## Écrire ou modifier une fiche

- **Chaque fiche cite sa source officielle** (`source.organization`, `source.urls`, `source.verifiedAt`) et l'utilisateur relit les textes avant publication (décidé le 2026-12-25).
- Aucun montant ni taux qui change chaque année : il vieillirait en silence. Ces chiffres viennent des paramètres légaux de l'API.
- `short` : une phrase, 160 caractères au plus, c'est l'infobulle. `long` : la fiche.
- Les quatre langues ensemble. Une page officielle absente dans une langue : ne pas mettre d'adresse, la page française s'ouvre avec la mention « (en français) ».
- `id` stable en camelCase : il sert d'adresse et de lien entre fiches.
- `placements.ts` : terme expliqué selon la valeur choisie dans une liste (type d'épargne, d'assurance, de dette, de revenu, montants des aides).

## Invariants

- Une langue est chargée à la première infobulle ou à l'ouverture de l'aide, jamais au démarrage. Langue inconnue : le français.
- `GlossaryTip` n'affiche rien tant que le texte n'est pas là : jamais de « ? » vide. L'infobulle s'ouvre au survol et au clavier (`AppHelpTip`, WCAG 1.4.13).
- La recherche du glossaire lit le nom, les sigles et les textes ; la recherche globale ne regarde que le nom et les sigles.

## Tests critiques

- `__tests__/glossary.test.ts` : quatre langues complètes, longueurs, sources, termes voisins existants, termes placés dans l'application existants
