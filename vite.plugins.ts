import { readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

/**
 * L’installeur Windows vit dans `public/downloads/` pour être servi par le site.
 * Or `dist/` sert aussi de `frontendDist` à Tauri : sans ça, chaque build embarquerait
 * l’installeur précédent dans l’app (poids cumulatif à chaque release).
 */
export function excludeDesktopInstaller(outDir = 'dist'): Plugin {
    return {
        name: 'spendup-exclude-desktop-installer',
        apply: 'build',
        async closeBundle() {
            if (!process.env.TAURI_ENV_PLATFORM) return;
            await rm(resolve(process.cwd(), outDir, 'downloads'), { recursive: true, force: true });
        }
    };
}

/**
 * Les cibles `demo` et `app` n'ont pas besoin de l'installeur Windows ni des fichiers `downloads/` :
 * seul le site public (landing) les sert.
 */
export function excludeDownloadsOutsideLanding(outDir: string): Plugin {
    return {
        name: 'spendup-exclude-downloads-outside-landing',
        apply: 'build',
        async closeBundle() {
            await rm(resolve(process.cwd(), outDir, 'downloads'), { recursive: true, force: true });
        }
    };
}

/**
 * `public/_headers` (Netlify) est copié tel quel dans `dist/` : sa CSP figée n’autorise
 * que localhost en `connect-src`. Un header CSP s’applique en plus de la meta CSP (le
 * navigateur impose les deux), donc on y réécrit la politique calculée pour le build —
 * sinon l’API de prod (`VITE_API_BASE_URL`) et SignalR seraient bloqués.
 */
export function netlifyHeadersCsp(csp: string, outDir = 'dist'): Plugin {
    return {
        name: 'spendup-netlify-headers-csp',
        apply: 'build',
        async closeBundle() {
            const file = resolve(process.cwd(), outDir, '_headers');
            let content: string;
            try {
                content = await readFile(file, 'utf8');
            } catch {
                return;
            }
            const next = content.replace(/^(\s*Content-Security-Policy:).*$/m, `$1 ${csp}`);
            if (next !== content) await writeFile(file, next, 'utf8');
        }
    };
}

/**
 * Équivalent Apache de `netlifyHeadersCsp` : `public/.htaccess` contient le marqueur
 * `__CSP__`, remplacé dans `dist/.htaccess` par la politique calculée pour le build.
 */
export function apacheHeadersCsp(csp: string, outDir = 'dist'): Plugin {
    return {
        name: 'spendup-apache-headers-csp',
        apply: 'build',
        async closeBundle() {
            const file = resolve(process.cwd(), outDir, '.htaccess');
            let content: string;
            try {
                content = await readFile(file, 'utf8');
            } catch {
                return;
            }
            const next = content.replace('__CSP__', () => csp.replace(/"/g, '\\"'));
            if (next !== content) await writeFile(file, next, 'utf8');
        }
    };
}

/**
 * Réécrit les imports nommés `vue-tabler-icons` vers les fichiers individuels
 * (`icons/FooIcon.js`) pour permettre le tree-shaking. Le barrel ES (~6 Mo)
 * n’est jamais chargé en prod.
 */
export function vueTablerIconsTreeshake(): Plugin {
    const namedImportRe = /import\s*\{([^}]+)\}\s*from\s*['"]vue-tabler-icons['"]\s*;?/g;

    return {
        name: 'vue-tabler-icons-treeshake',
        enforce: 'pre',
        transform(code, id) {
            if (id.includes('node_modules')) return null;
            if (!/\.(vue|ts|tsx|js|jsx)$/.test(id)) return null;
            if (!code.includes('vue-tabler-icons')) return null;

            let changed = false;
            const next = code.replace(namedImportRe, (full, body: string) => {
                // Laisser les imports type-only sur le barrel (effacés à la compile).
                if (/^\s*type\s/.test(body.trim()) && !body.includes(',')) {
                    return full;
                }

                const specs = body
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);

                const lines: string[] = [];
                for (const spec of specs) {
                    if (spec.startsWith('type ')) {
                        const name = spec.slice(5).trim();
                        lines.push(`import type { ${name} } from 'vue-tabler-icons';`);
                        continue;
                    }
                    const asMatch = spec.match(/^(\w+)\s+as\s+(\w+)$/);
                    if (asMatch) {
                        const [, exported, local] = asMatch;
                        lines.push(`import ${local} from 'vue-tabler-icons/icons/${exported}.js';`);
                        changed = true;
                        continue;
                    }
                    lines.push(`import ${spec} from 'vue-tabler-icons/icons/${spec}.js';`);
                    changed = true;
                }
                return lines.join('\n');
            });

            return changed ? { code: next, map: null } : null;
        }
    };
}

/** Langues de l'OCR des tickets (modèles `4.0.0_best_int` de `@tesseract.js-data`). */
export const OCR_LANGUAGES = ['fra', 'deu', 'ita', 'eng'] as const;

/** Variantes du moteur, toutes en LSTM seul : le worker choisit selon le SIMD de l'appareil. */
const OCR_CORE_FILES = ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'];

/** Fichiers servis sous `ocr/` (moteur OCR, modèles, lecteur de codes) : chemin servi → lecture (modèles décompressés, servis sans `.gz`). */
async function ocrAssetMap(): Promise<Map<string, () => Promise<Buffer>>> {
    const { gunzipSync } = await import('node:zlib');
    const root = process.cwd();
    const map = new Map<string, () => Promise<Buffer>>();
    map.set('ocr/worker.min.js', () => readFile(resolve(root, 'node_modules/tesseract.js/dist/worker.min.js')));
    for (const file of OCR_CORE_FILES) {
        map.set(`ocr/core/${file}`, () => readFile(resolve(root, 'node_modules/tesseract.js-core', file)));
    }
    // Lecture des QR et codes 2D dans une image fixe (zxing-wasm) : même règle, servi par Spend.Up.
    map.set('ocr/codes/zxing_reader.wasm', () => readFile(resolve(root, 'node_modules/zxing-wasm/dist/reader/zxing_reader.wasm')));
    for (const lang of OCR_LANGUAGES) {
        map.set(`ocr/lang/${lang}.traineddata`, async () =>
            gunzipSync(await readFile(resolve(root, `node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`)))
        );
    }
    return map;
}

/**
 * OCR des tickets, entièrement sur l'appareil : le worker, le moteur WebAssembly et les modèles de langue de
 * tesseract.js sont servis par Spend.Up (`ocr/…`), jamais par un CDN. Servis par le serveur de dev, émis au build
 * (sauf la vitrine, qui n'a pas l'app). Chaque fichier n'est chargé qu'au premier usage de l'OCR.
 */
export function ocrAssets(enabled = true): Plugin {
    let assets: Map<string, () => Promise<Buffer>> | null = null;
    const load = async () => (assets ??= await ocrAssetMap());
    return {
        name: 'spendup-ocr-assets',
        configureServer(server) {
            server.middlewares.use(async (req, res, next) => {
                const path = (req.url ?? '').split('?')[0].replace(/^\//, '');
                if (!path.startsWith('ocr/')) return next();
                const read = (await load()).get(path);
                if (!read) return next();
                res.setHeader(
                    'Content-Type',
                    path.endsWith('.js') ? 'text/javascript' : path.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'
                );
                res.end(await read());
            });
        },
        async generateBundle() {
            if (!enabled) return;
            for (const [fileName, read] of await load()) {
                this.emitFile({ type: 'asset', fileName, source: await read() });
            }
        }
    };
}
