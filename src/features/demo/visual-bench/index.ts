import { AppError } from '@/utils/errors/app-error';
import { visualBenchData } from '@/utils/helpers/visual-bench-helpers';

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
    /**
     * Nom d'un jeu de données : la route remplace alors une réponse que la démo donne déjà (200, ex. une liste
     * vide de partages ou d'invitations), mais seulement dans les tests qui le demandent
     * (`test.use({ benchData: ['<nom>'] })`) ; les autres gardent la réponse de la démo (état vide).
     * Sans ce champ, la route ne répond qu'à la place d'un appel verrouillé (403).
     */
    replaces?: string;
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

function findRoute(
    routes: readonly BenchRoute[],
    verb: string,
    path: string,
    accept: (route: BenchRoute) => boolean
): { route: BenchRoute; params: Record<string, string> } | null {
    for (const route of routes) {
        if (route.method !== verb || !accept(route)) continue;
        const params = match(path, route.pattern);
        if (params) return { route, params };
    }
    return null;
}

/**
 * Réponse simulée d'abord quand le test a demandé son jeu de données (`replaces`) ; sinon la démo, puis,
 * si elle verrouille l'appel (403), la réponse simulée du banc quand il y en a une.
 */
export function handleWithVisualBench(
    handle: DemoHandler,
    method: string,
    url: string,
    body?: unknown,
    routes: readonly BenchRoute[] = ROUTES
): unknown {
    const verb = method.toUpperCase();
    const { path, query } = pathOf(url);
    const data = visualBenchData();
    if (data.length) {
        const replaced = findRoute(routes, verb, path, (route) => route.replaces !== undefined && data.includes(route.replaces));
        if (replaced) return replaced.route.respond(replaced.params, query, body);
    }
    try {
        return handle(method, url, body);
    } catch (error) {
        if (!(error instanceof AppError) || error.status !== 403) throw error;
        const locked = findRoute(routes, verb, path, (route) => route.replaces === undefined);
        if (locked) return locked.route.respond(locked.params, query, body);
        throw error;
    }
}
