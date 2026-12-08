import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createVuetify } from 'vuetify';
import { createTestPinia } from '@/test/pinia';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import { seedDemoLegacyDossier } from '@/features/demo/legacy-seed';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));

const api = vi.hoisted(() => ({
    getDossier: vi.fn(),
    createDossier: vi.fn(),
    updateDossier: vi.fn(),
    deleteDossier: vi.fn(),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn(),
    reorderItems: vi.fn()
}));
vi.mock('@/features/legacy/api', () => ({ legacyApi: api }));

const vault = vi.hoisted(() => ({
    locked: true,
    bootstrap: vi.fn(),
    ensureReady: vi.fn(),
    requestPhraseUnlock: vi.fn(),
    wrapKeyBytes: vi.fn(),
    unwrapKeyBytes: vi.fn()
}));
vi.mock('@/features/vault/stores/vault-store', () => ({ useVaultStore: () => vault }));

const { default: AppLegacyPage } = await import('@/views/app/planning/dossier-proches/AppLegacyPage.vue');
const { default: LegacyItemEditorModal } = await import('@/features/legacy/components/modals/LegacyItemEditorModal.vue');

const vuetify = createVuetify();
const stubs = {
    AppPageShell: { template: '<div class="shell"><slot /></div>' },
    AppModalBase: { template: '<div class="modal"><slot /><slot name="footer" :close="() => {}" /></div>' },
    AppConfirmationModal: true,
    AppSelect: true,
    PlanUpsell: true,
    VaultSetupDialog: true,
    RouterLink: { template: '<a><slot /></a>' }
};

// jsdom n'a pas de ResizeObserver, dont le v-textarea de Vuetify a besoin
beforeEach(() => {
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            unobserve() {}
            disconnect() {}
        }
    );
});

afterEach(() => vi.unstubAllGlobals());

function mountPage() {
    return mount(AppLegacyPage, { global: { plugins: [vuetify], stubs } });
}

describe('page du dossier', () => {
    beforeEach(() => {
        createTestPinia();
        Object.values(api).forEach((fn) => fn.mockReset());
        vault.bootstrap.mockReset();
        vault.ensureReady.mockReset();
        vault.requestPhraseUnlock.mockReset();
    });

    afterEach(() => clearDemoSession());

    it('sans Coffre : la mention « pas un testament » et l’invitation à activer le Coffre', async () => {
        vault.bootstrap.mockResolvedValue({ exists: false });
        vault.ensureReady.mockResolvedValue(null);
        const wrapper = mountPage();
        await flushPromises();

        expect(wrapper.find('[data-test="legacy-disclaimer"]').text()).toContain('legacyPage.disclaimer.title');
        expect(wrapper.find('[data-test="legacy-vault-noVault"]').exists()).toBe(true);
        expect(api.getDossier).not.toHaveBeenCalled();
    });

    it('Coffre fermé : le bouton demande la phrase', async () => {
        vault.bootstrap.mockResolvedValue({ exists: true });
        vault.ensureReady.mockResolvedValue(null);
        const wrapper = mountPage();
        await flushPromises();

        await wrapper.find('[data-test="legacy-vault-unlock"]').trigger('click');
        expect(vault.requestPhraseUnlock).toHaveBeenCalledOnce();
        expect(wrapper.find('[data-test="legacy-disclaimer"]').exists()).toBe(true);
    });

    it('démo : dossier d’exemple, 14 parties, complétude, mention toujours présente', async () => {
        markDemoSession();
        api.getDossier.mockResolvedValue({ exists: true, dossier: seedDemoLegacyDossier() });
        const wrapper = mountPage();
        await flushPromises();

        expect(wrapper.find('[data-test="legacy-disclaimer"]').exists()).toBe(true);
        expect(wrapper.findAll('[data-test^="legacy-section-"][aria-labelledby]')).toHaveLength(14);
        expect(wrapper.find('[data-test="legacy-section-essentials-status"]').text()).toBe('legacyPage.section.filled');
        expect(wrapper.find('[data-test="legacy-section-wishes-status"]').text()).toBe('legacyPage.section.toFill');
        expect(wrapper.text()).toContain('Appeler Marc en premier');
        expect(wrapper.find('[data-test="legacy-delete-dossier"]').exists()).toBe(true);
        expect(vault.bootstrap).not.toHaveBeenCalled();
    });

    it('démo sans dossier : bouton de création', async () => {
        markDemoSession();
        api.getDossier.mockResolvedValue({ exists: false, dossier: null });
        const wrapper = mountPage();
        await flushPromises();
        expect(wrapper.find('[data-test="legacy-create"]').exists()).toBe(true);
    });
});

describe('éditeur d’élément', () => {
    beforeEach(() => createTestPinia());

    it('affiche l’avertissement quand un champ ressemble à un secret, et le retire ensuite', async () => {
        const wrapper = mount(LegacyItemEditorModal, {
            props: { modelValue: true, section: 'digital' },
            global: { plugins: [vuetify], stubs }
        });
        await flushPromises();
        expect(wrapper.find('[data-test="legacy-secret-warning"]').exists()).toBe(false);

        await wrapper.find('[data-test="legacy-editor-body"] textarea').setValue('Mot de passe : Soleil2024!');
        expect(wrapper.find('[data-test="legacy-secret-warning"]').exists()).toBe(true);
        expect(wrapper.find('[data-test="legacy-secret-password"]').exists()).toBe(true);

        await wrapper.find('[data-test="legacy-editor-body"] textarea').setValue('Voir l’accès d’urgence du gestionnaire.');
        expect(wrapper.find('[data-test="legacy-secret-warning"]').exists()).toBe(false);
    });

    it('titre vide : erreur sur le champ, rien n’est envoyé', async () => {
        api.createItem.mockReset();
        const wrapper = mount(LegacyItemEditorModal, {
            props: { modelValue: true, section: 'essentials' },
            global: { plugins: [vuetify], stubs }
        });
        await flushPromises();
        await wrapper.find('[data-test="legacy-editor-save"]').trigger('click');
        await flushPromises();
        expect(wrapper.text()).toContain('legacyPage.errors.titleRequired');
        expect(api.createItem).not.toHaveBeenCalled();
    });
});
