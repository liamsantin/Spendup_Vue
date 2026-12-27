# Recherche globale — contrat front

> Code : `src/features/search/`, `src/layouts/shell/{components/HeaderSearch.vue,composables/useHeaderSearch.ts,searchActions.ts}`  
> Statut : Live (lot 2, 2.3) · Relu : 2026-12-25  
> Voir aussi : `features/glossary/contract.md`, `features/files/contract.md`, `features/vault/contract.md` ; API `Docs/features/search/feature-global-search.md`

## Boundaries

| Couche   | Détail                                                                                                                                         |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| UI       | Champ du header, Ctrl+K (Cmd+K sur Mac). Combobox : le clavier reste dans le champ, les flèches parcourent                                     |
| API      | `searchApi.search` via **`fetchWrapper`**                                                                                                      |
| Serveur  | Ce qu'il peut lire, par type : comptes, transactions, tiers, catégories, tags, budgets, objectifs, récurrences, contrats, événements, fichiers |
| Appareil | `device-search.ts` : texte des fichiers indexés ici, champs que le Coffre ouvert déchiffre (IBAN, coordonnées, noms de fichiers)               |
| Démo     | `features/demo/search.ts`, mêmes règles sur les données locales                                                                                |

## HTTP

| Méthode | Endpoint                        | Notes                                                                                                              |
| ------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| GET     | `/api/search?q&type&limit&page` | `q` de 2 à 100 caractères. Sans `type` : quelques lignes par groupe. Avec `type` : pages de 20 (« Afficher plus ») |

- Groupes vides absents, champs sans valeur à `null`. `amount` toujours positif : le sens vient de `kind`. Jamais de solde de compte.
- Un montant (« 49.90 ») ou une date (« 12.05 ») sont reconnus par l'API.

## Invariants

- **Aucun historique** des recherches, ni sur le serveur ni sur l'appareil (Q2.3-b).
- Chaque source s'affiche dès qu'elle répond. Seule une panne de l'API est montrée ; une source de l'appareil en échec est passée.
- Le module de l'appareil et le glossaire sont chargés à la première recherche. Les lignes lues sur l'appareil sont relues à chaque ouverture, jamais envoyées ni gardées.
- Actions proposées avant toute saisie : `SEARCH_ACTIONS`. Une action mène à une création par l'adresse (`?create=1`, `useCreateFromQuery`) ; son titre et ses mots-clés sont dans `header.search.actions.<id>`.
- Page ouverte par un résultat : `searchItemPath`. Une catégorie ou un tag mène à ses transactions.
- Ctrl+K ne prend pas le clavier d'une fenêtre ouverte. Échap rend le focus à l'élément quitté.

## Tests critiques

- `__tests__/search.test.ts`, `layouts/shell/__tests__/`, parcours `e2e/search.spec.ts`
