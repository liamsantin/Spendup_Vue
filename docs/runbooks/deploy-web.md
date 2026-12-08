# Runbook — déploiement web automatique

> Relu : 2026-12-08

Chaque push sur **`master`** déploie les trois sites par SFTP sur l’hébergement Infomaniak. On peut aussi le lancer à la main : GitHub → Actions → **Deploy** → _Run workflow_ (case « Simulation » pour voir le plan sans rien écrire).

| Élément  | Fichier                                                                 |
| -------- | ----------------------------------------------------------------------- |
| Workflow | `.github/workflows/deploy.yml`                                          |
| Envoi    | `scripts/deploy-sftp.sh` (lftp en SFTP)                                 |
| CI       | `.github/workflows/ci.yml`, appelée en premier (audit + qualité, build) |

## Déroulé

1. **CI** (`ci.yml` réutilisée) : audit npm, typecheck, lint, format, tests, build. Un échec arrête tout.
2. Recréation des `.env` à partir des secrets `ENV_*` (les `.env` locaux ne sont pas versionnés). Si `VITE_API_BASE_URL` (https) manque pour une cible, un avertissement s’affiche mais le déploiement continue : le build vise alors `http://localhost:5124`, et l’app ne joint pas l’API.
3. `npm run build:landing`, `build:demo`, `build:app` → `dist/landing`, `dist/demo`, `dist/app` (avec leur `.htaccess` CSP).
4. Envoi de chaque cible dans son dossier distant, landing puis demo puis app.

Garanties :

- **Seuls les fichiers modifiés partent.** Un manifeste `.deploy-manifest` (sha256 + chemin) est déposé dans chaque dossier distant et comparé au build suivant.
- **Les points d’entrée partent en dernier** (`*.html`, `.htaccess`, `_headers`) : les nouvelles ressources sont déjà en ligne quand `index.html` change.
- **Suppressions limitées** : seuls les fichiers listés dans l’ancien manifeste (donc envoyés par le workflow) et absents du nouveau build sont supprimés, jamais hors du dossier de la cible. Aucun dossier n’est supprimé.
- **Un seul déploiement à la fois** (`concurrency: deploy-production`, sans annulation). Plusieurs push rapprochés : seul le dernier en attente part.
- Le job utilise l’environnement GitHub **`production`** : on peut y ajouter une approbation manuelle (Settings → Environments → production → _Required reviewers_).

## Secrets à créer

GitHub → dépôt `Spendup_Vue` → Settings → Secrets and variables → Actions (ou dans l’environnement `production`). **À saisir dans GitHub uniquement**, jamais dans le dépôt ni dans un chat.

| Secret                | Obligatoire         | Contenu                                                                                                                                     |
| --------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `DEPLOY_HOST`         | oui                 | Serveur SFTP (Manager Infomaniak → Hébergement → FTP / SSH)                                                                                 |
| `DEPLOY_USER`         | oui                 | Utilisateur FTP/SSH                                                                                                                         |
| `DEPLOY_PASSWORD`     | l’un des deux       | Mot de passe de cet utilisateur                                                                                                             |
| `DEPLOY_SSH_KEY`      | l’un des deux       | Clé privée (OpenSSH, sans phrase de passe) dont la clé publique est autorisée sur l’hébergement ; prioritaire                               |
| `DEPLOY_PORT`         | non                 | Port SFTP, 22 par défaut                                                                                                                    |
| `DEPLOY_KNOWN_HOSTS`  | non, recommandé     | Ligne(s) `known_hosts` du serveur (`ssh-keyscan <hôte>` depuis un poste de confiance). Sans elle : relevé à la volée, avec un avertissement |
| `DEPLOY_PATH_LANDING` | oui                 | `/sites/spendup.ch`                                                                                                                         |
| `DEPLOY_PATH_DEMO`    | oui                 | `/sites/demo.spendup.ch`                                                                                                                    |
| `DEPLOY_PATH_APP`     | oui                 | `/sites/app.spendup.ch`                                                                                                                     |
| `ENV_WEB`             | oui                 | Contenu du `.env` utilisé pour les builds web (au minimum `VITE_API_BASE_URL` de prod)                                                      |
| `ENV_LANDING`         | si utilisé en local | Contenu de `.env.landing.local`                                                                                                             |
| `ENV_DEMO`            | si utilisé en local | Contenu de `.env.demo.local`                                                                                                                |
| `ENV_APP`             | si utilisé en local | Contenu de `.env.app.local`                                                                                                                 |

Les chemins sont absolus, vus depuis la racine de l’utilisateur SFTP ; le script refuse un chemin vide, relatif, `/` ou contenant `..`.

Pour `ENV_*` : copier le contenu des fichiers qui servent aujourd’hui au dépôt manuel. Les valeurs `VITE_*` finissent dans le bundle public, mais **retirer de `ENV_WEB` tout ce qui n’est pas `VITE_*`** et `VITE_GOOGLE_DESKTOP_CLIENT_SECRET` (secret de l’app de bureau, lu côté Rust, inutile au web).

## Premier déploiement

1. Créer les secrets ci-dessus.
2. Actions → Deploy → _Run workflow_ sur `master`, **Simulation cochée** : vérifier dans le journal les dossiers et le nombre de fichiers par cible.
3. Relancer sans simulation. Sans manifeste distant, tout est envoyé et **rien n’est supprimé** : les anciens fichiers du dépôt manuel (vieux `assets/*.js` hachés) restent sur le serveur, sans gêne. Les supprimer à la main si on veut un dossier propre.
4. Vérifier spendup.ch, demo.spendup.ch, app.spendup.ch (connexion, en-têtes CSP).

Ne plus déposer à la main ensuite : un fichier envoyé hors workflow n’est pas dans le manifeste (il n’est jamais supprimé, mais il peut être écrasé).

## En cas d’échec

| Symptôme                                         | Piste                                                                                     |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Job `ci` rouge                                   | Rien n’est déployé. Corriger comme dans [`validate-and-ship.md`](validate-and-ship.md).   |
| Avertissement `VITE_API_BASE_URL (https) absent` | Compléter `ENV_WEB` ou `ENV_<CIBLE>`.                                                     |
| `Host key verification failed`                   | Clé d’hôte changée : vérifier puis mettre à jour `DEPLOY_KNOWN_HOSTS`.                    |
| `Login failed` / `Access failed`                 | Utilisateur, mot de passe ou clé ; vérifier que SSH/SFTP est activé sur l’hébergement.    |
| Échec en cours d’envoi                           | Relancer : l’ancien manifeste est toujours en place, les fichiers déjà envoyés repartent. |

Retour arrière : revert sur `master` (le push redéploie la version précédente), ou _Run workflow_ sur un commit antérieur via une branche.

## Release web + desktop Windows

Le MSI (`public/downloads/`) est versionné : après `npm run tauri:publish-msi` et le commit, le push sur `master` le met en ligne sur spendup.ch (détail : [`tauri-desktop.md`](tauri-desktop.md)).
