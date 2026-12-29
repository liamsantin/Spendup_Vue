import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { createTestPinia } from '@/test/pinia';
import type { Family } from '@/features/family/types';
import type { Tier, TierWritePayload } from '@/features/tiers/types';

const api = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn() }));
vi.mock('@/features/tiers/api', () => ({ tiersApi: api }));
vi.mock('@/features/notifications', () => ({ useNotificationsStore: () => ({ subscribeToTierChanged: vi.fn() }) }));

import TierFormModal from '@/features/tiers/components/modals/TierFormModal.vue';
import { useFamilyStore } from '@/features/family/stores/family-store';

/** Cadre de la modale réduit à ses emplacements ; les textes sont les vrais, une erreur de lecture vide le formulaire. */
const stubs = {
    AppModalTabs: {
        props: ['modelValue'],
        template: '<div v-if="modelValue"><slot name="panel-details" /><slot name="footer" :close="() => {}" /></div>'
    },
    AppModalPanelScroll: { template: '<div><slot /></div>' }
};

const association: Tier = {
    publicId: 'tier-1',
    name: 'Association du Lac',
    nature: 'organization',
    email: 'info@lac.example.ch',
    phone: '+41 21 555 10 20',
    website: 'https://lac.example.ch/',
    iban: 'CH9300762011623852957',
    notes: 'Cotisation en mars',
    roles: ['fournisseur'],
    person: null,
    company: null,
    organization: { officialName: 'Association du Lac', organizationType: 'Association' },
    donationEligible: true,
    bank: null,
    createdAt: '2026-09-07T14:32:10Z',
    updatedAt: null
};

function mountModal(props: Record<string, unknown>) {
    return mount(TierFormModal, { props: { modelValue: false, ...props }, global: { plugins: [i18n], stubs } });
}

async function open(wrapper: VueWrapper) {
    await wrapper.setProps({ modelValue: true });
}

const value = (wrapper: VueWrapper, id: string) => wrapper.get<HTMLInputElement>(`#tier-form-${id}`).element.value;
const saveButton = (wrapper: VueWrapper) => wrapper.findAll('button').find((button) => button.text() === 'Enregistrer')!;

async function save(wrapper: VueWrapper) {
    await saveButton(wrapper).trigger('click');
    await flushPromises();
}

describe('modale d’un tiers', () => {
    beforeEach(() => {
        // jsdom n'a pas de ResizeObserver, dont le champ des notes a besoin
        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe() {}
                unobserve() {}
                disconnect() {}
            }
        );
        createTestPinia();
        api.create.mockImplementation((payload: TierWritePayload) => Promise.resolve({ ...association, ...payload, publicId: 'tier-2' }));
        api.update.mockImplementation((publicId: string, payload: TierWritePayload) =>
            Promise.resolve({ ...association, ...payload, publicId })
        );
    });

    it('modifier un champ garde tous les autres, IBAN et éligibilité aux dons compris', async () => {
        const wrapper = mountModal({ tier: association });
        await open(wrapper);
        expect(value(wrapper, 'iban')).toBe('CH93 0076 2011 6238 5295 7');
        expect(saveButton(wrapper).attributes('disabled')).toBeDefined();

        await wrapper.get('#tier-form-phone').setValue('+41 21 555 10 21');
        await save(wrapper);

        const { publicId, createdAt, updatedAt, ...kept } = association;
        expect(createdAt && updatedAt).toBeNull();
        expect(api.update).toHaveBeenCalledExactlyOnceWith(publicId, { ...kept, phone: '+41 21 555 10 21' });
    });

    it('un champ chiffré illisible est montré vide, avec sa raison, et sa valeur est gardée', async () => {
        const locked = { ...association, email: 'enc:v1:EmailChiffre', iban: 'enc:v1:IbanChiffre' };
        const wrapper = mountModal({ tier: locked });
        await open(wrapper);
        expect(['email', 'iban'].map((id) => value(wrapper, id))).toEqual(['', '']);
        expect(wrapper.get('#tier-form-email').attributes('placeholder')).toBe('Illisible');
        expect(wrapper.html()).not.toContain('enc:v1:');
        expect(wrapper.text().split('Chiffré et illisible sur cet appareil.')).toHaveLength(3);
        expect(saveButton(wrapper).attributes('disabled')).toBeDefined();

        await wrapper.get('#tier-form-phone').setValue('+41 21 555 10 21');
        await save(wrapper);
        expect(api.update).toHaveBeenLastCalledWith(
            association.publicId,
            expect.objectContaining({ email: 'enc:v1:EmailChiffre', iban: 'enc:v1:IbanChiffre', phone: '+41 21 555 10 21' })
        );
    });

    it('une création ne reprend rien du tiers créé juste avant', async () => {
        const wrapper = mountModal({ defaultNature: 'company' });
        await open(wrapper);
        await wrapper.get('#tier-form-name').setValue('Garage du Lac');
        await wrapper.get('#tier-form-iban').setValue('CH93 0076 2011 6238 5295 7');
        await save(wrapper);
        expect(api.create).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Garage du Lac', iban: 'CH9300762011623852957' }));

        await wrapper.setProps({ modelValue: false });
        await open(wrapper);
        expect(['name', 'iban', 'email', 'phone', 'website', 'notes'].map((id) => value(wrapper, id))).toEqual(['', '', '', '', '', '']);
    });

    it('un responsable crée un tiers du foyer, un simple membre n’a pas l’option', async () => {
        const family = useFamilyStore();
        family.family = { name: 'Famille', permissions: { canManageResources: false } } as Family;
        const wrapper = mountModal({ defaultNature: 'company' });
        await open(wrapper);
        const share = () => wrapper.find('[data-test="family-share-switch"]');
        expect(share().exists()).toBe(false);

        family.family = { name: 'Famille', permissions: { canManageResources: true } } as Family;
        await flushPromises();
        expect(share().text()).toContain('Tiers du foyer, en plus de vos tiers personnels.');
        await wrapper.get('#tier-form-name').setValue('Régie du Lac');
        await share().get('input').setValue(true);
        await save(wrapper);
        expect(api.create).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Régie du Lac', family: true }));

        // la création suivante repart éteinte, sauf depuis un élément du foyer
        for (const defaultFamily of [false, true]) {
            await wrapper.setProps({ modelValue: false, defaultFamily });
            await open(wrapper);
            expect(share().get<HTMLInputElement>('input').element.checked).toBe(defaultFamily);
        }

        // un tiers existant ne change pas d'annuaire ici
        const existing = mountModal({ tier: { ...association, isFamily: true } });
        await open(existing);
        expect(existing.find('[data-test="family-share-switch"]').exists()).toBe(false);
    });

    it('affiche l’exemple d’adresse et l’erreur d’une adresse invalide', async () => {
        const wrapper = mountModal({ defaultNature: 'company' });
        await open(wrapper);
        expect(wrapper.get('#tier-form-email').attributes('placeholder')).toBe('contact@exemple.ch');

        await wrapper.get('#tier-form-name').setValue('Garage du Lac');
        await wrapper.get('#tier-form-email').setValue('garage');
        await save(wrapper);
        expect(wrapper.text()).toContain('L’adresse e-mail est invalide (format attendu : local@domaine.tld).');
        expect(api.create).not.toHaveBeenCalled();
    });
});
