# Annuler — contrat front

> Code : `src/features/undo/` · bandeau monté une fois dans le shell  
> Statut : Live (lot 2, 2.4) · Relu : 2026-12-25  
> Voir aussi : `architecture/http.md` ; API `Docs/features/undo/feature-undo.md`

## Principe

Le front choisit un identifiant, l'envoie avec l'action (`X-Undo-Id`), puis affiche « … Annuler » en bas de l'écran. L'annulation rejoue l'état d'avant côté API : le front n'en garde aucune copie.

```ts
await undoable('tagDeleted', (undoId) => tagsApi.remove(publicId, undoId), refetchList);
```

| Élément    | Détail                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `undoable` | Action + bandeau. Texte : `undo.done.<clé>`. Le dernier argument recharge ce que l'écran montre une fois l'état d'avant remis  |
| `showUndo` | Bandeau seul, quand l'annulation est une autre requête (transaction ajoutée à un budget)                                       |
| `UndoBar`  | Huit secondes (`UNDO_MS`, suit le réglage « durée des messages »), attend sous la souris et le clavier, Ctrl+Z hors d'un champ |

## HTTP

| Méthode | Endpoint         | Notes                                                                                                                        |
| ------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| POST    | `/api/undo/{id}` | 404 `UNDO_EXPIRED` (trop tard, déjà annulé, droit perdu) · 409 `UNDO_CONFLICT` (l'élément a changé depuis) : message affiché |

## Actions annulables

- Suppressions : transaction, tiers et son alias, catégorie, tag, budget, objectif, règle, moyen de paiement et son alias, récurrence, contrat, actif, passif, prêt personnel, projection et sa ligne.
- Ventilation retirée, règles appliquées.
- Compte archivé ou restauré, budget mis en pause ou réactivé, contrat suspendu ou repris.

L'API accepte aussi la modification d'un budget, d'un objectif, d'une règle, d'un moyen de paiement ou d'une récurrence ; le front ne le propose que pour un changement fait en un clic, pas pour un formulaire enregistré.

## Invariants

- Une route absente de cette liste ignore `X-Undo-Id` : ne jamais afficher le bandeau pour elle. Le marquage est côté API (`[Undoable]`).
- Les confirmations restent : elles disent ce que la suppression emporte.
- Rien après un rechargement de la page (Q2.4-a). Un nouveau bandeau remplace le précédent.
- Une action en échec n'affiche rien.

## Tests critiques

- `__tests__/undo.test.ts` : chaque action de la démo revient à l'identique, conflit, bandeau, clavier, axe
