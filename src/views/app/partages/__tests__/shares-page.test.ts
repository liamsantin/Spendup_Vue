import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { createTestPinia } from '@/test/pinia';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('@/utils/helpers/fetch-helpers', () => ({ fetchWrapper: api }));
vi.mock('vue-router', async (original) => ({
    ...(await original<typeof import('vue-router')>()),
    useRouter: () => ({ push: vi.fn() })
}));

import { useNotificationsStore } from '@/features/notifications';
import AppSharesPage from '@/views/app/partages/AppSharesPage.vue';

const joint = { publicId: 'acc-1', name: 'Compte commun', isOwned: false, isFamily: true, familyCanManage: true, myRole: 'editor' };

function mountPage(accounts: () => unknown[], recurrences: (url: string) => unknown[] = () => []) {
    api.get.mockImplementation(async (url: string) => {
        if (url === '/api/accounts') return { items: accounts() };
        if (url === '/api/family') return { permissions: { canManageResources: true } };
        if (url.startsWith('/api/recurring-')) return { items: recurrences(url) };
        return { items: [] };
    });
    return mount(AppSharesPage, { global: { plugins: [i18n], stubs: { AppPageShell: { template: '<main><slot /></main>' } } } });
}

describe('page Partages', () => {
    beforeEach(() => {
        createTestPinia();
        api.post.mockReset();
        vi.stubGlobal('confirm', () => true);
    });
    afterEach(() => vi.unstubAllGlobals());

    it('montre sans rechargement un compte qu’un autre membre vient de mettre en commun', async () => {
        const accounts: unknown[] = [];
        const wrapper = mountPage(() => accounts);
        await flushPromises();
        expect(wrapper.text()).not.toContain('Compte commun');

        accounts.push(joint);
        useNotificationsStore().dispatchLocalAccountChanged({ change: 'updated', accountPublicId: 'acc-1' });
        await vi.waitFor(() => expect(wrapper.text()).toContain('Compte commun'));
        wrapper.unmount();
    });

    it.each([
        { isOwned: true, change: 'transactionUpdated' },
        { isOwned: false, change: 'revoked' }
    ])('annonce aux autres listes le compte retiré du foyer (à moi : $isOwned)', async ({ isOwned, change }) => {
        api.post.mockResolvedValue({ ...joint, isOwned, isFamily: false });
        const wrapper = mountPage(() => [joint]);
        await flushPromises();
        const heard = vi.fn();
        useNotificationsStore().subscribeToAccountChanged(heard);

        await wrapper.findAll('button').at(-1)!.trigger('click');
        await flushPromises();
        expect(api.post).toHaveBeenCalledWith('/api/accounts/acc-1/personal');
        expect(heard).toHaveBeenCalledWith({ change, accountPublicId: 'acc-1' });
        wrapper.unmount();
    });

    it('nomme les récurrences qui partent avec le compte avant de confirmer', async () => {
        const confirm = vi.fn(() => false);
        vi.stubGlobal('confirm', confirm);
        const wrapper = mountPage(
            () => [joint],
            (url) => {
                const { pathname, searchParams } = new URL(url, 'http://localhost');
                if (searchParams.get('accountPublicId') !== 'acc-1') return [];
                return [{ publicId: url, name: pathname === '/api/recurring-expenses' ? 'Loyer' : 'Allocations' }];
            }
        );
        await flushPromises();
        await wrapper.findAll('button').at(-1)!.trigger('click');
        await flushPromises();

        expect(confirm).toHaveBeenCalledTimes(1);
        expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Loyer, Allocations'));
        expect(api.post).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it('ne retire rien quand les récurrences du compte ne se lisent pas', async () => {
        const confirm = vi.fn(() => true);
        vi.stubGlobal('confirm', confirm);
        const wrapper = mountPage(
            () => [joint],
            () => {
                throw new Error('Réseau indisponible');
            }
        );
        await flushPromises();
        await wrapper.findAll('button').at(-1)!.trigger('click');
        await flushPromises();

        expect(confirm).not.toHaveBeenCalled();
        expect(api.post).not.toHaveBeenCalled();
        expect(wrapper.text()).toContain('Réseau indisponible');
        wrapper.unmount();
    });
});
