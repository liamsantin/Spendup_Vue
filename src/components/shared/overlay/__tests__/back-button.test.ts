import { describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { useBackButton } from '@/components/shared/overlay/overlayTools';

/** Une page par lettre, une garde asynchrone comme celle de la session, et une surcouche ouverte sur la page affichée. */
async function openOverlayOn(paths: string[]) {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: ['/', '/a', '/b'].map((path) => ({ path, component: { template: '<i />' } }))
    });
    router.beforeEach(() => new Promise<void>((resolve) => setTimeout(resolve, 5)));
    for (const path of paths) await router.push(path);
    const close = vi.fn(() => false);
    const scope = effectScope();
    scope.run(() => useBackButton(router, close));
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    return { router, close, scope, settle, path: () => router.currentRoute.value.path };
}

describe('retour arrière avec une surcouche ouverte', () => {
    it('ferme la surcouche et garde la page, même derrière une garde asynchrone', async () => {
        const { router, close, settle, path } = await openOverlayOn(['/', '/a']);
        router.back();
        await settle();
        expect(close).toHaveBeenCalledOnce();
        expect(path()).toBe('/a');
        // L'historique est resté en place : le retour suivant est de nouveau pris.
        router.back();
        await settle();
        expect(close).toHaveBeenCalledTimes(2);
        expect(path()).toBe('/a');
    });

    it('ne gêne pas un lien suivi pendant qu’elle est ouverte', async () => {
        const { router, close, path } = await openOverlayOn(['/', '/a']);
        await router.push('/b');
        expect(close).not.toHaveBeenCalled();
        expect(path()).toBe('/b');
    });

    it('laisse partir quand elle n’est plus là', async () => {
        const { router, close, scope, settle, path } = await openOverlayOn(['/', '/a']);
        scope.stop();
        router.back();
        await settle();
        expect(close).not.toHaveBeenCalled();
        expect(path()).toBe('/');
    });
});
