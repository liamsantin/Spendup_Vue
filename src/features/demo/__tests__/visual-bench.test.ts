import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BenchRoute } from '@/features/demo/visual-bench';

/**
 * Banc visuel (build de test `--mode visual`) : réponses simulées à la place des appels verrouillés (403) et,
 * à la demande du test (`benchData`), à la place de réponses que la démo donne déjà.
 */

const STORAGE_KEY = 'spendup-visual-bench';

const ROUTES: BenchRoute[] = [
    { method: 'GET', pattern: '/api/tags', respond: () => ['banc'] },
    { method: 'GET', pattern: '/api/shares/:id', respond: (params) => ({ id: params.id, filled: true }), replaces: 'partages' }
];

async function load() {
    vi.resetModules();
    vi.stubEnv('VITE_VISUAL_BENCH', 'true');
    const bench = await import('@/features/demo/visual-bench');
    const helpers = await import('@/utils/helpers/visual-bench-helpers');
    // Même instance d'AppError que les modules rechargés (instanceof).
    const { AppError } = await import('@/utils/errors/app-error');
    const locked = (): never => {
        throw new AppError('Disponible avec un compte.', 403);
    };
    const notFound = (): never => {
        throw new AppError('Introuvable.', 404);
    };
    return { ...bench, ...helpers, locked, notFound };
}

describe('banc visuel : réponses simulées', () => {
    // Premier chargement à froid : les routes du banc importent toute la démo (environ 24 s mesurées seul, le
    // 2026-12-20 ; les chargements suivants prennent 1 s). Fait une fois ici, hors du délai de 5 s des tests.
    beforeAll(async () => {
        await load();
        vi.unstubAllEnvs();
    }, 120_000);
    beforeEach(() => localStorage.clear());
    afterEach(() => {
        localStorage.clear();
        vi.unstubAllEnvs();
    });

    it('répond à la place d’un appel verrouillé (403), pas d’un appel que la démo sert', async () => {
        const { handleWithVisualBench, locked } = await load();
        expect(handleWithVisualBench(locked, 'get', '/api/tags', undefined, ROUTES)).toEqual(['banc']);
        expect(handleWithVisualBench(() => ['démo'], 'GET', '/api/tags', undefined, ROUTES)).toEqual(['démo']);
    });

    it('laisse passer les autres erreurs et un 403 sans réponse simulée', async () => {
        const { handleWithVisualBench, locked, notFound } = await load();
        expect(() => handleWithVisualBench(notFound, 'GET', '/api/tags', undefined, ROUTES)).toThrow('Introuvable.');
        expect(() => handleWithVisualBench(locked, 'GET', '/api/autre', undefined, ROUTES)).toThrow('Disponible avec un compte.');
    });

    it('un jeu de données remplace la réponse de la démo seulement quand le test le demande', async () => {
        const { handleWithVisualBench, locked } = await load();
        const demo = () => ({ empty: true });
        expect(handleWithVisualBench(demo, 'GET', '/api/shares/ABC', undefined, ROUTES)).toEqual({ empty: true });
        // Sans demande, une route `replaces` ne répond pas non plus à la place d'un 403.
        expect(() => handleWithVisualBench(locked, 'GET', '/api/shares/ABC', undefined, ROUTES)).toThrow('Disponible avec un compte.');

        localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings: {}, data: ['partages'] }));
        expect(handleWithVisualBench(demo, 'GET', 'http://localhost:5124/api/shares/ABC?x=1', undefined, ROUTES)).toEqual({
            id: 'ABC',
            filled: true
        });
    });

    it('lit les réglages et les jeux de données posés par le test, et rien hors du banc', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings: { themeActive: 'dark' }, data: ['partages', 3, 'invitations'] }));
        const { visualBenchSettings, visualBenchData } = await load();
        expect(visualBenchSettings()).toEqual({ themeActive: 'dark' });
        expect(visualBenchData()).toEqual(['partages', 'invitations']);

        vi.resetModules();
        vi.stubEnv('VITE_VISUAL_BENCH', 'false');
        const outside = await import('@/utils/helpers/visual-bench-helpers');
        expect(outside.visualBenchSettings()).toEqual({});
        expect(outside.visualBenchData()).toEqual([]);
    });

    it('ignore un stockage illisible', async () => {
        localStorage.setItem(STORAGE_KEY, '{pas du json');
        const { visualBenchSettings, visualBenchData } = await load();
        expect(visualBenchSettings()).toEqual({});
        expect(visualBenchData()).toEqual([]);
    });
});
