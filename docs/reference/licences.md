# Code repris d'autres projets

> Relu : 2026-12-23 · Dépendances npm : licence dans leur paquet ; ici, seulement le code recopié dans le dépôt.

| Quoi                                                                                    | Où dans le dépôt                                                                  | Origine                                            | Licence    |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------- | ---------- |
| Composants et leurs outils (rendu, clavier, placement des surcouches, thèmes, défauts…) | `src/components/shared/`, `src/theme/engine/`, `src/utils/locales/ui-messages.ts` | Vuetify 3.12.8                                     | MIT        |
| Feuilles de style des composants, base et classes utilitaires                           | `src/scss/components/*.css`, `src/scss/_base.scss`                                | Vuetify 3.12.8 (la base contient ress.css 2.0.4)   | MIT        |
| Tracés d'icônes                                                                         | `src/theme/icons.ts`                                                              | Material Design Icons (Pictogrammers), par Vuetify | Apache 2.0 |

L'en-tête de chaque fichier repris cite son origine : la garder. Texte de la licence Apache 2.0 :
<https://www.apache.org/licenses/LICENSE-2.0>.

Ces licences demandent que leur texte accompagne l'application : `public/licences.txt` le livre avec chaque build (site, démo, application
de bureau). Le tenir à jour avec cette page.

## Vuetify

```
The MIT License (MIT)

Copyright (c) 2016-now Vuetify, LLC

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## ress.css

MIT, Filipe Linhares (<https://github.com/filipelinhares/ress>) : mêmes termes que ci-dessus.
