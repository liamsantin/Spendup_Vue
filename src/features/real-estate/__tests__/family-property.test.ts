import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'vue';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
const mocks = vi.hoisted(() => ({
    asset: { publicId: 'A1', currency: 'CHF', isFamily: true } as Record<string, unknown>,
    loadRecurringIncomes: vi.fn().mockResolvedValue([])
}));
vi.mock('@/features/assets/stores/assets-store', () => ({ useAssetsStore: () => ({ findByPublicId: () => mocks.asset }) }));
vi.mock('@/features/real-estate/stores/real-estate-store', () => ({
    useRealEstateStore: () => ({
        acting: false,
        error: null,
        recurringIncomes: [
            { publicId: 'I1', name: 'Loyer perso' },
            { publicId: 'I2', name: 'Loyer du foyer', isFamily: true }
        ],
        loadRecurringIncomes: mocks.loadRecurringIncomes,
        unitsFor: () => [],
        loadUnits: async () => undefined,
        loadingFor: () => false,
        isLoaded: () => false,
        chargesFor: () => [{ publicId: 'C1', name: 'Eau', chargeType: 'eau', amount: 10, periodicity: 'mensuel', isActive: true }],
        loadCharges: async () => undefined
    })
}));
vi.mock('@/features/user-settings', () => ({ useUserSettingsStore: () => ({ current: { timezone: 'Europe/Zurich' } }) }));

import RealEstateChargeFormModal from '@/features/real-estate/components/modals/RealEstateChargeFormModal.vue';
import RealEstateMaintenanceFormModal from '@/features/real-estate/components/modals/RealEstateMaintenanceFormModal.vue';
import RealEstateRentalFormModal from '@/features/real-estate/components/modals/RealEstateRentalFormModal.vue';
import RealEstateChargesPanel from '@/features/real-estate/components/panels/RealEstateChargesPanel.vue';

const stubs = {
    AppModalBase: { template: '<div><slot /></div>' },
    AppAlert: true,
    AppDatePicker: true,
    AppTextField: true,
    AppTextarea: true,
    AppSelect: { name: 'AppSelect', props: ['items', 'label'], template: '<div />' },
    TierPicker: { name: 'TierPicker', props: { family: { type: Boolean, default: undefined } }, template: '<div />' }
};

async function open(component: Component) {
    const wrapper = mount(component, { props: { modelValue: false, assetPublicId: 'A1' }, global: { stubs } });
    await wrapper.setProps({ modelValue: true });
    await flushPromises();
    return wrapper;
}

describe('bien du foyer et bien personnel', () => {
    beforeEach(() => mocks.loadRecurringIncomes.mockClear());

    it.each([
        ['bail', RealEstateRentalFormModal],
        ['charge', RealEstateChargeFormModal],
        ['travaux', RealEstateMaintenanceFormModal]
    ])('%s : le tiers se choisit dans le périmètre du bien', async (_name, component) => {
        for (const isFamily of [true, false]) {
            mocks.asset.isFamily = isFamily;
            const wrapper = await open(component);
            expect(wrapper.findComponent({ name: 'TierPicker' }).props('family')).toBe(isFamily);
        }
    });

    it('bail : revenus du même périmètre, relus à chaque ouverture', async () => {
        for (const [isFamily, name] of [
            [true, 'Loyer du foyer'],
            [false, 'Loyer perso']
        ] as const) {
            mocks.asset.isFamily = isFamily;
            const wrapper = await open(RealEstateRentalFormModal);
            const select = wrapper
                .findAllComponents({ name: 'AppSelect' })
                .find((item) => item.props('label') === 'realEstatePage.form.fields.recurringIncome')!;
            expect((select.props('items') as { title: string }[]).slice(1).map((item) => item.title)).toEqual([name]);
        }
        expect(mocks.loadRecurringIncomes.mock.calls).toEqual([[true], [true]]);
    });

    it('sans le droit de gérer, une sous-liste n’a ni ajout ni menu', () => {
        const count = (props: { canManage?: boolean }) =>
            mount(RealEstateChargesPanel, {
                props: { assetPublicId: 'A1', currency: 'CHF', ...props },
                global: {
                    stubs: {
                        ...stubs,
                        RealEstateRowMenu: { template: '<i class="row-menu" />' },
                        RealEstateChargeFormModal: true,
                        AppConfirmationModal: true
                    }
                }
            }).findAll('.su-btn--ink, .row-menu').length;
        expect(count({ canManage: false })).toBe(0);
        expect(count({})).toBe(2);
    });
});
