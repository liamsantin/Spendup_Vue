# Inventaire — arborescence `src/`

> Snapshot doc — le code prime en cas d’écart · Relu : 2026-12-24  
> Architecture : `architecture/layers.md`

```
src/
├── main.ts · App.vue
├── app/
│   ├── stores/          # app-settings-store (localStorage)
│   └── guards/          # auth-guard (+ __tests__)
├── features/
│   ├── accounts/        # stores/internal/ (référence split)
│   ├── categories/      # arbre perso deux niveaux
│   ├── tags/            # libellés perso plats (stores/internal/)
│   ├── auth/            # stores/internal/ session·actions·profile·logout
│   ├── countries/
│   ├── dashboard/
│   ├── desktop/         # deep-links / helpers desktop
│   ├── friends/         # stores/internal/ + composables QR
│   ├── notifications/   # stores/internal/
│   ├── subscription/    # abonnement, plans, sélecteur / upsell (API mockée)
│   ├── tiers/           # annuaire perso de contreparties (stores/internal/)
│   ├── files/           # documents PDF perso (stores/internal/)
│   ├── transactions/    # journal, pièces PDF (stores/internal/)
│   ├── imports/         # imports de relevés CSV / XLSX / camt, modèles (stores/internal/)
│   ├── exchange-rates/  # cours de change : lecture, arrondis, textes (pas de store)
│   ├── savings-goals/   # objectifs d’épargne perso (stores/internal/)
│   ├── legacy/          # dossier pour les proches chiffré (clé du dossier, stores/internal/ codec)
│   └── user-settings/   # composables account/security
├── views/
│   ├── app/             # dashboard, finances/…, gestion/…, planning/budgets, planning/objectifs, planning/dossier-proches, notifications, friends, parametres/…
│   ├── front-pages/     # site public : accueil, fonctionnalités, tarifs, à propos, contact, téléchargements, pages légales
│   ├── authentication/
│   └── dev/             # showcase /components (dev only)
├── components/
│   ├── shared/          # alert/, modal/, tabs/, color-picker/, chip/, switch/, radio/, …
│   ├── auth/
│   └── frontpages/      # contenu du site public par page (home/, features/, download/, …), textes dans i18n/
├── layouts/blank/ · full/
├── router/ · plugins/ · scss/ · theme/ · test/ · types/ · utils/ · data/ · assets/
└── security/            # CSP front
```
