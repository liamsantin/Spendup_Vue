# Runbook — tests de bout en bout (Playwright)

> Relu : 2026-12-25 · Chantier 0.1 de la roadmap des pistes d'amélioration (`Spendup_Api/Conception/Pistes/roadmap-pistes-ameliorations.md`).

Les parcours principaux sont rejoués dans un vrai navigateur (Chromium), sur le **build démo** : aucune API ni base, données de démo stables.

## Lancer

| Étape                   | Commande                                                      |
| ----------------------- | ------------------------------------------------------------- |
| Navigateur (une fois)   | `npm run test:e2e:install`                                    |
| Tous les parcours       | `npm run test:e2e`                                            |
| Un fichier, une largeur | `npx playwright test imports --project=desktop`               |
| Voir un échec (trace)   | `npx playwright show-trace test-results/e2e/<test>/trace.zip` |

`npm run test:e2e` construit la démo (`npm run build:demo`), la sert avec `vite preview` sur le port **4310** (en-têtes et CSP de production), puis lance les parcours. Un serveur déjà démarré sur ce port n'est jamais réutilisé (il servirait un ancien build) : le lancement échoue avec « port already in use ». Port occupé ou réservé : `E2E_PORT=4320 npm run test:e2e`.

## Ce qui est vérifié

- Deux largeurs (projets Playwright) : `desktop` (1280 px) et `mobile-320` (320 px).
- Chaque parcours échoue sur une erreur JS ou console (fixture `pageErrors`). Seul l'avertissement `frame-ancestors` de la CSP en `<meta>` est ignoré.
- `checkA11y()` : audit axe-core WCAG 2.2 A/AA (mêmes règles que `src/test/axe.ts`), **contraste compris** (calculable dans un vrai navigateur, pas sous jsdom). Il attend d'abord la fin des animations (ouverture des modales), pour ne pas mesurer un texte en plein fondu.

Parcours (`e2e/`) : entrée en démo et tableau de bord, Mon mois (mois précédent/suivant), ajout d'une dépense, transfert vers un compte en euros (montant reçu proposé au cours du jour), import du relevé d'exemple (doublon ignoré, transactions créées), import du relevé camt d'exemple puis pointage et verrou de sa période, onglet Partage d'un compte (rien de coupé à l'écran), création d'un budget (calendrier ouvert audité), recherche du header (en 320 px, champ réduit à l'icône qui s'ouvre sur la barre), Ctrl+K jusqu'à une transaction, au clavier, et boutons du header dans la largeur, changement de langue dans Préférences (gardé d'une page à l'autre), page Aide et glossaire, accueil guidé, import de données (classeur d'exemple importé puis annulé, fichier inconnu réglé à la main), transaction supprimée puis rétablie avec Ctrl+Z, notification reportée puis remise dans la boîte.

## Écrire un parcours

- Importer `test`, `expect` et les aides depuis `e2e/fixtures.ts`.
- Sélecteurs par rôle et nom accessible (`getByRole`), dans la langue de la démo (`fr-CH`). En mobile, viser la page (`page.getByRole('main')`) : la barre du bas a aussi un bouton « Ajouter ».
- **Ne jamais recharger la page au milieu d'un parcours** : la démo repart de zéro. Pour changer de page en gardant les données créées, `navigateInApp(page, chemin, titre)`.
- Pas de montant lié à la date du jour : les données de démo sont datées par rapport à aujourd'hui.
- Les formulaires ne se ferment pas avec Échap (la saisie serait perdue) : cliquer sur « Fermer ». Les boutons d'une ligne apparaissent au survol en desktop, dans un menu en mobile.
- Un parcours par chantier livré (étape « Fermeture » de la roadmap).

## CI

Job `e2e` de `.github/workflows/ci.yml`, sur les **pull requests** seulement (avant fusion, pas à chaque push). En échec, le rapport et les traces sont joints au job (`playwright-report`, 7 jours).
