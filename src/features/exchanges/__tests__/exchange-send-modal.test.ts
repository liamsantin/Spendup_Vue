import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ send: vi.fn(), listFiles: vi.fn() }));

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('@/features/exchanges/stores/exchanges-store', () => ({ useExchangesStore: () => ({ send: mocks.send }) }));
vi.mock('@/features/files/api', () => ({ filesApi: { list: mocks.listFiles } }));
vi.mock('@/features/vault/stores/vault-store', () => ({
    useVaultStore: () => ({
        decrypt: async (_table: string, _column: string, publicId: string) =>
            publicId === 'F1' ? { ok: true, value: 'Bail Lausanne.pdf' } : { ok: false }
    })
}));

import ExchangeSendModal from '@/features/exchanges/components/ExchangeSendModal.vue';

const stubs = {
    AppModalBase: { template: '<div><slot /><slot name="footer" :close="() => {}" /></div>' },
    AppAlert: { template: '<div class="alert"><slot /></div>' },
    AppSelect: { name: 'AppSelect', props: ['items', 'modelValue'], emits: ['update:modelValue'], template: '<div />' },
    AppTextarea: true,
    AppCheckboxField: true
};

function open(props: Record<string, unknown>) {
    return mount(ExchangeSendModal, {
        props: { modelValue: true, recipientPublicId: 'U1', recipientName: 'Marc', ...props },
        global: { stubs }
    });
}
const sendButton = (wrapper: ReturnType<typeof open>) => wrapper.find('.su-btn--ink');

describe('ExchangeSendModal', () => {
    beforeEach(() => {
        mocks.send.mockReset().mockResolvedValue({ publicId: 'E1' });
        mocks.listFiles.mockReset();
    });

    it('part d’une dépense : milliers acceptés, saisie illisible refusée', async () => {
        const wrapper = open({ expense: { publicId: 'T1', label: 'Voyage', amount: 3000, currency: 'CHF' } });
        const input = wrapper.find('[data-test="exchange-send-share"]');
        for (const text of ['12abc', '1.250.50', '12-15', '3000.01']) {
            await input.setValue(text);
            expect(sendButton(wrapper).attributes('disabled'), text).toBeDefined();
        }
        await input.setValue("1'250.50");
        await sendButton(wrapper).trigger('click');
        expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({ kind: 'expenseShare', shareAmount: 1250.5 }));
    });

    it('fichiers : noms déchiffrés, nom lisible envoyé, nom illisible non proposé', async () => {
        const file = (publicId: string, nameOriginal: string) => ({ publicId, nameOriginal, encrypted: false, contentLocation: 'online' });
        const items = [file('F1', 'enc:v1:aaaa:bbbb'), file('F2', 'enc:v1:cccc:dddd'), file('F3', 'Facture.pdf')];
        mocks.listFiles.mockResolvedValue({ items, page: 1, pageSize: 200, totalCount: 3, totalPages: 1 });
        const wrapper = open({});
        await flushPromises();
        const select = wrapper.findComponent({ name: 'AppSelect' });
        expect(select.props('items')).toEqual([
            { title: 'Bail Lausanne.pdf', value: 'F1' },
            { title: 'Facture.pdf', value: 'F3' }
        ]);
        select.vm.$emit('update:modelValue', 'F1');
        await flushPromises();
        await sendButton(wrapper).trigger('click');
        expect(mocks.send).toHaveBeenCalledWith(
            expect.objectContaining({ kind: 'file', filePublicId: 'F1', fileName: 'Bail Lausanne.pdf' })
        );
    });
});
