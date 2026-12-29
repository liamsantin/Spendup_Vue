import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createTestPinia } from '@/test/pinia';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));
vi.mock('@/features/files/validate-upload', () => ({ prepareUploadFile: async (file: File) => ({ ok: true, file }) }));
const uploadFile = vi.hoisted(() => vi.fn(async () => ({ publicId: 'fichier' })));
vi.mock('@/features/files/stores/files-store', () => ({
    useFilesStore: () => ({
        items: [],
        usage: null,
        loadList: vi.fn(async () => undefined),
        loadUsage: vi.fn(async () => undefined),
        uploadFile
    })
}));
vi.mock('@/features/vault/stores/vault-store', () => ({ useVaultStore: () => ({ exists: true }) }));

import EntityAttachmentsPanel from '@/features/attachments/components/EntityAttachmentsPanel.vue';

describe('EntityAttachmentsPanel, Coffre actif (bug n° 229)', () => {
    beforeEach(() => {
        createTestPinia();
        uploadFile.mockClear();
    });

    it.each([true, false])('élément du foyer : %s ; l’envoi et la mention suivent', async (household) => {
        const source = {
            key: 'tier:garage',
            max: 10,
            list: async () => ({ items: [] }),
            attach: vi.fn(async () => ({ items: [] })),
            detach: vi.fn()
        };
        const wrapper = mount(EntityAttachmentsPanel, { props: { source: source as never, household } });
        await flushPromises();
        expect(wrapper.find('[data-test="household-files-note"]').exists()).toBe(household);

        const file = new File(['%PDF'], 'bail.pdf', { type: 'application/pdf' });
        const input = wrapper.find('input[type="file"]');
        Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
        await input.trigger('change');
        await flushPromises();
        expect(uploadFile).toHaveBeenCalledWith(file, undefined, { household });
        expect(source.attach).toHaveBeenCalledWith('fichier');
    });
});
