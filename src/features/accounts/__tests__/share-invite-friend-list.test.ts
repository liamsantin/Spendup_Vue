import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { createTestPinia } from '@/test/pinia';
import ShareInviteFriendList from '@/features/accounts/components/list/ShareInviteFriendList.vue';
import type { FriendItem } from '@/features/friends';

const friend = (publicId: string, firstName: string) =>
    ({
        friendshipPublicId: `FS-${publicId}`,
        friendsSince: '2026-01-01',
        nickname: null,
        user: { publicId, firstName, name: '', username: firstName.toLowerCase() }
    }) as FriendItem;

describe('partage d’un compte : choix de l’ami', () => {
    beforeEach(() => void createTestPinia());

    it('se fait au clavier comme à la souris, l’ami choisi est annoncé', async () => {
        const wrapper = mount(ShareInviteFriendList, {
            props: {
                loading: false,
                hasAvailable: true,
                friends: [friend('u-bob', 'Bob'), friend('u-lea', 'Léa')],
                selectedUserPublicId: 'u-lea'
            },
            global: { plugins: [i18n] }
        });
        const rows = wrapper.findAll('[role="radiogroup"] [role="radio"]');

        expect(wrapper.get('[role="radiogroup"]').attributes('aria-label')).toBe('Ami');
        expect(rows.map((row) => row.attributes('aria-checked'))).toEqual(['false', 'true']);
        expect(rows.every((row) => row.attributes('tabindex') === '0')).toBe(true);

        await rows[0]!.trigger('click');
        await rows[0]!.trigger('keydown', { key: 'Enter' });
        await rows[1]!.trigger('keydown', { key: ' ' });
        expect(wrapper.emitted('select')).toEqual([['u-bob'], ['u-bob'], ['u-lea']]);
    });
});
