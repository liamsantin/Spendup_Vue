/**
 * Build puis déploiement des sites web (spendup.ch, demo, app) par SFTP, depuis ce poste.
 *
 * Usage :
 *   npm run deploy                         # build + envoi des trois cibles
 *   npm run deploy -- demo app             # seulement ces cibles
 *   npm run deploy -- --dry-run            # build + plan d'envoi, rien n'est écrit sur le serveur
 *   npm run deploy -- --no-build           # envoie dist/<cible> tel quel
 *   npm run deploy -- --force              # autorise une branche autre que master ou des changements non commités
 *
 * Accès : `.env.deploy.local` (non versionné, modèle : `.env.deploy.example`). Runbook : docs/runbooks/deploy-web.md.
 *
 * Un manifeste `.deploy-manifest` (sha256 + chemin) est déposé dans chaque dossier distant : seuls les fichiers
 * nouveaux ou modifiés partent, et seuls les fichiers de l'ancien manifeste peuvent être supprimés. Le dossier distant
 * doit déjà exister : il n'est jamais créé.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import ssh2 from 'ssh2';
import { loadEnv } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TARGETS = ['landing', 'demo', 'app'];
const MANIFEST = '.deploy-manifest';
const CONFIG_FILE = '.env.deploy.local';
const CONCURRENCY = 6;
/** Points d'entrée : envoyés en dernier, quand les ressources qu'ils référencent sont en place. */
const ENTRY = /(^|\/)([^/]+\.html|\.htaccess|_headers)$/;

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith('--')));
const dryRun = flags.has('--dry-run');
const noBuild = flags.has('--no-build');
const force = flags.has('--force');
for (const flag of flags) {
    if (!['--dry-run', '--no-build', '--force'].includes(flag)) fail(`option inconnue : ${flag}`);
}
const asked = args.filter((arg) => !arg.startsWith('--'));
for (const target of asked) {
    if (!TARGETS.includes(target)) fail(`cible inconnue : ${target} (landing, demo ou app)`);
}
const targets = asked.length ? TARGETS.filter((target) => asked.includes(target)) : TARGETS;

function fail(message) {
    console.error(`\n✗ ${message}\n`);
    process.exit(1);
}

function run(command) {
    const result = spawnSync(command, { cwd: root, stdio: 'inherit', shell: true });
    if (result.status !== 0) fail(`échec de : ${command}`);
}

function git(...gitArgs) {
    const result = spawnSync('git', gitArgs, { cwd: root, encoding: 'utf8' });
    return result.status === 0 ? result.stdout.trim() : '';
}

/** Lit `.env.deploy.local` (KEY=valeur, # pour commenter) ; les variables d'environnement l'emportent. */
function readConfig() {
    const file = join(root, CONFIG_FILE);
    if (!existsSync(file)) fail(`${CONFIG_FILE} introuvable : copier .env.deploy.example en ${CONFIG_FILE} et le compléter.`);
    const values = {};
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
        if (!match || line.trimStart().startsWith('#')) continue;
        values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
    const get = (key) => process.env[key] || values[key] || '';
    const config = {
        host: get('DEPLOY_HOST'),
        port: Number(get('DEPLOY_PORT') || 22),
        user: get('DEPLOY_USER'),
        password: get('DEPLOY_PASSWORD'),
        keyPath: get('DEPLOY_SSH_KEY_PATH'),
        fingerprint: get('DEPLOY_HOST_FINGERPRINT'),
        paths: Object.fromEntries(TARGETS.map((target) => [target, get(`DEPLOY_PATH_${target.toUpperCase()}`)]))
    };
    if (!config.host) fail(`DEPLOY_HOST manquant dans ${CONFIG_FILE}`);
    if (!config.user) fail(`DEPLOY_USER manquant dans ${CONFIG_FILE}`);
    if (!config.password && !config.keyPath) fail(`ni DEPLOY_PASSWORD ni DEPLOY_SSH_KEY_PATH dans ${CONFIG_FILE}`);
    if (config.keyPath && !existsSync(config.keyPath)) fail(`clé SSH introuvable : ${config.keyPath}`);
    for (const target of targets) config.paths[target] = checkRemote(target, config.paths[target]);
    return config;
}

