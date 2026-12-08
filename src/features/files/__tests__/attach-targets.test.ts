import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FileDto } from '@/features/files/types';

const api = vi.hoisted(() => ({
    txList: vi.fn(),
    txAttach: vi.fn(),
    recurringList: vi.fn(),
    recurringAttach: vi.fn(),
    liabilityList: vi.fn(),
    entityAttach: vi.fn(),
    taxList: vi.fn(),
    taxAttach: vi.fn(),
    accounts: [] as unknown[]
}));

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({
        t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key),
        locale: { value: 'fr' }
    })
}));
vi.mock('@/features/transactions/api', () => ({ transactionsApi: { list: api.txList, attachFile: api.txAttach } }));
vi.mock('@/features/recurring-payments/api', () => ({
    recurringExpensesApi: { list: api.recurringList, attachFile: api.recurringAttach }
}));
vi.mock('@/features/liabilities/api', () => ({ liabilitiesApi: { list: api.liabilityList } }));
vi.mock('@/features/attachments/api', () => ({ entityFilesApi: { attach: api.entityAttach } }));
vi.mock('@/features/tax/api', () => ({ taxApi: { list: api.taxList, attachDocument: api.taxAttach } }));
vi.mock('@/features/accounts/stores/accounts-store', () => ({
    useAccountsStore: () => ({ loadAccounts: async () => undefined, accounts: api.accounts })
}));

import { ATTACH_TARGETS, shiftYmd } from '@/features/files/content-index/attach-targets';
import { analyzeLines } from '@/features/files/content-index/analyze';
import FileDocumentSuggestion from '@/features/files/components/FileDocumentSuggestion.vue';

const file: FileDto = {
    publicId: 'file-1',
    nameOriginal: 'scan.pdf',
    extension: 'pdf',
    mimeType: 'application/pdf',
    sizeBytes: 100,
    sha256Hash: 'a'.repeat(64),
    source: 'upload',
    status: 'active',
    documentDate: null,
    description: null,
    createdAt: '2026-12-08T10:00:00Z',
    updatedAt: null
};

