import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
    apiConnectSources,
    buildCspProdEnforce,
    buildProdConnectSrc,
    CSP_DEV_REPORT_ONLY,
    CSP_PROD_ENFORCE,
    SECURITY_HEADERS_BASE
} from '../csp';

const tauriConf = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../src-tauri/tauri.conf.json'), 'utf8')) as {
    app: {
        security: {
            csp: Record<string, string> | null;
            devCsp?: Record<string, string>;
        };
    };
};

describe('csp', () => {
    it('prod enforce sans unsafe-eval ni wildcards https:/wss:', () => {
        expect(CSP_PROD_ENFORCE).toContain("default-src 'self'");
        expect(CSP_PROD_ENFORCE).toContain('https://accounts.google.com');
        // Pas de joker localhost : seule l’origine exacte de l’API (ici celle du build local) est ouverte.
        expect(CSP_PROD_ENFORCE).not.toContain('localhost:*');
        expect(CSP_PROD_ENFORCE).not.toContain('127.0.0.1:*');
        expect(CSP_PROD_ENFORCE).toContain('http://localhost:5124');
        expect(CSP_PROD_ENFORCE).toContain('ws://localhost:5124');
        // `'wasm-unsafe-eval'` (moteur OCR) n'autorise pas `eval` ; `'unsafe-eval'` reste interdit
        expect(CSP_PROD_ENFORCE).not.toContain("'unsafe-eval'");
        expect(CSP_PROD_ENFORCE).toContain("'wasm-unsafe-eval'");
        expect(CSP_PROD_ENFORCE).toContain("worker-src 'self' blob:");
        // Pas de source « https: » / « wss: » nue (wildcard schéma).
        expect(CSP_PROD_ENFORCE).not.toMatch(/connect-src[^;]*?(?:^|[\s;])https:(?=[\s;]|$)/);
        expect(CSP_PROD_ENFORCE).not.toMatch(/connect-src[^;]*?(?:^|[\s;])wss:(?=[\s;]|$)/);
        // Preview PDF : iframe blob: (même origine), jamais l’origine API.
        expect(CSP_PROD_ENFORCE).toMatch(/frame-src[^;]*\bblob:/);
        expect(CSP_PROD_ENFORCE).toMatch(/frame-src[^;]*https:\/\/accounts\.google\.com/);
        // Aucune image externe : une adresse d'image ne peut pas emporter de texte (import en démo, E4).
        expect(CSP_PROD_ENFORCE).toContain("img-src 'self' data: blob:;");
        expect(CSP_DEV_REPORT_ONLY).not.toMatch(/img-src[^;]*https?:/);
    });

    it('buildCspProdEnforce injecte l’origine API + wss', () => {
        const csp = buildCspProdEnforce('https://api.spendup.test');
        expect(csp).toContain('https://api.spendup.test');
        expect(csp).toContain('wss://api.spendup.test');
        expect(buildProdConnectSrc('http://localhost:5124')).toContain('http://localhost:5124');
        expect(apiConnectSources('not-a-url')).toEqual([]);
    });

    it('dev report-only autorise HMR', () => {
        expect(CSP_DEV_REPORT_ONLY).toContain('unsafe-eval');
        expect(CSP_DEV_REPORT_ONLY).toContain('ws:');
    });

    it('expose les headers de base', () => {
        expect(SECURITY_HEADERS_BASE['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
        expect(SECURITY_HEADERS_BASE['X-Content-Type-Options']).toBe('nosniff');
        expect(SECURITY_HEADERS_BASE['Permissions-Policy']).toContain('camera=(self)');
        expect(SECURITY_HEADERS_BASE['Permissions-Policy']).toContain('microphone=()');
    });
});

describe('tauri.conf.json CSP', () => {
    it('prod csp alignée + IPC Tauri sans wildcard https:', () => {
        const csp = tauriConf.app.security.csp;
        expect(csp).not.toBeNull();
        if (!csp) throw new Error('expected csp');
        expect(csp['script-src']).toContain("'self'");
        expect(csp['script-src']).not.toContain("'unsafe-eval'");
        expect(csp['worker-src']).toBe("'self' blob:");
        expect(csp['connect-src']).toContain('ipc:');
        expect(csp['connect-src']).toContain('http://ipc.localhost');
        expect(csp['connect-src']).toContain('https://accounts.google.com');
        expect(csp['connect-src']).toContain('https://api.spendup.ch');
        expect(csp['connect-src']).toContain('wss://api.spendup.ch');
        // Prod du bureau : aucun service local joignable (le dev passe par `devCsp`).
        expect(csp['connect-src']).not.toContain('localhost:*');
        expect(csp['connect-src']).not.toContain('127.0.0.1:*');
        expect(csp['connect-src']).not.toMatch(/(?:^|\s)https:(?=\s|$)/);
        expect(csp['connect-src']).not.toMatch(/(?:^|\s)wss:(?=\s|$)/);
        expect(csp['img-src']).toContain('asset:');
        expect(csp['img-src']).toContain('http://asset.localhost');
        expect(csp['img-src']).not.toMatch(/(?:^|\s)https:(?=\s|$)/);
        expect(tauriConf.app.security.devCsp?.['img-src']).not.toMatch(/(?:^|\s)https:(?=\s|$)/);
        expect(csp['object-src']).toBe("'none'");
        expect(csp['frame-src']).toContain('blob:');
        expect(csp['frame-src']).toContain('https://accounts.google.com');
    });

    it('devCsp autorise HMR tout en gardant IPC', () => {
        const devCsp = tauriConf.app.security.devCsp;
        expect(devCsp).toBeDefined();
        if (!devCsp) throw new Error('expected devCsp');
        expect(devCsp['script-src']).toContain('unsafe-eval');
        expect(devCsp['connect-src']).toContain('ws:');
        expect(devCsp['connect-src']).toContain('ipc:');
        expect(devCsp['connect-src']).toContain('http://ipc.localhost');
        expect(devCsp['frame-src']).toContain('blob:');
    });
});
