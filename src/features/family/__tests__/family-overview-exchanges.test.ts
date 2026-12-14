import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createVuetify } from 'vuetify';
import { createTestPinia } from '@/test/pinia';
import type { Family, FamilyMember } from '@/features/family/types';

/** Roadmap Échanges, phase 2 : pastille et accès au fil depuis la page Foyer, aussi pour un membre non ami. */
const push = vi.fn();
vi.mock('vue-router', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-router')>()),
    useRouter: () => ({ push })
}));
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));
vi.mock('@/features/exchanges/api', () => ({
    exchangesApi: { summary: vi.fn(async () => ({ items: [{ userPublicId: 'U2', pendingCount: 2, repaymentsToConfirm: 1 }] })) }
}));

const { default: FamilyOverview } = await import('@/features/family/components/FamilyOverview.vue');
const { useFamilyStore } = await import('@/features/family/stores/family-store');

function user(publicId: string, firstName: string) {
    return { publicId, username: null, firstName, name: null, profilePicture: null };
}

function member(publicId: string, isMe: boolean): FamilyMember {
    return {
        memberPublicId: `M-${publicId}`,
        user: user(publicId, publicId),
        role: 'membre',
        joinedVia: 'invitation',
        joinedAt: null,
        isMe
    } as FamilyMember;
}

beforeEach(() => {
    createTestPinia();
    const store = useFamilyStore();
    store.family = {
        publicId: 'F1',
        name: 'Maison',
        description: null,
        currency: 'CHF',
        owner: user('U1', 'Moi'),
        myRole: 'membre',
        memberCount: 2,
        seatsUsed: 2,
        maxMembers: 6,
        rowVersion: 1,
        createdAt: '2026-12-01T00:00:00Z',
        permissions: { canEdit: false, canInvite: false, canManageCode: false }
    } as unknown as Family;
    store.members = [member('U1', true), member('U2', false)];
});

afterEach(() => {
    push.mockReset();
});

describe('FamilyOverview — échanges', () => {
    it('affiche la pastille d’un membre et ouvre son fil', async () => {
        const wrapper = mount(FamilyOverview, {
            global: {
                plugins: [createVuetify()],
                stubs: {
                    FamilySharedResources: true,
                    FamilyInvitePanel: true,
                    FamilyEditModal: true,
                    AppConfirmationModal: true,
                    AppSelect: true
                }
            }
        });
        await flushPromises();

        const badges = wrapper.findAll('[data-test="family-exchange-badge"]');
        expect(badges).toHaveLength(1);
        expect(badges[0]!.text()).toBe('3');

        const buttons = wrapper.findAll('[data-test="family-exchanges"]');
        expect(buttons).toHaveLength(1);
        await buttons[0]!.trigger('click');
        expect(push).toHaveBeenCalledWith(expect.stringContaining('U2'));
    });
});
