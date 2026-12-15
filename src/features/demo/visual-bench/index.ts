import { AppError } from '@/utils/errors/app-error';

/**
 * Banc visuel (build de test `--mode visual`, jamais déployé) : réponses simulées pour les appels
 * que la démo verrouille (« Disponible avec un compte. », 403). Chargé seulement dans ce build.
 *
 * Une réponse par fichier de domaine dans `./routes/<domaine>.ts`, qui exporte `routes: BenchRoute[]`.
 * Les données doivent être fixes (aucune date du jour, aucun hasard) : la page doit s'afficher
 * à l'identique à chaque passage.
 */
export interface BenchRoute {
    /** `GET`, `POST`, `PUT`, `PATCH`, `DELETE`. */
    method: string;
    /** Chemin de l'API, segments variables en `:nom` (ex. `/api/tags/:id`). */
    pattern: string;
    /** Corps renvoyé, déjà dépaqueté (même contrat que `handleDemoRequest`). */
    respond: (params: Record<string, string>, query: URLSearchParams, body: unknown) => unknown;
}

const modules = import.meta.glob<{ routes: BenchRoute[] }>('./routes/*.ts', { eager: true });

const ROUTES: BenchRoute[] = Object.values(modules).flatMap((module) => module.routes ?? []);

function pathOf(url: string): { path: string; query: URLSearchParams } {
    const raw = url.startsWith('http://') || url.startsWith('https://') ? new URL(url).pathname + new URL(url).search : url;
    const [path, qs = ''] = raw.split('?');
    return { path: path.replace(/\/+$/, '') || '/', query: new URLSearchParams(qs) };
}

function match(path: string, pattern: string): Record<string, string> | null {
    const actual = path.split('/').filter(Boolean);
    const expected = pattern.split('/').filter(Boolean);
    if (actual.length !== expected.length) return null;
    const params: Record<string, string> = {};
    for (let i = 0; i < expected.length; i += 1) {
        if (expected[i].startsWith(':')) params[expected[i].slice(1)] = decodeURIComponent(actual[i]);
        else if (expected[i] !== actual[i]) return null;
    }
    return params;
}

type DemoHandler = (method: string, url: string, body?: unknown) => unknown;

/** Démo d'abord ; si elle verrouille l'appel (403), réponse simulée du banc quand il y en a une. */
export function handleWithVisualBench(handle: DemoHandler, method: string, url: string, body?: unknown): unknown {
    try {
        return handle(method, url, body);
    } catch (error) {
        if (!(error instanceof AppError) || error.status !== 403) throw error;
        const verb = method.toUpperCase();
        const { path, query } = pathOf(url);
        for (const route of ROUTES) {
            if (route.method !== verb) continue;
            const params = match(path, route.pattern);
            if (params) return route.respond(params, query, body);
        }
        throw error;
    }
}
