import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import { createDemoGuard } from '../demo-guard';

const page = { template: '<div />' };

function demoRouter() {
    const history = createMemoryHistory();
    const router = createRouter({
        history,
        routes: [
            { path: '/app/:page?', component: page },
            { path: '/demo/:page?', component: page }
        ]
    });
    router.beforeEach(createDemoGuard(history));
    return router;
}

/** Retour arrière, une fois la navigation finie. */
function back(router: ReturnType<typeof demoRouter>): Promise<void> {
    return new Promise((resolve) => {
        const stop = router.afterEach(() => {
            stop();
            resolve();
        });
        router.back();
    });
}

describe('createDemoGuard', () => {
    beforeEach(markDemoSession);
    afterEach(clearDemoSession);

    it('mène un lien /app à la page de la démo, filtres et ancre compris', async () => {
        const router = demoRouter();
        await router.push('/app/budgets?create=1#haut');
        expect(router.currentRoute.value.fullPath).toBe('/demo/budgets?create=1#haut');
    });

    it('garde chaque page dans l’historique : le retour arrière n’en saute aucune', async () => {
        const router = demoRouter();
        await router.push('/demo');
        await router.push('/app/budgets');
        await router.push('/app/objectifs');
        await back(router);
        expect(router.currentRoute.value.path).toBe('/demo/budgets');
        await back(router);
        expect(router.currentRoute.value.path).toBe('/demo');
    });

    it('remplace l’adresse d’un remplacement', async () => {
        const router = demoRouter();
        await router.push('/demo');
        await router.push('/app/budgets');
        await router.replace('/app/objectifs');
        await back(router);
        expect(router.currentRoute.value.path).toBe('/demo');
    });

    it('un retour sur une ancienne adresse /app la remplace : le retour suivant ne tourne pas en rond', async () => {
        clearDemoSession();
        const router = demoRouter();
        await router.push('/app/avant');
        await router.push('/app/comptes');
        markDemoSession();
        await router.push('/demo');
        await back(router);
        expect(router.currentRoute.value.path).toBe('/demo/comptes');
        await back(router);
        expect(router.currentRoute.value.path).toBe('/demo/avant');
    });

    it('ne touche à rien hors démo', async () => {
        clearDemoSession();
        const router = demoRouter();
        await router.push('/app/budgets');
        expect(router.currentRoute.value.path).toBe('/app/budgets');
    });
});
