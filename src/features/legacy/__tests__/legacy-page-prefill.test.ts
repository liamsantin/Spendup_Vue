import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createVuetify } from 'vuetify';
import { createTestPinia } from '@/test/pinia';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';

/**
 * Écran du dossier, phase 2, sur l'API simulée de la démo : propositions, écarts et « mettre à jour », revue, délier
 * depuis l'éditeur.
 */
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));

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

/** Page montée, dossier chargé et entités du compte lues (le moteur de la démo se charge à la demande). */
async function mountPage() {
    const wrapper = mount(AppLegacyPage, { global: { plugins: [vuetify], stubs } });
    await vi.waitFor(
        () => {
            const store = useLegacyStore();
            if (!store.hasDossier || store.entitiesLoading || !store.proposals.length) throw new Error('chargement');
        },
        { timeout: 15000 }
    );
    await flushPromises();
    return wrapper;
}

/** Attend la fin de l'action en cours du store. */
async function settle() {
    await flushPromises();
    await vi.waitFor(
        () => {
            if (useLegacyStore().acting) throw new Error('action');
        },
        { timeout: 15000 }
    );
    await flushPromises();
}

beforeEach(() => {
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            unobserve() {}
            disconnect() {}
        }
    );
    resetDemoDb();
    markDemoSession();
    createTestPinia();
});

afterEach(() => {
    clearDemoSession();
    vi.unstubAllGlobals();
});

describe('page du dossier, phase 2 (démo)', () => {
    it('proposition : ajoutée une par une, liée avec sa copie datée, puis retirée de la liste', async () => {
        const wrapper = await mountPage();

        expect(wrapper.find('[data-test="legacy-gaps-new"]').exists()).toBe(true);
        const add = wrapper.find('[data-test="legacy-proposal-add-ACCCOUR"]');
        expect(add.exists()).toBe(true);
        await add.trigger('click');
        await flushPromises();

        const store = useLegacyStore();
        const item = store.items.find((entry) => entry.entityPublicId === 'ACCCOUR');
        expect(item).toMatchObject({ section: 'accounts', entityType: 'account' });
        expect(item?.snapshotAt).toBeTruthy();
        expect(wrapper.find('[data-test="legacy-proposal-add-ACCCOUR"]').exists()).toBe(false);
        expect(wrapper.find(`[data-test="legacy-snapshot-${item!.publicId}"]`).text()).toContain('legacyPage.snapshot.asOf');
    });

    it('proposition écartée : disparaît sans rien enregistrer', async () => {
        const wrapper = await mountPage();
        const before = useLegacyStore().items.length;

        await wrapper.find('[data-test="legacy-proposal-dismiss-ACCCOUR"]').trigger('click');
        await settle();
        expect(wrapper.find('[data-test="legacy-proposal-add-ACCCOUR"]').exists()).toBe(false);
        expect(useLegacyStore().items).toHaveLength(before);
    });

    it('écart à l’ouverture suivante : bannière, pastille, « mettre à jour » le résout', async () => {
        const first = await mountPage();
        await first.find('[data-test="legacy-proposal-add-ACCCOUR"]').trigger('click');
        await settle();
        const item = useLegacyStore().items.find((entry) => entry.entityPublicId === 'ACCCOUR')!;
        first.unmount();

        demoDb().accounts.find((account) => account.publicId === 'ACCCOUR')!.name = 'Compte renommé';
        const wrapper = await mountPage();

        expect(wrapper.find('[data-test="legacy-gaps-renamed"]').exists()).toBe(true);
        expect(wrapper.find(`[data-test="legacy-gap-${item.publicId}-renamed"]`).exists()).toBe(true);
        await wrapper.find(`[data-test="legacy-gap-refresh-${item.publicId}"]`).trigger('click');
        await settle();

        expect(wrapper.find(`[data-test="legacy-gap-${item.publicId}-renamed"]`).exists()).toBe(false);
        expect(wrapper.find('[data-test="legacy-gaps-renamed"]').exists()).toBe(false);
        expect(wrapper.find(`[data-test="legacy-item-${item.publicId}"]`).text()).toContain('Compte renommé');
    });

    it('entité disparue : écart signalé, pas de « mettre à jour »', async () => {
        const first = await mountPage();
        await first.find('[data-test="legacy-proposal-add-LOANMAR"]').trigger('click');
        await settle();
        const item = useLegacyStore().items.find((entry) => entry.entityPublicId === 'LOANMAR')!;
        first.unmount();

        const db = demoDb();
        db.personalLoans = db.personalLoans.filter((loan) => loan.publicId !== 'LOANMAR');
        const wrapper = await mountPage();

        expect(wrapper.find('[data-test="legacy-gaps-removed"]').exists()).toBe(true);
        expect(wrapper.find(`[data-test="legacy-gap-${item.publicId}-removed"]`).exists()).toBe(true);
        expect(wrapper.find(`[data-test="legacy-gap-refresh-${item.publicId}"]`).exists()).toBe(false);
    });

    it('revue : « marquer comme revu » pose la date et la prochaine échéance', async () => {
        const wrapper = await mountPage();
        expect(wrapper.find('[data-test="legacy-review-last"]').text()).toBe('legacyPage.review.never');

        await wrapper.find('[data-test="legacy-review-mark"]').trigger('click');
        await settle();

        const dossier = useLegacyStore().dossier!;
        expect(dossier.reviewedAt).toBeTruthy();
        expect(dossier.reviewMonths).toBe(12);
        expect(dossier.reviewDueAt).toBeTruthy();
        expect(wrapper.find('[data-test="legacy-review-last"]').text()).not.toBe('legacyPage.review.never');
        expect(wrapper.find('[data-test="legacy-review-due"]').exists()).toBe(false);
    });

    it('inactivité : désactivée par défaut (bouton inactif), puis l’état suit le réglage', async () => {
        const wrapper = await mountPage();
        expect(wrapper.find('[data-test="legacy-inactivity-state"]').text()).toBe('legacyPage.inactivity.isOff');
        expect(wrapper.find('[data-test="legacy-inactivity-save"]').attributes('disabled')).toBeDefined();

        await useLegacyStore().setInactivity(12);
        await settle();
        expect(wrapper.find('[data-test="legacy-inactivity-state"]').text()).toBe('legacyPage.inactivity.on');
    });
});

describe('éditeur d’élément, lien', () => {
    it('élément lié à une autre entité : « délier » retire le lien et sa copie', async () => {
        const store = useLegacyStore();
        await store.load();
        await store.loadEntities({ retirementProfile: 'label' });
        const proposal = store.proposals.find((entry) => entry.entityPublicId === 'ACCCOUR')!;
        const item = await store.addProposal(proposal);

        const wrapper = mount(LegacyItemEditorModal, {
            props: { modelValue: true, section: item.section, item },
            global: { plugins: [vuetify], stubs }
        });
        await flushPromises();
        expect(wrapper.text()).toContain('legacyPage.link.linkedTo');

        await wrapper.find('[data-test="legacy-editor-unlink"]').trigger('click');
        await wrapper.find('[data-test="legacy-editor-save"]').trigger('click');
        await settle();

        const saved = store.items.find((entry) => entry.publicId === item.publicId);
        expect(saved).toMatchObject({ entityType: null, entityPublicId: null, snapshot: null, snapshotAt: null });
    });
});
