import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'vue';
import { createTestPinia } from '@/test/pinia';
import type { Asset } from '@/features/assets/types';

vi.mock('vue-i18n', async (importOriginal) => {
    const { ref } = await import('vue');
    return {
        ...(await importOriginal<typeof import('vue-i18n')>()),
        useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
    };
});
const store = vi.hoisted(() => ({
    acting: false,
    loadingValuations: false,
    loadingVehicle: false,
    valuationsFor: () => [
        { valuationDate: '2026-12-01', value: 10, source: 'manuelle' },
        { valuationDate: '2026-11-01', value: 9, source: 'manuelle' }
    ],
    mileagesFor: () => [{ statementDate: '2026-12-01', kilometrage: 1000, source: 'manuelle' }],
    maintenancesFor: () => [{ publicId: 'M1', maintenanceDate: '2026-12-01', maintenanceType: 'vidange', cost: 80 }],
    loadValuations: async () => undefined,
    loadMileages: async () => undefined,
    loadMaintenances: async () => undefined
}));
vi.mock('@/features/assets/stores/assets-store', () => ({ useAssetsStore: () => store }));

import AssetListItem from '@/features/assets/components/list/AssetListItem.vue';
import AssetValuationsPanel from '@/features/assets/components/panels/AssetValuationsPanel.vue';
import VehicleMaintenancesPanel from '@/features/assets/components/panels/VehicleMaintenancesPanel.vue';
import VehicleMileagesPanel from '@/features/assets/components/panels/VehicleMileagesPanel.vue';

const asset = (canManage?: boolean) =>
    ({
        publicId: 'A1',
        name: 'Voiture',
        type: 'vehicule',
        estimatedValue: 1000,
        currency: 'CHF',
        isActive: true,
        isFamily: true,
        ...(canManage === undefined ? {} : { canManage })
    }) as Asset;

const stubs = {
    AppMenu: { template: '<div class="menu"><slot name="activator" :props="{}" /></div>' },
    AppSheet: true,
    AppAlert: true,
    AppModalBase: true,
    AppConfirmationModal: true,
    VehicleMaintenanceFormModal: true
};

describe('droits sur un bien du foyer', () => {
    beforeEach(() => createTestPinia());

    it.each([
        ['carte', AssetListItem, '.menu'],
        ['valorisations', AssetValuationsPanel, '.su-btn--ink, .su-orb'],
        ['relevés', VehicleMileagesPanel, '.su-btn--ink, .su-orb'],
        ['entretiens', VehicleMaintenancesPanel, '.su-btn--ink, .su-orb']
    ])('%s : sans le droit de gérer, aucune action d’écriture ; champ absent = droit', (_name, component, actions) => {
        const count = (canManage?: boolean) =>
            mount(component as Component, { props: { asset: asset(canManage) }, global: { stubs } }).findAll(actions).length;
        expect(count(false)).toBe(0);
        expect(count(true)).toBeGreaterThan(0);
        expect(count()).toBe(count(true));
    });
});
