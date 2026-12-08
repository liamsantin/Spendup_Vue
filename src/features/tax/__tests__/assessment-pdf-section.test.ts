import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createVuetify } from 'vuetify';
import { createTestPinia } from '@/test/pinia';
import type { AssessmentRead } from '@/features/tax/reader/assessment';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));

const readAssessmentPdf = vi.fn<(file: Blob) => Promise<AssessmentRead | null>>();
vi.mock('@/features/tax/reader/pdf', () => ({ readAssessmentPdf: (file: Blob) => readAssessmentPdf(file) }));

const createAssessment = vi.fn();
vi.mock('@/features/tax/api', () => ({
    taxApi: {
        assessments: vi.fn(async () => ({ items: [], status: 'deposee', settleSuggested: false })),
        installmentCandidates: vi.fn(async () => []),
        createAssessment: (...args: unknown[]) => createAssessment(...args)
    }
}));

const uploadFile = vi.fn();
vi.mock('@/features/files/stores/files-store', () => ({
    useFilesStore: () => ({ items: [], loadList: vi.fn(async () => undefined), uploadFile })
}));
vi.mock('@/features/tax/composables/useTaxMoney', () => ({ useTaxMoney: () => (value: number) => String(value) }));

const { default: TaxAssessmentsSection } = await import('@/features/tax/components/TaxAssessmentsSection.vue');

const vuetify = createVuetify();

function read(overrides: Partial<AssessmentRead> = {}): AssessmentRead {
    return {
        competence: 'federal',
        kind: 'finalStatement',
        year: 2025,
        issuedAt: '2026-05-05',
        paymentDueDate: '2026-06-04',
        amounts: { taxableIncome: 54300, totalTax: 1200, installmentsPaid: 1000, interest: 4.2, balance: 204.2 },
        ambiguous: [],
        check: 'ok',
        ...overrides
    };
}

async function mountSection() {
    const wrapper = mount(TaxAssessmentsSection, {
        props: { publicId: 'R1', filed: true, year: 2025, lines: [] },
        global: { plugins: [vuetify] }
    });
    await flushPromises();
    return wrapper;
}

async function choosePdf(wrapper: Awaited<ReturnType<typeof mountSection>>) {
    const input = wrapper.find('[data-test="tax-assessment-pdf-input"]');
    const file = new File(['%PDF'], 'decision.pdf', { type: 'application/pdf' });
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
    await flushPromises();
    return file;
}

async function submit(wrapper: Awaited<ReturnType<typeof mountSection>>) {
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    return createAssessment.mock.calls[0]?.[1];
}

beforeEach(() => {
    createTestPinia();
    readAssessmentPdf.mockReset();
    createAssessment.mockReset();
    createAssessment.mockResolvedValue({ items: [], status: 'taxee', settleSuggested: false });
    uploadFile.mockReset();
    uploadFile.mockResolvedValue({ publicId: 'F1' });
});

describe('TaxAssessmentsSection — lecture du PDF de la décision', () => {
    it('pré-remplit le formulaire, range le PDF et enregistre seulement à la demande', async () => {
        readAssessmentPdf.mockResolvedValue(read());
        const wrapper = await mountSection();
        const file = await choosePdf(wrapper);

        expect(readAssessmentPdf).toHaveBeenCalledWith(file);
        expect(uploadFile).toHaveBeenCalledWith(file);
        expect(createAssessment).not.toHaveBeenCalled();
        expect(wrapper.find('[data-test="tax-assessment-read"]').text()).toContain('taxPage.assessments.read.checkOk');

        expect(await submit(wrapper)).toMatchObject({
            competence: 'federal',
            kind: 'finalStatement',
            issuedAt: '2026-05-05',
            paymentDueDate: '2026-06-04',
            taxableIncome: 54300,
            taxableWealth: null,
            totalTax: 1200,
            installmentsPaid: 1000,
            interest: 4.2,
            balance: 204.2,
            filePublicId: 'F1'
        });
    });

    it("n'écrase pas une case déjà saisie et signale une autre période fiscale", async () => {
        readAssessmentPdf.mockResolvedValue(read({ year: 2024, check: 'mismatch', ambiguous: ['totalTax'] }));
        const wrapper = await mountSection();
        await wrapper.find('input[id$="-total-tax-label"]').setValue('1300');
        await choosePdf(wrapper);

        const notes = wrapper.find('[data-test="tax-assessment-read"]').text();
        expect(notes).toContain('taxPage.assessments.read.checkMismatch');
        expect(notes).toContain('taxPage.assessments.read.ambiguous');
        expect(notes).toContain('taxPage.assessments.read.otherYear');
        expect((await submit(wrapper)).totalTax).toBe(1300);
    });

    it('un PDF non reconnu ne remplit rien et ne range rien', async () => {
        readAssessmentPdf.mockResolvedValue(null);
        const wrapper = await mountSection();
        await choosePdf(wrapper);

        expect(wrapper.find('[data-test="tax-assessment-read"]').text()).toContain('taxPage.assessments.read.unknown');
        expect(uploadFile).not.toHaveBeenCalled();
    });

    it('un échec du rangement du PDF garde les montants lus', async () => {
        readAssessmentPdf.mockResolvedValue(read());
        uploadFile.mockRejectedValue(new Error('quota'));
        const wrapper = await mountSection();
        await choosePdf(wrapper);

        expect(wrapper.find('[data-test="tax-assessment-read"]').text()).toContain('taxPage.assessments.read.notStored');
        expect((await submit(wrapper)).filePublicId).toBeNull();
    });
});
