# Import de données par type — contrat front

> Code : `src/features/data-imports/` · page `src/views/app/finances/imports/AppDataImportPage.vue`  
> Statut : Live (lot 2, 2.2) · Relu : 2026-12-26  
> Voir aussi : `features/imports/contract.md` (relevés), `features/vault/contract.md` ; roadmap `Spendup_Api/Conception/Imports/roadmap-imports-par-type.md`

## Boundaries

| Couche  | Détail                                                                                                                              |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Routes  | `/app/finances/imports/donnees` (onglet Données) · `/app/finances/imports/donnees/nouveau` (assistant)                              |
| Stores  | `useDataImportDraftStore` (import en préparation, en mémoire) · `useDataImportsStore` (historique, modèles)                         |
| API     | `dataImportsApi`, `dataTemplatesApi` via **`fetchWrapper`**                                                                         |
| Démo    | `features/demo/data-imports.ts` : chaque opération repasse par les routes de la démo ; `data-imports-sample.ts` : fichier d'exemple |
| Relevés | Les transactions passent par `importsApi`, un relevé par compte (`dataImportPublicId`), 2 000 lignes au plus chacun                 |

**Le fichier est lu dans l'onglet et n'est jamais envoyé.** L'API ne reçoit que des opérations finies : le corps du formulaire de chaque élément.

## Parcours

```
Fichier → Colonnes → Revue → Résultat
reading/   mapping.ts   plan.ts   submit.ts
```

1. **Fichier** (`reading/`) : CSV, texte, Excel (`.xlsx`) ou ZIP des deux. 5 Mo, 100 colonnes, 2 000 lignes par feuille. Une erreur donne son motif (`dataImport.fileErrors.*`).
2. **Colonnes** (`mapping.ts`) : type, ligne d'en-tête et colonnes reconnus par leurs noms dans les quatre langues. À compléter seulement si `needsColumns` : type inconnu, champ obligatoire absent, valeur non reconnue, colonne sans usage. Un modèle s'applique tout seul quand **toutes** ses colonnes sont dans le fichier.
3. **Revue** (`plan.ts`) : chaque ligne est nouvelle, mise à jour, déjà présente, en erreur ou exclue, avec son motif. Elle se corrige dans une fenêtre, sans toucher au fichier.
4. **Résultat** (`submit.ts`) : les éléments en une fois, puis un relevé par compte. Un relevé en échec se renvoie seul ; un relevé avec une ligne en suspens attend dans son écran.

## Types

`category`, `tag`, `account`, `tier`, `paymentMethod`, `rule`, `recurringExpense`, `recurringIncome`, `budget`, `goal`, puis `transaction` : l'ordre des écrans. À l'envoi, les tiers passent avant les comptes : créer un compte crée ou complète le tiers de sa banque. Chaque type ne cite que ceux envoyés avant lui ; la banque d'un compte peut donc être un tiers du même fichier, s'il a un BIC ou un IID.

Une définition par type dans `definitions/` : champs, noms de colonnes reconnus, clé, passage du fichier au formulaire **du domaine**. Le corps envoyé est construit par les fonctions des écrans (`build…Payload`) : aucune règle de saisie en double.

## HTTP

| Méthode | Endpoint                              | Notes                                                                                                     |
| ------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| POST    | `/api/data-imports`                   | `{ fileName, operations: [{ ref?, type, publicId?, payload, previous? }] }`, 2 000 au plus. Tout ou rien  |
| GET     | `/api/data-imports?page&pageSize`     | Historique, récents d'abord                                                                               |
| POST    | `/api/data-imports/{id}/revert`       | `{ import, removed, restored, kept }` ; `kept` : utilisé ailleurs (`used`) ou modifié depuis (`modified`) |
| DELETE  | `/api/data-imports/{id}`              | Entrée de l'historique seulement, les données restent                                                     |
| —       | `/api/import-templates` (`kind=data`) | Modèles, mêmes routes que ceux des relevés                                                                |

- `ref` nomme un élément créé ; `"ref:<ref>"` le cite dans un champ `…PublicId` ou `…PublicIds` d'une opération suivante.
- `previous` : corps du PUT qui remet l'élément comme avant.
- En erreur, `details.operation` donne le rang de l'opération refusée ; `refusedElement` en fait un nom. Les données déjà présentes sont relues : si la réponse s'est perdue en route, un second essai trouve tout « déjà présent ».
- Période pointée et verrouillée : `PERIOD_LOCKED` (`409`) à la validation d'un relevé ou à l'annulation, rejouée avec `unlockPeriod` après confirmation (`usePeriodUnlock`).
- Création et annulation attendent 120 s au lieu de 30 : 2 000 éléments passent dans une seule transaction.

## Invariants

- **Une cellule vide ne remplace jamais une valeur**, même avec « écraser ».
- Éléments déjà présents : ignorer (par défaut), compléter ou écraser, pour tout l'import et par ligne.
- Élément cité mais absent : catégorie, tag et tiers sont créés avec lui ; un compte ou un moyen de paiement absent est une erreur.
- Élément reconnu à son IBAN ou à son numéro sous un autre nom : le reste du fichier peut le citer sous le nom du fichier. Si ce nom désigne aussi un autre élément, la ligne est en erreur.
- Plan personnel seulement : rien du foyer n'est créé ni modifié.
- Coffre : les champs protégés sont chiffrés avant l'envoi, avec l'identifiant choisi sur l'appareil (comptes, tiers). `previous` garde les textes chiffrés de la base : après une annulation, l'élément est exactement celui d'avant.
- Compte sans banque écrite : elle est déduite de l'IBAN sur l'appareil, par son numéro de clearing (l'API ne lit pas un IBAN chiffré).
- L'API annonce un import une fois par type : `refreshLists` rejoue le changement pour les stores (`dispatchLocal` des notifications). Une suppression s'annonce élément par élément.
- Rien ne survit à un rechargement ou à une déconnexion : l'import en préparation n'existe que dans l'onglet.
- Fichiers à remplir et export (`writing/`) : les mêmes feuilles, relues telles quelles. Une feuille « Aide » est ignorée à la lecture.
- Un choix de l'écran doit être compris à la lecture dans les quatre langues : `__tests__/texts.test.ts` le vérifie.

## Ajouter un champ

1. Le déclarer dans la définition du type (`definitions/`), avec ses noms de colonnes dans les quatre langues.
2. Le lire et l'écrire dans le passage au formulaire.
3. Vérifier l'aller-retour (`writing.test.ts`) et les textes (`texts.test.ts`).

## Tests critiques

- `__tests__/reading.test.ts` : formats, dates et pourcentages d'Excel, fichiers abîmés ou protégés
- `__tests__/mapping.test.ts`, `plan.test.ts` : reconnaissance, liens entre feuilles, éléments présents
- `__tests__/writing.test.ts` : export relu sans perte
- `__tests__/submit.test.ts` : Coffre, actualisation des listes
- `__tests__/stores.test.ts`, `screens.test.ts` : parcours complet, annulation, axe à chaque étape (démo à la place de l'API)
