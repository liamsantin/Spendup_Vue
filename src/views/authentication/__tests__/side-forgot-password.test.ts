import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRouter, createWebHistory, RouterView, type Router } from 'vue-router';
import { i18n } from '@/plugins/i18n';

const resetPassword = vi.hoisted(() => vi.fn());
const resetPasswordVaultParams = vi.hoisted(() => vi.fn());

vi.mock('@/features/auth', () => ({ useAuthStore: () => ({ resetPassword, forgotPassword: vi.fn() }) }));
vi.mock('@/features/auth/api', () => ({ authApi: { resetPasswordVaultParams } }));

import SideForgotPassword from '@/views/authentication/SideForgotPassword.vue';

const REQUEST_TITLE = 'Mot de passe oublié ?';
const RESET_TITLE = 'Réinitialiser le mot de passe';

let router: Router;
let wrapper: VueWrapper;

async function open(path: string) {
    await router.push(path);
    wrapper ??= mount(RouterView, { global: { plugins: [router, i18n], stubs: { AnnounceBar: true, Header: true } } });
    await flushPromises();
}

const passwords = () => wrapper.findAll<HTMLInputElement>('input[type="password"]');

/** Les deux routes partagent la page : c'est le jeton du lien, pas l'adresse, qui choisit le formulaire. */
describe('mot de passe oublié et lien de réinitialisation', () => {
    beforeEach(() => {
        resetPasswordVaultParams.mockResolvedValue({ exists: false, hasRecovery: false });
        router = createRouter({
            history: createWebHistory(),
            routes: [
                { path: '/auth', component: { render: () => null } },
                { path: '/auth/forgot-password', component: SideForgotPassword },
                { path: '/auth/reset-password', component: SideForgotPassword }
            ]
        });
    });

    afterEach(() => {
        wrapper.unmount();
        wrapper = undefined as unknown as VueWrapper;
    });

    it('le lien reçu par e-mail ouvre le nouveau mot de passe, et le jeton quitte l’adresse', async () => {
        await open('/auth/reset-password#token=lien-1');

        expect(wrapper.text()).toContain(RESET_TITLE);
        expect(passwords()).toHaveLength(2);
        expect(window.location.href).not.toContain('lien-1');
        expect(router.currentRoute.value.fullPath).toBe('/auth/reset-password');
        expect(resetPasswordVaultParams).toHaveBeenCalledExactlyOnceWith('lien-1');
    });

    it('le nouveau mot de passe part avec le jeton du lien', async () => {
        await open('/auth/reset-password#token=lien-1');
        for (const input of passwords()) await input.setValue('Sacha-2026');
        await wrapper.get('button.auth-submit').trigger('click');
        await flushPromises();

        expect(resetPassword).toHaveBeenCalledExactlyOnceWith('lien-1', 'Sacha-2026', null);
    });

    it('accepte encore un ancien lien « ?token= »', async () => {
        await open('/auth/reset-password?token=ancien');

        expect(passwords()).toHaveLength(2);
        expect(window.location.href).not.toContain('ancien');
        expect(resetPasswordVaultParams).toHaveBeenCalledExactlyOnceWith('ancien');
    });

    it('un second lien ouvert dans le même onglet remplace le premier', async () => {
        await open('/auth/reset-password#token=lien-1');
        await passwords()[0].setValue('Sacha-2026');
        await open('/auth/reset-password#token=lien-2');

        expect(resetPasswordVaultParams).toHaveBeenLastCalledWith('lien-2');
        expect(passwords().map((input) => input.element.value)).toEqual(['', '']);
        expect(window.location.href).not.toContain('lien-2');
    });

    it('sans lien, le code de l’e-mail se colle à la main ; changer de page referme la saisie', async () => {
        await open('/auth/forgot-password');
        await wrapper.get('.auth-shell__link').trigger('click');
        expect(wrapper.text()).toContain(RESET_TITLE);
        expect(wrapper.text()).toContain('Code de réinitialisation');
        const submit = wrapper.get('button.auth-submit');
        expect(submit.attributes('disabled')).toBeDefined();

        await wrapper.get('input[type="text"]').setValue(' code-1 ');
        for (const input of passwords()) await input.setValue('Sacha-2026');
        // le Coffre du compte est lu avant l'envoi : sans quoi ses champs seraient perdus sans prévenir
        expect(submit.attributes('disabled')).toBeDefined();
        await vi.waitFor(() => expect(submit.attributes('disabled')).toBeUndefined(), { timeout: 2000 });
        expect(resetPasswordVaultParams).toHaveBeenCalledExactlyOnceWith('code-1');
        await submit.trigger('click');
        await flushPromises();
        expect(resetPassword).toHaveBeenCalledExactlyOnceWith('code-1', 'Sacha-2026', null);

        await open('/auth/reset-password');
        expect(wrapper.text()).toContain(REQUEST_TITLE);
    });

    it('sans jeton, propose de demander un lien ; changer de page oublie le jeton', async () => {
        await open('/auth/reset-password');
        expect(wrapper.text()).toContain(REQUEST_TITLE);
        expect(passwords()).toHaveLength(0);

        await open('/auth/reset-password#token=lien-1');
        expect(wrapper.text()).toContain(RESET_TITLE);
        await open('/auth/forgot-password');
        expect(wrapper.text()).toContain(REQUEST_TITLE);
        expect(passwords()).toHaveLength(0);
    });
});
