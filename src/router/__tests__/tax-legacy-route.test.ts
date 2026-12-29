import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router';

vi.mock('@/views/app/analyses/AppTaxPage.vue', () => ({ default: { template: '<div />' } }));

import AppRoutes from '@/router/AppRoutes';

describe('ancienne adresse des impôts', () => {
    it('mène à la même déclaration, pas à la page introuvable', async () => {
        const child = (path: string) => (AppRoutes.children as RouteRecordRaw[]).find((route) => route.path === path)!;
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                {
                    path: '/app',
                    children: [child('planning/impots/:publicId?'), child('analyses/impots/:publicId?')]
                }
            ]
        });
        await router.push('/app/analyses/impots/R1?rappel=1');
        expect(router.currentRoute.value.fullPath).toBe('/app/planning/impots/R1?rappel=1');
        await router.push('/app/analyses/impots');
        expect(router.currentRoute.value.path).toBe('/app/planning/impots');
    });
});
