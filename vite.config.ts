/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';

import { defineConfig, loadEnv, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import vuetify from 'vite-plugin-vuetify';
import vueDevTools from 'vite-plugin-vue-devtools';
import { buildCspProdEnforce, CSP_DEV_REPORT_ONLY, SECURITY_HEADERS_BASE } from './src/security/csp';
import {
    apacheHeadersCsp,
    excludeDesktopInstaller,
    excludeDownloadsOutsideLanding,
    netlifyHeadersCsp,
    ocrAssets,
    vueTablerIconsTreeshake
} from './vite.plugins';

/** Injecte une CSP enforce en meta sur le HTML de build (filet si le CDN omet le header). */
function htmlCspMetaPlugin(cspProd: string): Plugin {
    return {
        name: 'spendup-html-csp-meta',
        transformIndexHtml: {
            order: 'pre',
            handler(html, ctx) {
                if (ctx.server) return html;
                const meta = `<meta http-equiv="Content-Security-Policy" content="${cspProd}" />`;
                return html.replace(/<head>/i, `<head>\n        ${meta}`);
            }
        }
    };
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const cspProd = buildCspProdEnforce(env.VITE_API_BASE_URL || 'http://localhost:5124');
    // Builds web par cible (VITE_TARGET) : dist/landing, dist/demo, dist/app. Sans cible : dist/ (Tauri, dev).
    const target = env.VITE_TARGET || '';
    const outDir = target ? `dist/${target}` : 'dist';

    return {
        clearScreen: false,
        plugins: [
            vue(),
            // Vue DevTools : serveur de dev uniquement (ni build, ni Vitest)
            // (ni banc visuel : son bouton flottant entrerait dans les captures)
            ...(command === 'serve' && !process.env.VITEST && mode !== 'visual' ? [vueDevTools()] : []),
            vueTablerIconsTreeshake(),
            vuetify({ autoImport: true }),
            htmlCspMetaPlugin(cspProd),
            netlifyHeadersCsp(cspProd, outDir),
            apacheHeadersCsp(cspProd, outDir),
            excludeDesktopInstaller(outDir),
            // OCR des tickets servi par Spend.Up ; la vitrine n'a pas l'app
            ocrAssets(target !== 'landing'),
            ...(target && target !== 'landing' ? [excludeDownloadsOutsideLanding(outDir)] : [])
        ],
        build: { outDir },
        /**
         * vue-i18n v9 compile les messages via `new Function` par défaut → casse CSP prod
         * (`script-src` sans `unsafe-eval`). Le JIT (v9.3+) évite eval tout en gardant les JSON runtime.
         * @see https://vue-i18n.intlify.dev/guide/advanced/optimization.html#jit-compilation
         */
        define: {
            __INTLIFY_JIT_COMPILATION__: true
        },
        resolve: {
            alias: {
                '@': fileURLToPath(new URL('./src', import.meta.url))
            }
        },
        server: {
            strictPort: true,
            // Banc visuel : plusieurs passages de tests partagent le serveur ; une mise à jour à chaud
            // rechargerait leurs pages en cours. Les fichiers modifiés sont servis au chargement suivant.
            ...(mode === 'visual' ? { hmr: false } : {}),
            headers: {
                ...SECURITY_HEADERS_BASE,
                'Content-Security-Policy-Report-Only': CSP_DEV_REPORT_ONLY
            }
        },
        preview: {
            headers: {
                ...SECURITY_HEADERS_BASE,
                'Content-Security-Policy': cspProd
            }
        },
        test: {
            environment: 'jsdom',
            globals: false,
            setupFiles: ['./src/test/setup.ts'],
            include: ['src/**/*.{test,spec}.ts'],
            clearMocks: true,
            restoreMocks: true,
            css: true,
            server: {
                deps: {
                    inline: ['vuetify']
                }
            }
        }
    };
});
