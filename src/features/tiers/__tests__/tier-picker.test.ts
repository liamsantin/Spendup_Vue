import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { createTestPinia } from '@/test/pinia';
import type { Family } from '@/features/family/types';
import type { Tier } from '@/features/tiers/types';

const api = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('@/features/tiers/api', () => ({ tiersApi: api }));
vi.mock('@/features/notifications', () => ({ useNotificationsStore: () => ({ subscribeToTierChanged: vi.fn() }) }));

import TierPicker from '@/features/tiers/components/forms/TierPicker.vue';
import { useFamilyStore } from '@/features/family/stores/family-store';

const tier = (publicId: string, name: string, isFamily = false): Tier => ({
    publicId,
    name,
    nature: 'company',
    email: null,
    phone: null,
    website: null,
    notes: null,
    roles: [],
    person: null,
    company: null,
    organization: null,
    bank: null,
    isFamily,
    createdAt: '2026-09-07T14:32:10Z',
    updatedAt: null
});

/** Menu à plat : l'activateur l'ouvre, le contenu se lit sur place. */
const stubs = {
    AppMenu: {
        props: ['modelValue'],
        emits: ['update:modelValue'],
        template: `<div>
            <slot name="activator" :props="{ onClick: () => $emit('update:modelValue', !modelValue) }" />
            <div v-if="modelValue"><slot /></div>
        </div>`
    },
    PerfectScrollbar: { template: '<div><slot /></div>' },
    TierFormModal: { name: 'TierFormModal', props: ['modelValue', 'defaultName', 'defaultFamily'], template: '<div />' }
};

async function openPicker(props: Record<string, unknown> = {}) {
    const wrapper = mount(TierPicker, { props: { modelValue: '', ...props }, global: { plugins: [i18n], stubs } });
    await wrapper.get('.tier-picker__control').trigger('click');
    await flushPromises();
    return wrapper;
}

const names = (wrapper: VueWrapper) => wrapper.findAll('.tier-picker__option .text-truncate').map((item) => item.text());
const createButton = (wrapper: VueWrapper) => wrapper.find('.app-select-menu__create');
const asManager = (canManageResources: boolean) => {
    useFamilyStore().family = { name: 'Famille', permissions: { canManageResources } } as Family;
};

describe('sélecteur de tiers : personnel ou foyer', () => {
    beforeEach(() => {
        createTestPinia();
        asManager(true);
        api.list.mockResolvedValue({
            items: [tier('T-PERSO', 'Coiffeur'), tier('T-FOYER', 'Régie', true)],
            page: 1,
            pageSize: 200,
            totalCount: 2
        });
    });

    it('élément du foyer : seuls ses tiers ; élément personnel : seuls les miens ; sans précision : tous', async () => {
        expect(names(await openPicker({ family: true }))).toEqual(['Régie']);
        expect(names(await openPicker({ family: false }))).toEqual(['Coiffeur']);
        expect(names(await openPicker())).toEqual(['Coiffeur', 'Régie']);
    });

    it('un responsable crée le tiers dans le foyer, et il est choisi', async () => {
        const wrapper = await openPicker({ family: true });
        await createButton(wrapper).trigger('click');
        const modal = wrapper.getComponent({ name: 'TierFormModal' });
        expect(modal.props()).toMatchObject({ modelValue: true, defaultFamily: true });

        modal.vm.$emit('saved', tier('T-NOUVEAU', 'Swisscom', true));
        expect(wrapper.emitted('update:modelValue')).toEqual([['T-NOUVEAU']]);
    });

    it('un tiers créé dans l’autre annuaire n’est pas choisi : l’API le refuserait', async () => {
        const wrapper = await openPicker({ family: true });
        wrapper.getComponent({ name: 'TierFormModal' }).vm.$emit('saved', tier('T-PERSO-2', 'Garage'));
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('un simple membre choisit un tiers du foyer mais n’en crée pas', async () => {
        asManager(false);
        const shared = await openPicker({ family: true });
        expect(names(shared)).toEqual(['Régie']);
        expect(createButton(shared).exists()).toBe(false);
        expect(createButton(await openPicker({ family: false })).exists()).toBe(true);
    });
});
