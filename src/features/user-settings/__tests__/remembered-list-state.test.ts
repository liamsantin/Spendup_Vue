import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import { createTestPinia } from '@/test/pinia';
import { useRememberedListState } from '@/features/user-settings/remembered-list-state';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';

const showInactive = ref(true);

const ListPage = defineComponent({
    setup() {
        useRememberedListState('demo-list', showInactive);
        return () => h('div', 'liste');
    }
});

function makeRouter() {
    return createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/liste', component: ListPage },
            { path: '/ailleurs', component: { render: () => h('div', 'ailleurs') } }
        ]
    });
}

async function visit(router: ReturnType<typeof makeRouter>, path: string) {
    await router.push(path);
    await router.isReady();
    // Laisse aboutir le `router.replace` lancé par la page à son montage.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
}

beforeEach(() => {
    createTestPinia();
    sessionStorage.clear();
    showInactive.value = true;
});

afterEach(() => sessionStorage.clear());

describe('filtres des listes gardés pour la session (`rememberListFilters`)', () => {
    it('réglage actif : retour par le menu (sans paramètres) → filtres et « inactifs » rétablis', async () => {
        useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, rememberListFilters: true };
        const router = makeRouter();
        mount(defineComponent({ render: () => h(RouterView) }), { global: { plugins: [router] } });

        await visit(router, '/liste?q=loyer&sort=amount');
        showInactive.value = false;
        await nextTick();
        await visit(router, '/ailleurs');
        showInactive.value = true;
        await visit(router, '/liste');

        expect(router.currentRoute.value.query).toEqual({ q: 'loyer', sort: 'amount' });
        expect(showInactive.value).toBe(false);
    });

    it('réglage coupé : rien n’est gardé', async () => {
        const router = makeRouter();
        mount(defineComponent({ render: () => h(RouterView) }), { global: { plugins: [router] } });

        await visit(router, '/liste?q=loyer');
        await visit(router, '/ailleurs');
        await visit(router, '/liste');

        expect(router.currentRoute.value.query).toEqual({});
        expect(sessionStorage.length).toBe(0);
    });
});
