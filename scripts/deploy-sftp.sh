#!/usr/bin/env bash
# Envoie dist/<cible> sur l'hébergement par SFTP, en n'envoyant que les fichiers modifiés.
#
# Usage : scripts/deploy-sftp.sh <cible> <dossier distant>
#   ex.   scripts/deploy-sftp.sh landing sites/spendup.ch
# Le dossier distant est relatif au dossier de connexion SFTP (sans « / » de tête), ou absolu.
#
# Variables d'environnement (fournies par les secrets GitHub, jamais écrites dans le dépôt) :
#   DEPLOY_HOST, DEPLOY_USER       obligatoires
#   DEPLOY_PORT                    facultatif (22 par défaut)
#   LFTP_PASSWORD                  mot de passe SFTP, ou
#   DEPLOY_SSH_KEY_FILE            chemin d'une clé privée déjà écrite sur le runner
#   DEPLOY_DRY_RUN=1               affiche le plan sans rien écrire sur le serveur
#
# Principe : un manifeste (.deploy-manifest : sha256 + chemin) est déposé dans le dossier distant
# à chaque envoi. Au suivant, on compare : seuls les fichiers nouveaux ou changés partent, et seuls
# les fichiers listés dans l'ancien manifeste (donc envoyés par ce script) peuvent être supprimés.
# Rien n'est jamais supprimé hors du dossier de la cible. Sans manifeste distant (premier envoi),
# tout est envoyé et rien n'est supprimé.
set -euo pipefail

die() { echo "::error::$*" >&2; exit 1; }

target="${1:-}"
remote="${2:-}"
local_dir="dist/$target"
manifest=".deploy-manifest"

[[ -n $target ]] || die "cible manquante (landing, demo ou app)"
[[ -d $local_dir ]] || die "$local_dir introuvable : lancer le build de la cible d'abord"
[[ -f $local_dir/index.html ]] || die "$local_dir/index.html absent : build incomplet"
remote="${remote%/}"
[[ -n $remote && $remote != *..* && $remote != . && $remote != '~' ]] || die "dossier distant de « $target » vide ou refusé (racine, . ou ..) : vérifier le secret DEPLOY_PATH_${target^^}"
: "${DEPLOY_HOST:?secret DEPLOY_HOST manquant}"
: "${DEPLOY_USER:?secret DEPLOY_USER manquant}"
port="${DEPLOY_PORT:-22}"
if [[ -z ${DEPLOY_SSH_KEY_FILE:-} && -z ${LFTP_PASSWORD:-} ]]; then
    die "ni DEPLOY_PASSWORD ni DEPLOY_SSH_KEY : aucun moyen de s'authentifier"
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Manifeste local : "<sha256>  <chemin relatif>", trié.
(cd "$local_dir" && find . -type f ! -name "$manifest" -print0 | sort -z | xargs -0 sha256sum) \
    | sed 's#^\([0-9a-f]\{64\}\) [ *]\./#\1  #' >"$work/new"
if grep -q '["\\]' "$work/new"; then
    die "un nom de fichier de $local_dir contient \" ou \\ : non pris en charge"
fi

lftp_header() {
    echo 'set cmd:fail-exit yes'
    echo 'set net:max-retries 3'
    echo 'set net:reconnect-interval-base 5'
    echo 'set net:timeout 30'
    echo 'set sftp:auto-confirm no'
    if [[ -n ${DEPLOY_SSH_KEY_FILE:-} ]]; then
        echo "set sftp:connect-program \"ssh -a -x -i $DEPLOY_SSH_KEY_FILE\""
        echo "open -u \"$DEPLOY_USER,\" sftp://$DEPLOY_HOST:$port"
    else
        echo "open --env-password -u \"$DEPLOY_USER\" sftp://$DEPLOY_HOST:$port"
    fi
}

# Le dossier distant doit déjà exister : il n'est jamais créé, pour ne pas déployer à côté du site
# quand le secret est faux. En cas d'échec, on affiche où la connexion arrive et ce qu'on y voit.
{ lftp_header; echo "cd \"$remote\""; } >"$work/check.lftp"
if ! lftp -f "$work/check.lftp" >/dev/null 2>"$work/check.err"; then
    echo "[$target] erreur lftp : $(tail -n1 "$work/check.err")" >&2
    { lftp_header; echo 'set cmd:fail-exit no'; echo 'pwd'; echo 'cls -1 --classify'; echo "cls -1 --classify \"$(dirname "$remote")/\""; } >"$work/where.lftp"
    echo "[$target] dossier de connexion, son contenu, puis celui de $(dirname "$remote")/ :" >&2
    lftp -f "$work/where.lftp" 2>&1 | sed 's/^/    /' >&2 || true
    die "dossier distant de « $target » introuvable sur le serveur : corriger le secret DEPLOY_PATH_${target^^} (relatif au dossier de connexion, ex. sites/<domaine>)"
fi

# Ancien manifeste : absent au premier envoi (ou illisible) → tout envoyer, ne rien supprimer.
{ lftp_header; echo "get \"$remote/$manifest\" -o \"$work/old\""; } >"$work/fetch.lftp"
if ! lftp -f "$work/fetch.lftp" >/dev/null 2>&1 || [[ ! -f $work/old ]]; then
    echo "[$target] pas de manifeste distant : envoi complet, aucune suppression."
    : >"$work/old"
fi
# Ne garder de l'ancien manifeste que des lignes bien formées, sans chemin absolu ni « .. ».
grep -E '^[0-9a-f]{64}  [^/"\\]' "$work/old" | grep -v -E '(  |/)\.\.?(/|$)' | sort >"$work/old.clean" || true

paths() { cut -c67- "$1" | sort; }
comm -13 "$work/old.clean" <(sort "$work/new") | cut -c67- | sort >"$work/changed"
comm -23 <(paths "$work/old.clean") <(paths "$work/new") >"$work/removed"

# Les points d'entrée (HTML, .htaccess, _headers) partent en dernier : les ressources qu'ils
# référencent sont déjà en place quand ils changent.
grep -v -E '(^|/)([^/]+\.html|\.htaccess|_headers)$' "$work/changed" >"$work/upload" || true
grep -E '(^|/)([^/]+\.html|\.htaccess|_headers)$' "$work/changed" >>"$work/upload" || true

n_up=$(wc -l <"$work/upload")
n_rm=$(wc -l <"$work/removed")
echo "[$target] → $remote : $n_up fichier(s) à envoyer, $n_rm à supprimer, $(wc -l <"$work/new") au total."

if [[ ${DEPLOY_DRY_RUN:-0} == 1 ]]; then
    sed 's/^/  + /' "$work/upload"
    sed 's/^/  - /' "$work/removed"
    echo "[$target] simulation : rien n'a été écrit sur le serveur."
    exit 0
fi
if [[ $n_up -eq 0 && $n_rm -eq 0 ]]; then
    echo "[$target] rien à faire."
    exit 0
fi

{
    lftp_header
    # Dossiers à créer (uniques), puis envois, puis suppressions, puis manifeste.
    xargs -r -d '\n' -n1 dirname <"$work/upload" | sort -u | while read -r d; do
        [[ $d == . ]] || echo "mkdir -p -f \"$remote/$d\""
    done
    while read -r f; do echo "put \"$local_dir/$f\" -o \"$remote/$f\""; done <"$work/upload"
    while read -r f; do echo "rm -f \"$remote/$f\""; done <"$work/removed"
    echo "put \"$work/new\" -o \"$remote/$manifest\""
} >"$work/push.lftp"

lftp -f "$work/push.lftp"
echo "[$target] déployé."