describe('rattacher un document reconnu à un élément existant (lot 4, phase 7)', () => {
    beforeEach(() => {
        Object.values(api).forEach((value) => typeof value === 'function' && (value as ReturnType<typeof vi.fn>).mockReset());
    });

    it('transaction : proposées autour de la date du document, liées par l’endpoint de la transaction', async () => {
        api.txList.mockResolvedValue({
            items: [{ publicId: 'tx-1', label: 'Item', amount: 12.5, currency: 'CHF', operationDate: '2026-11-30' }]
        });
        const items = await ATTACH_TARGETS.transaction.candidates({ date: '2026-11-20' });
        expect(api.txList).toHaveBeenCalledWith({ from: '2026-11-05', to: '2027-01-19', pageSize: 50 });
        expect(items).toEqual([{ publicId: 'tx-1', label: 'Item', hint: '2026-11-30 · 12.50 CHF' }]);
        await ATTACH_TARGETS.transaction.attach('tx-1', 'file-1');
        expect(api.txAttach).toHaveBeenCalledWith('tx-1', 'file-1');
    });

    it('comptes possédés seulement, ceux du type attendu en premier', async () => {
        api.accounts.splice(
            0,
            api.accounts.length,
            { publicId: 'a', name: 'B', type: 'courant', isOwned: true, currency: 'CHF' },
            { publicId: 'b', name: 'A', type: 'investissement', isOwned: true, currency: 'CHF' },
            { publicId: 'c', name: 'C', type: 'investissement', isOwned: false, currency: 'CHF' }
        );
        expect((await ATTACH_TARGETS.investment.candidates({ date: null })).map((item) => item.publicId)).toEqual(['b', 'a']);
        expect((await ATTACH_TARGETS.import.candidates({ date: null })).map((item) => item.publicId)).toEqual(['a', 'b']);
        await ATTACH_TARGETS.import.attach('a', 'file-1');
        expect(api.entityAttach).toHaveBeenCalledWith('account', 'a', 'file-1');
    });

    it('déclaration : ouvertes seulement, l’année d’avant le document en premier, pièce sans ligne', async () => {
        api.taxList.mockResolvedValue({
            items: [
                { publicId: 't27', name: null, year: 2027, canton: 'VD', locked: false },
                { publicId: 't26', name: null, year: 2026, canton: 'VD', locked: false },
                { publicId: 't25', name: null, year: 2025, canton: 'VD', locked: true }
            ]
        });
        expect((await ATTACH_TARGETS.retirement.candidates({ date: '2027-02-10' })).map((item) => item.publicId)).toEqual(['t26', 't27']);
        await ATTACH_TARGETS.tax.attach('t26', 'file-1');
        expect(api.taxAttach).toHaveBeenCalledWith('t26', 'file-1', null);
    });

    it('dette et charge récurrente : endpoints de justificatifs de chaque élément', async () => {
        api.liabilityList.mockResolvedValue({ items: [{ publicId: 'l1', name: 'Item', lenderTierName: null }] });
        api.recurringList.mockResolvedValue({ items: [{ publicId: 'r1', name: 'Item', plannedAmount: 10, currency: 'CHF' }] });
        expect(await ATTACH_TARGETS.liability.candidates({ date: null })).toEqual([{ publicId: 'l1', label: 'Item', hint: null }]);
        expect(api.recurringList).not.toHaveBeenCalled();
        await ATTACH_TARGETS.recurring.candidates({ date: null });
        expect(api.recurringList).toHaveBeenCalledWith({ isActive: true, pageSize: 50 });
        await ATTACH_TARGETS.liability.attach('l1', 'file-1');
        expect(api.entityAttach).toHaveBeenCalledWith('liability', 'l1', 'file-1');
    });

    it('décalage de date sur les fins de mois et d’année', () => {
        expect(shiftYmd('2026-12-20', 15)).toBe('2027-01-04');
        expect(shiftYmd('2026-03-01', -1)).toBe('2026-02-28');
    });

    it('la proposition charge les éléments sur clic, puis rattache celui choisi', async () => {
        api.liabilityList.mockResolvedValue({
            items: [
                { publicId: 'l1', name: 'Item 1', lenderTierName: null },
                { publicId: 'l2', name: 'Item 2', lenderTierName: null }
            ]
        });
        api.entityAttach.mockResolvedValue({ items: [], totalCount: 1 });
        const analysis = { ...analyzeLines(['Contrat de crédit', 'Taux annuel 2.5 %']), source: 'text' as const };
        const wrapper = mount(FileDocumentSuggestion, {
            props: { file, analysis, reading: false },
            global: { stubs: { RouterLink: RouterLinkStub } }
        });
        expect(api.liabilityList).not.toHaveBeenCalled();
        await wrapper.find('.file-suggestion__attach button').trigger('click');
        await flushPromises();
        await wrapper.find('select').setValue('l2');
        await wrapper.find('.file-suggestion__attach .su-btn').trigger('click');
        await flushPromises();
        expect(api.entityAttach).toHaveBeenCalledWith('liability', 'l2', 'file-1');
        expect(wrapper.text()).toContain('filesPage.content.attach.done {"name":"Item 2"}');
        wrapper.unmount();
    });

    it('échec du lien : message affiché, rien n’est marqué rattaché', async () => {
        api.liabilityList.mockResolvedValue({ items: [{ publicId: 'l1', name: 'Item 1', lenderTierName: null }] });
        api.entityAttach.mockRejectedValue(new Error('Refusé'));
        const analysis = { ...analyzeLines(['Contrat de crédit', 'Taux annuel 2.5 %']), source: 'text' as const };
        const wrapper = mount(FileDocumentSuggestion, {
            props: { file, analysis, reading: false },
            global: { stubs: { RouterLink: RouterLinkStub } }
        });
        await wrapper.find('.file-suggestion__attach button').trigger('click');
        await flushPromises();
        await wrapper.find('.file-suggestion__attach .su-btn').trigger('click');
        await flushPromises();
        expect(wrapper.find('[role="alert"]').text()).toBe('Refusé');
        expect(wrapper.text()).not.toContain('attach.done');
        wrapper.unmount();
    });
});
