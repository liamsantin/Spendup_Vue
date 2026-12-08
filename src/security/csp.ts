/**
 * Politiques CSP Spend.Up (SPA Vue).
 * - Dev : Report-Only (HMR Vite nécessite unsafe-eval / ws).
 * - Prod : enforce (build hashé + Google GIS). Polices servies par Spend.Up (`@fontsource/inter-tight`).
 * - Desktop Tauri : miroir dans `src-tauri/tauri.conf.json` (`app.security.csp` + `devCsp`)
 *   avec en plus `ipc:` / `http://ipc.localhost` et `asset:` / `http://asset.localhost`.
 *   Tauri ajoute nonces/hashes script au build.
 */

const SHARED = [
    "default-src 'self'",
    // Aucune image externe : avatars du catalogue (même site), photos chargées en `blob:`, QR en `data:`.
    // Une adresse d'image ne peut donc pas emporter de texte vers un autre site.
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // Workers : pdf.js et l'OCR des tickets (servis par Spend.Up), conversion HEIC (worker `blob:` de heic2any).
    // Un worker reste soumis à `connect-src` : il ne peut rien envoyer ailleurs que la page.
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "frame-src 'self' blob: https://accounts.google.com",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'"
] as const;

/** Origins API (HTTP + WS) dérivées de `VITE_API_BASE_URL` — pas de wildcard `https:` / `wss:`. */
export function apiConnectSources(apiBaseUrl: string | null | undefined): string[] {
    const raw = String(apiBaseUrl ?? '')
        .trim()
        .replace(/\/$/, '');
    if (!raw) return [];
    try {
        const url = new URL(raw);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return [];
        const wsProtocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        return [url.origin, `${wsProtocol}//${url.host}`];
    } catch {
        return [];
    }
}

/**
 * connect-src prod : self + Google + origine API (si fournie). Pas de joker `localhost:*` : en cas d’injection,
 * il laisserait parler à n’importe quel service local. Une API locale passe par son origine exacte.
 */
export function buildProdConnectSrc(apiBaseUrl?: string | null): string {
    const parts = ["'self'", 'https://accounts.google.com', 'https://*.googleapis.com', ...apiConnectSources(apiBaseUrl)];
    return `connect-src ${Array.from(new Set(parts)).join(' ')}`;
}

/** Dev / HMR — ne pas enforce (casse Vite). */
export const CSP_DEV_REPORT_ONLY = [
    ...SHARED,
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://accounts.google.com",
    "connect-src 'self' http: https: ws: wss:"
].join('; ');

/**
 * Prod enforce — pas de `unsafe-eval` ni wildcard `https:` / `wss:`.
 * Prérequis : `__INTLIFY_JIT_COMPILATION__` dans vite (sinon vue-i18n → EvalError).
 * Passer `VITE_API_BASE_URL` au build pour autoriser l’API distante + SignalR.
 */
export function buildCspProdEnforce(apiBaseUrl?: string | null): string {
    // `wasm-unsafe-eval` : compilation du moteur OCR (WebAssembly servi par Spend.Up) ; n'autorise pas `eval`.
    return [...SHARED, "script-src 'self' 'wasm-unsafe-eval' https://accounts.google.com", buildProdConnectSrc(apiBaseUrl)].join('; ');
}

/** Défaut build local (localhost API) — surchargé au build via `buildCspProdEnforce`. */
export const CSP_PROD_ENFORCE = buildCspProdEnforce('http://localhost:5124');

export const SECURITY_HEADERS_BASE = {
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    // camera=(self) : scan QR amis (Découvrir). micro / géoloc / paiement restent coupés.
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=()'
} as const;
