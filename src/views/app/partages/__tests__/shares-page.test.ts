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

function mountPage(accounts: () => unknown[]) {
    api.get.mockImplementation(async (url: string) => {
        if (url === '/api/accounts') return { items: accounts() };
        if (url === '/api/family') return { permissions: { canManageResources: true } };
        return { items: [] };
    });
    return mount(AppSharesPage, { global: { plugins: [i18n], stubs: { AppPageShell: { template: '<main><slot /></main>' } } } });
}

describe('page Partages', () => {
    beforeEach(() => {
        createTestPinia();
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
});
