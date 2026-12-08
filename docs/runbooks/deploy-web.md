# Runbook — déploiement web

> Relu : 2026-12-08

`npm run deploy` construit les trois sites puis les envoie par SFTP sur l’hébergement Infomaniak, **depuis le poste** (plus de déploiement par GitHub).

| Élément | Fichier                                                                           |
| ------- | --------------------------------------------------------------------------------- |
| Script  | `scripts/deploy.mjs` (Node, SFTP par `ssh2`, aucun outil à installer)             |
| Accès   | `.env.deploy.local`, non versionné ; modèle versionné : `.env.deploy.example`     |
| Builds  | `.env`, `.env.<cible>`, `.env.<cible>.local` du poste, comme pour `npm run build` |

## Commandes

| Commande                       | Effet                                                                   |
| ------------------------------ | ----------------------------------------------------------------------- |
| `npm run deploy`               | Build puis envoi de landing, demo et app                                |
| `npm run deploy -- demo app`   | Seulement ces cibles                                                    |
| `npm run deploy -- --dry-run`  | Build puis plan (fichiers à envoyer et à supprimer), rien n’est écrit   |
| `npm run deploy -- --no-build` | Envoie `dist/<cible>` tel quel                                          |
| `npm run deploy -- --force`    | Autorise une branche autre que `master` ou des changements non commités |

Avant : `npm run validate` (la CI GitHub continue de tourner sur les push, mais ne bloque plus le déploiement).

## Déroulé

1. Contrôles : branche `master` et arbre propre (sauf `--force`), `.env.deploy.local` complet, chemins distants valides.
2. Pour chaque cible : avertissement si `VITE_API_BASE_URL` n’est pas en https (le build viserait `http://localhost:5124`), puis `npm run build:<cible>` → `dist/<cible>` (avec son `.htaccess` CSP).
3. Connexion SFTP, empreinte du serveur vérifiée, puis envoi landing, demo, app.

Garanties :

- **Seuls les fichiers modifiés partent.** Un manifeste `.deploy-manifest` (sha256 + chemin) est déposé dans chaque dossier distant et comparé au build suivant (même format qu’avec l’ancien workflow : pas de renvoi complet).
- **Les points d’entrée partent en dernier** (`*.html`, `.htaccess`, `_headers`) : les nouvelles ressources sont en ligne quand `index.html` change.
- **Suppressions limitées** : seuls les fichiers de l’ancien manifeste absents du nouveau build sont supprimés, jamais hors du dossier de la cible. Aucun dossier n’est supprimé.
- **Le dossier distant n’est jamais créé** : s’il manque, le script s’arrête et liste le dossier parent.
- Le serveur est reconnu par son empreinte (`DEPLOY_HOST_FINGERPRINT`) : sans elle, ou si elle change, aucune connexion.

## Mise en place (une fois)

1. Copier `.env.deploy.example` en `.env.deploy.local` et le compléter : hôte, utilisateur, mot de passe (ou `DEPLOY_SSH_KEY_PATH`), dossiers. **Ce fichier reste sur le poste** : jamais dans le dépôt ni dans un chat.
2. Laisser `DEPLOY_HOST_FINGERPRINT` vide et lancer `npm run deploy -- --dry-run --no-build` : le script affiche l’empreinte présentée par le serveur et s’arrête. La vérifier (`ssh-keyscan -p 22 <hôte> | ssh-keygen -lf -` donne la même valeur), puis la recopier.
3. Relancer en `--dry-run` : vérifier les dossiers et le nombre de fichiers par cible.
4. `npm run deploy`.

Les dossiers sont relatifs au dossier de connexion SFTP (`sites/spendup.ch`, `sites/demo.spendup.ch`, `sites/app.spendup.ch`) ; un chemin absolu est aussi accepté. Le script refuse un chemin vide, `.`, `~` ou contenant `..`.

Les valeurs `VITE_*` des `.env` finissent dans le bundle public : n’y mettre aucun secret serveur.

## En cas d’échec

| Symptôme                                       | Piste                                                                                     |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `DEPLOY_HOST_FINGERPRINT manquant`             | Premier lancement : vérifier l’empreinte affichée, la recopier dans `.env.deploy.local`.  |
| `empreinte du serveur inattendue`              | Clé du serveur changée : vérifier auprès d’Infomaniak avant de mettre l’empreinte à jour. |
| `All configured authentication methods failed` | Utilisateur, mot de passe ou clé ; vérifier que SSH/SFTP est activé sur l’hébergement.    |
| `dossier distant … introuvable`                | Corriger `DEPLOY_PATH_<CIBLE>` d’après la liste affichée.                                 |
| `branche … : le déploiement part de master`    | Passer sur `master`, ou `--force` en connaissance de cause.                               |
| Échec en cours d’envoi                         | Relancer : l’ancien manifeste est toujours en place, les fichiers déjà envoyés repartent. |

Retour arrière : `git checkout <commit antérieur>` puis `npm run deploy -- --force`, et revenir sur `master`.

## Release web + desktop Windows

Le MSI (`public/downloads/`) est versionné : après `npm run tauri:publish-msi` et le commit sur `master`, `npm run deploy` le met en ligne sur spendup.ch (détail : [`tauri-desktop.md`](tauri-desktop.md)).
