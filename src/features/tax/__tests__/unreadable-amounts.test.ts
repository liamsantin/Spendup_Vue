import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createTestPinia } from '@/test/pinia';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string, named?: { line?: string }) => (named?.line ? `${key} ${named.line}` : key), locale: ref('fr') })
}));

const createAssessment = vi.fn().mockResolvedValue({ items: [], status: 'taxee', settleSuggested: false });
vi.mock('@/features/tax/api', () => ({
    taxApi: {
        assessments: vi.fn(async () => ({ items: [], status: 'deposee', settleSuggested: false })),
        installmentCandidates: vi.fn(async () => []),
        createAssessment: (...args: unknown[]) => createAssessment(...args)
    }
}));
vi.mock('@/features/files/stores/files-store', () => ({
    useFilesStore: () => ({ items: [], loadList: vi.fn(async () => undefined) })
}));
vi.mock('@/features/tax/composables/useTaxMoney', () => ({ useTaxMoney: () => (value: number) => String(value) }));

import TaxAssessmentsSection from '@/features/tax/components/TaxAssessmentsSection.vue';
import TaxCorrectModal from '@/features/tax/components/TaxCorrectModal.vue';
import TaxFichesSection from '@/features/tax/components/TaxFichesSection.vue';
import type { TaxLine } from '@/features/tax/types';

describe('montant illisible : signalé, jamais enregistré vide', () => {
    beforeEach(() => {
        createTestPinia();
        createAssessment.mockClear();
        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe() {}
                unobserve() {}
                disconnect() {}
            }
        );
    });

    it('décision de taxation', async () => {
        const wrapper = mount(TaxAssessmentsSection, { props: { publicId: 'R1', filed: true, lines: [] } });
        await flushPromises();
        await wrapper.find('input[id$="-issued-label"]').setValue('2026-05-05');
        const total = wrapper.find<HTMLInputElement>('input[id$="-total-tax-label"]');
        await total.setValue('CHF 1200');
        await wrapper.find('form').trigger('submit');
        await flushPromises();
        expect(createAssessment).not.toHaveBeenCalled();
        expect(wrapper.find('[role="alert"]').text()).toBe('taxPage.amountInvalid taxPage.assessments.totalTaxLabel');
        expect(total.element.value).toBe('CHF 1200');

        await total.setValue('1’200.50');
        await wrapper.find('form').trigger('submit');
        await flushPromises();
        expect(createAssessment.mock.calls[0]?.[1]).toMatchObject({ totalTax: 1200.5 });
    });

    it('fiche', async () => {
        const add = vi.fn().mockResolvedValue(true);
        const wrapper = mount(TaxFichesSection, { props: { kinds: ['debt'], entries: [], person: '1', saving: false, add } });
        const interest = wrapper.find<HTMLInputElement>('input[id$="-secondary-debt"]');
        await interest.setValue('12O');
        await wrapper.find('form').trigger('submit');
        await flushPromises();
        expect(add).not.toHaveBeenCalled();
        expect(wrapper.find('[role="alert"]').text()).toBe('taxPage.amountInvalid taxPage.fiches.debtInterest');
        expect(interest.element.value).toBe('12O');
    });

    it('correction : l’apostrophe typographique des milliers est lue', async () => {
        const line: TaxLine = { code: 'income.other', label: 'Autres', splitsCompetence: false, values: [] };
        const wrapper = mount(TaxCorrectModal, {
            props: { modelValue: false, line, current: { both: 100 }, saving: false, error: '' },
            global: { stubs: { AppModalBase: { template: '<div><slot /></div>' } } }
        });
        await wrapper.setProps({ modelValue: true });
        await wrapper.find('#tax-correct-amount').setValue('72’000.50');
        await wrapper.find('#tax-correct-reason').setValue('Erreur de recopie');
        await wrapper.find('form').trigger('submit');
        expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({ amount: 72000.5 });
    });
});