/** Dossier distant, relatif au dossier de connexion SFTP ou absolu ; refuse vide, racine, `.`, `~` et `..`. */
function checkRemote(target, value) {
    const remote = value.replace(/\/+$/, '');
    const key = `DEPLOY_PATH_${target.toUpperCase()}`;
    if (!remote || remote === '.' || remote === '~' || remote.split('/').includes('..')) {
        fail(`${key} vide ou refusé (racine, . , ~ ou ..) dans ${CONFIG_FILE}`);
    }
    return remote;
}

/** Fichiers de dist/<cible> : chemin relatif (séparateur /) → sha256. */
function localManifest(target) {
    const dir = join(root, 'dist', target);
    if (!existsSync(join(dir, 'index.html'))) fail(`dist/${target}/index.html absent : build incomplet`);
    const files = new Map();
    const walk = (current) => {
        for (const entry of readdirSync(current, { withFileTypes: true })) {
            const full = join(current, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.isFile() && entry.name !== MANIFEST) {
                const path = relative(dir, full).split(sep).join('/');
                if (/["\\\n]/.test(path)) fail(`nom de fichier non pris en charge : ${path}`);
                files.set(path, createHash('sha256').update(readFileSync(full)).digest('hex'));
            }
        }
    };
    walk(dir);
    return files;
}

/** Ancien manifeste ; seules les lignes bien formées, sans chemin absolu ni `.`/`..`, sont gardées. */
function parseManifest(text) {
    const files = new Map();
    for (const line of text.split(/\r?\n/)) {
        const match = /^([0-9a-f]{64}) {2}([^/"\\].*)$/.exec(line);
        if (!match || match[2].split('/').some((part) => part === '.' || part === '..')) continue;
        files.set(match[2], match[1]);
    }
    return files;
}

function serializeManifest(files) {
    return [...files.keys()]
        .sort()
        .map((path) => `${files.get(path)}  ${path}\n`)
        .join('');
}

/** Empreinte au format OpenSSH (`SHA256:…`, base64 sans `=`). */
function fingerprintOf(key) {
    return `SHA256:${createHash('sha256').update(key).digest('base64').replace(/=+$/, '')}`;
}

function connect(config) {
    return new Promise((resolvePromise, reject) => {
        const client = new ssh2.Client();
        let seen = '';
        client
            .on('ready', () => client.sftp((error, sftp) => (error ? reject(error) : resolvePromise({ client, sftp: promisify(sftp) }))))
            .on('error', (error) => {
                if (!config.fingerprint && seen) {
                    reject(
                        new Error(
                            `DEPLOY_HOST_FINGERPRINT manquant. Empreinte présentée par ${config.host} : ${seen}\n` +
                                `  La vérifier (ex. : ssh-keyscan -p ${config.port} ${config.host} | ssh-keygen -lf -), puis l'ajouter à ${CONFIG_FILE}.`
                        )
                    );
                } else if (config.fingerprint && seen && seen !== config.fingerprint) {
                    reject(new Error(`empreinte du serveur inattendue : ${seen} (attendue : ${config.fingerprint}). Connexion refusée.`));
                } else reject(error);
            })
            .connect({
                host: config.host,
                port: config.port,
                username: config.user,
                ...(config.keyPath ? { privateKey: readFileSync(config.keyPath) } : { password: config.password }),
                readyTimeout: 30000,
                hostVerifier: (key) => {
                    seen = fingerprintOf(key);
                    return Boolean(config.fingerprint) && seen === config.fingerprint;
                }
            });
    });
}

function promisify(sftp) {
    const call =
        (method) =>
        (...callArgs) =>
            new Promise((resolvePromise, reject) =>
                sftp[method](...callArgs, (error, value) => (error ? reject(error) : resolvePromise(value)))
            );
    return {
        stat: call('stat'),
        mkdir: call('mkdir'),
        fastPut: call('fastPut'),
        unlink: call('unlink'),
        readFile: call('readFile'),
        writeFile: call('writeFile'),
        realpath: call('realpath'),
        readdir: call('readdir')
    };
}

const NO_SUCH_FILE = 2;
const isMissing = (error) => error?.code === NO_SUCH_FILE;

/** Exécute `task` sur chaque élément, `CONCURRENCY` à la fois. */
async function pool(items, task) {
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const item = items[next++];
            await task(item);
        }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
}

async function deployTarget(sftp, target, remote) {
    const files = localManifest(target);
    const join2 = (path) => posix.join(remote, path);

    try {
        const stats = await sftp.stat(remote);
        if (!stats.isDirectory()) throw Object.assign(new Error('pas un dossier'), { code: NO_SUCH_FILE });
    } catch (error) {
        if (!isMissing(error)) throw error;
        const home = await sftp.realpath('.').catch(() => '?');
        const parent = posix.dirname(remote);
        const list = await sftp.readdir(parent).catch(() => []);
        const names = list
            .map((entry) => entry.filename)
            .filter((name) => !name.startsWith('.'))
            .sort()
            .join(', ');
        fail(
            `[${target}] dossier distant « ${remote} » introuvable (connexion dans ${home}).\n` +
                `  Contenu de « ${parent} » : ${names || '(vide ou illisible)'}\n` +
                `  Corriger DEPLOY_PATH_${target.toUpperCase()} dans ${CONFIG_FILE}.`
        );
    }

    let old = new Map();
    try {
        old = parseManifest((await sftp.readFile(join2(MANIFEST))).toString('utf8'));
    } catch (error) {
        if (!isMissing(error)) throw error;
        console.log(`[${target}] pas de manifeste distant : envoi complet, aucune suppression.`);
    }

    const changed = [...files.keys()].filter((path) => old.get(path) !== files.get(path)).sort();
    const upload = [...changed.filter((path) => !ENTRY.test(path)), ...changed.filter((path) => ENTRY.test(path))];
    const removed = [...old.keys()].filter((path) => !files.has(path)).sort();
    console.log(`[${target}] → ${remote} : ${upload.length} à envoyer, ${removed.length} à supprimer, ${files.size} au total.`);

    if (dryRun) {
        for (const path of upload) console.log(`  + ${path}`);
        for (const path of removed) console.log(`  - ${path}`);
        return;
    }
    if (!upload.length && !removed.length) {
        console.log(`[${target}] rien à faire.`);
        return;
    }

    // Sous-dossiers manquants, du moins profond au plus profond.
    const dirs = [
        ...new Set(
            upload.flatMap((path) => {
                const parts = path.split('/').slice(0, -1);
                return parts.map((_, index) => parts.slice(0, index + 1).join('/'));
            })
        )
    ].sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
    for (const dir of dirs) {
        try {
            await sftp.stat(join2(dir));
        } catch (error) {
            if (!isMissing(error)) throw error;
            await sftp.mkdir(join2(dir));
        }
    }

    const local = join(root, 'dist', target);
    const assets = upload.filter((path) => !ENTRY.test(path));
    const entries = upload.filter((path) => ENTRY.test(path));
    let done = 0;
    const put = async (path) => {
        await sftp.fastPut(join(local, ...path.split('/')), join2(path));
        done += 1;
        if (done % 50 === 0 || done === upload.length) console.log(`[${target}]   ${done}/${upload.length}`);
    };
    await pool(assets, put);
    await pool(entries, put);
    await pool(removed, (path) =>
        sftp.unlink(join2(path)).catch((error) => {
            if (!isMissing(error)) throw error;
        })
    );
    await sftp.writeFile(join2(MANIFEST), serializeManifest(files));
    console.log(`[${target}] déployé.`);
}

// --- Déroulé ---

const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
const dirty = git('status', '--porcelain');
const commit = git('rev-parse', '--short', 'HEAD');
if (!force && branch !== 'master') fail(`branche « ${branch} » : le déploiement part de master (ou --force).`);
if (!force && dirty) fail('changements non commités : les commiter ou les mettre de côté (ou --force).');

const config = readConfig();
console.log(`Déploiement ${dryRun ? '(simulation) ' : ''}de ${targets.join(', ')} — ${branch} @ ${commit}${dirty ? ' (non commité)' : ''}`);

if (!noBuild) {
    for (const target of targets) {
        const api = loadEnv(target, root, 'VITE_').VITE_API_BASE_URL ?? '';
        if (!api.startsWith('https://')) {
            console.warn(`⚠ VITE_API_BASE_URL (https) absent pour « ${target} » : le build visera « ${api || 'http://localhost:5124'} ».`);
        }
        run(`npm run build:${target}`);
    }
}
for (const target of targets) localManifest(target);

let session;
try {
    session = await connect(config);
    for (const target of targets) await deployTarget(session.sftp, target, config.paths[target]);
    console.log(dryRun ? '\nSimulation terminée : rien n’a été écrit sur le serveur.' : '\n✓ Déploiement terminé.');
} catch (error) {
    fail(error instanceof Error ? error.message : String(error));
} finally {
    session?.client.end();
}
