import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import { createTestPinia } from '@/test/pinia';
import { USER_SETTINGS_DEFAULTS } from '@/features/user-settings/types';
import { taxApi } from '@/features/tax/api';
import type { TaxInstallment, TaxInstallments } from '@/features/tax/types';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({
        t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key),
        locale: ref('fr')
    })
}));
vi.mock('@/features/user-settings/mappers', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/user-settings/mappers')>()),
    applyUserSettingsToRuntime: vi.fn()
}));

const { default: TaxInstallmentsSection } = await import('@/features/tax/components/TaxInstallmentsSection.vue');
const { useUserSettingsStore } = await import('@/features/user-settings/stores/user-settings-store');

const vuetify = createVuetify({ components });

function installment(overrides: Partial<TaxInstallment> = {}): TaxInstallment {
    return {
        publicId: 'I1',
        competence: 'cantonal',
        sequence: 1,
        dueDate: '2026-04-01',
        amount: 1000,
        paidAmount: 0,
        paidAt: null,
        status: 'due',
        note: null,
        transactions: [],
        ...overrides
    };
}

function list(items: TaxInstallment[]): TaxInstallments {
    return { items, planned: 1000, paid: 0, remaining: 1000 };
}

async function mountSection() {
    const wrapper = mount(TaxInstallmentsSection, { props: { publicId: 'T1' }, global: { plugins: [vuetify] } });
    await flushPromises();
    return wrapper;
}

beforeEach(() => {
    createTestPinia();
    vi.useFakeTimers({ toFake: ['Date'] });
    // 16:00 UTC le 31 mars : déjà le 1er avril à Tokyo, encore le 31 mars en Europe et en Amérique.
    vi.setSystemTime(new Date('2026-03-31T16:00:00Z'));
    useUserSettingsStore().settings = { ...USER_SETTINGS_DEFAULTS, locale: 'fr-CH', timezone: 'Asia/Tokyo' };
    vi.spyOn(taxApi, 'installments').mockResolvedValue(list([installment()]));
    vi.spyOn(taxApi, 'installmentCandidates').mockResolvedValue([]);
});

afterEach(() => {
    vi.useRealTimers();
});

describe('tranches d’impôt : dates dans le fuseau des réglages', () => {
    it('« payée » à la main : la date de paiement est le jour du fuseau réglé', async () => {
        const update = vi
            .spyOn(taxApi, 'updateInstallment')
            .mockResolvedValue(list([installment({ paidAmount: 1000, paidAt: '2026-04-01', status: 'paid' })]));
        const wrapper = await mountSection();
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'taxPage.installments.markPaid')!
            .trigger('click');
        await flushPromises();
        expect(update).toHaveBeenCalledWith('T1', 'I1', { paidAmount: 1000, paidAt: '2026-04-01' });
    });

    it('échéance : la date calendaire saisie est affichée telle quelle, sans décalage de fuseau', async () => {
        const wrapper = await mountSection();
        const expected = new Intl.DateTimeFormat('fr-CH', { timeZone: 'UTC' }).format(Date.UTC(2026, 3, 1));
        expect(wrapper.get('[data-test="tax-installment-I1"]').text()).toContain(expected);
    });
});
