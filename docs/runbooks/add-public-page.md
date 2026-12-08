# Runbook — nouvelle page publique

> Relu : 2026-12-05

1. Créer `views/front-pages/MaPage.vue` (coquille + `.front-wraper`).
2. Créer `components/frontpages/<feature>/` pour le contenu.
3. Styles dans `scss/frontpages/<feature>/`.
4. Route dans `router/FrontPagesRoutes.ts`.
5. Lien dans `Navigation.vue` / `Footer.vue` si besoin.
6. Vérifier squelette : AnnounceBar → Header → contenu → ContactBar → Footer.
7. Textes en quatre langues (voir ci-dessous), puis ajouter la page à `components/frontpages/i18n/__tests__/landing-pages.test.ts`.
8. `npm run validate`.

## Langues du site public (2026-12-05)

- Aucun texte en dur : chaque libellé passe par `useLandingI18n()` (`components/frontpages/i18n/landing-i18n.ts`) et une clé `landing.<page>.…`.
- Les textes vivent à part de ceux de l'application, dans `components/frontpages/i18n/{fr,de,it,en}.json` (mêmes clés partout, vérifié par `landing-i18n.test.ts`). Le français arrive avec les pages publiques ; l'allemand, l'italien et l'anglais seulement quand un visiteur les choisit. Rien n'entre dans le bundle initial.
- Langue d'un visiteur : son choix dans le pied de page (boutons DE, FR, IT, EN, gardé dans `localStorage` sous `spendup_public_locale`, une préférence d'affichage), sinon la langue du navigateur, sinon le français. Une personne connectée garde la langue de ses réglages.
- Les pages légales (conditions, protection des données, mentions légales) restent en français, seule version qui fait foi ; dans une autre langue, `LegalLanguageNotice` le dit en tête de page.
