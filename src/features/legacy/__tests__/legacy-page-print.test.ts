import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createVuetify } from 'vuetify';
import { createTestPinia } from '@/test/pinia';
import { resetDemoDb } from '@/features/demo/db';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';

/**
 * Phase 3, sur le dossier d'exemple de la démo : vue d'impression (O5), liste « premiers jours », conseils de rangement
 * et kit de récupération du Coffre, sans réseau ni écriture.
 */
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: ref('fr') })
}));

const { default: AppLegacyPage } = await import('@/views/app/planning/dossier-proches/AppLegacyPage.vue');

const vuetify = createVuetify();
const stubs = {
    AppPageShell: { template: '<div class="shell"><slot /></div>' },
    AppModalBase: true,
    AppConfirmationModal: true,
    AppSelect: true,
    PlanUpsell: true,
    VaultSetupDialog: true,
    RouterLink: { template: '<a><slot /></a>' }
};

let wrapper: VueWrapper | null = null;

async function mountPage() {
    wrapper = mount(AppLegacyPage, { global: { plugins: [vuetify], stubs }, attachTo: document.body });
    await vi.waitFor(
        () => {
            const store = useLegacyStore();
            if (!store.hasDossier || store.entitiesLoading) throw new Error('chargement');
        },
        { timeout: 15000 }
    );
    await flushPromises();
    return wrapper;
}

const sheet = (testId: string) => document.body.querySelector<HTMLElement>(`[data-test="${testId}"]`);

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
    wrapper?.unmount();
    wrapper = null;
    clearDemoSession();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('impression du dossier (démo)', () => {
    it('carte : conseils de rangement et rappel que l’impression vieillit', async () => {
        const page = await mountPage();
        const tips = page.find('[data-test="legacy-print-tips"]').text();
        expect(tips).toContain('legacyPage.print.tips.testament');
        expect(tips).toContain('legacyPage.print.tips.notary');
        expect(tips).toContain('legacyPage.print.tips.relative');
        expect(tips).toContain('legacyPage.print.tips.aging');
        // Pas de Coffre en démo : pas d'alerte sur le code de récupération.
        expect(page.find('[data-test="legacy-print-no-recovery"]').exists()).toBe(false);
    });

    it('vue d’impression : en-tête daté, avertissement, premiers jours, puis chaque élément avec son « où trouver l’original »', async () => {
        const page = await mountPage();
        const print = vi.spyOn(window, 'print').mockImplementation(() => {});

        await page.find('[data-test="legacy-print-open"]').trigger('click');
        await flushPromises();

        const doc = sheet('legacy-print-dossier');
        expect(doc).not.toBeNull();
        expect(document.body.classList.contains('legacy-printing')).toBe(true);
        expect(doc!.querySelector('[data-test="legacy-print-asof"]')?.textContent).toContain('legacyPage.print.dossier.asOf');
        expect(doc!.querySelector('[data-test="legacy-print-disclaimer"]')?.textContent).toContain('legacyPage.disclaimer.title');

        // Ordre : avertissement, premiers jours, puis les parties.
        const order = [...doc!.querySelectorAll('[data-test]')].map((el) => el.getAttribute('data-test'));
        expect(order.indexOf('legacy-print-disclaimer')).toBeLessThan(order.indexOf('legacy-print-first-days'));
        const firstSection = order.findIndex((value) => value?.startsWith('legacy-print-section-'));
        expect(order.indexOf('legacy-print-first-days')).toBeLessThan(firstSection);

        expect(doc!.querySelector('[data-test="legacy-print-day-testament"]')).not.toBeNull();
        expect(doc!.querySelector('[data-test="legacy-print-day-forgottenAssets"]')).not.toBeNull();

        // O5 : chaque élément du dossier d'exemple est imprimé, avec son emplacement (ou « non indiqué »).
        const store = useLegacyStore();
        expect(store.items.length).toBeGreaterThan(0);
        for (const item of store.items) {
            const block = doc!.querySelector(`[data-test="legacy-print-item-${item.publicId}"]`);
            expect(block, item.title).not.toBeNull();
            expect(block!.textContent).toContain(item.title);
            const location = block!.querySelector(`[data-test="legacy-print-location-${item.publicId}"]`)!.textContent ?? '';
            expect(location).toContain(item.location ?? 'legacyPage.print.dossier.noLocation');
        }
        expect(doc!.textContent).not.toContain('enc:d1:');

        await (doc!.querySelector('[data-test="legacy-print-dossier-print"]') as HTMLButtonElement).click();
        expect(print).toHaveBeenCalledTimes(1);

        await (doc!.querySelector('[data-test="legacy-print-dossier-close"]') as HTMLButtonElement).click();
        await flushPromises();
        expect(sheet('legacy-print-dossier')).toBeNull();
        expect(document.body.classList.contains('legacy-printing')).toBe(false);
    });

    it('lignes conditionnelles des premiers jours selon le contenu du dossier d’exemple', async () => {
        const page = await mountPage();
        const sections = new Set(useLegacyStore().items.map((item) => item.section));
        await page.find('[data-test="legacy-print-open"]').trigger('click');
        await flushPromises();
        const doc = sheet('legacy-print-dossier')!;
        expect(!!doc.querySelector('[data-test="legacy-print-day-banks"]')).toBe(sections.has('accounts'));
        expect(!!doc.querySelector('[data-test="legacy-print-day-lease"]')).toBe(sections.has('property'));
        expect(!!doc.querySelector('[data-test="legacy-print-day-insurance"]')).toBe(sections.has('insurance'));
    });

    it('export pour le notaire (phase 7) : titre propre, pièces de la bibliothèque citées, sans état de liste partagée', async () => {
        const page = await mountPage();
        const files = useLegacyStore().items.filter((item) => item.entityType === 'file');
        await page.find('[data-test="legacy-print-notary-open"]').trigger('click');
        await flushPromises();
        const doc = sheet('legacy-print-notary')!;
        expect(doc.querySelector('h1')?.textContent).toBe('legacyPage.print.notary.title');
        expect(doc.querySelector('[data-test="legacy-print-cited-files"]')).not.toBeNull();
        expect(doc.querySelectorAll('[data-test^="legacy-print-cited-"]:not([data-test="legacy-print-cited-files"])')).toHaveLength(
            files.length
        );
        expect(!!doc.querySelector('[data-test="legacy-print-no-cited-files"]')).toBe(files.length === 0);
        expect(doc.querySelector('[data-test^="legacy-print-day-status-"]')).toBeNull();
        expect(doc.textContent).not.toContain('enc:d1:');
    });

    it('kit de récupération : document séparé, cases vides pour le code recopié à la main, jamais le code', async () => {
        const page = await mountPage();
        await page.find('[data-test="legacy-print-kit-open"]').trigger('click');
        await flushPromises();

        expect(sheet('legacy-print-dossier')).toBeNull();
        const kit = sheet('legacy-print-kit');
        expect(kit).not.toBeNull();
        const code = kit!.querySelector('[data-test="legacy-kit-code"]')!;
        expect(code.querySelectorAll('.legacy-kit__cell')).toHaveLength(32);
        expect(code.textContent?.trim()).toBe('');
        expect(kit!.querySelector('[data-test="legacy-kit-recovery-state"]')?.textContent).toContain('legacyPage.print.kit.noRecovery');

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await flushPromises();
        expect(sheet('legacy-print-kit')).toBeNull();
        expect(document.body.classList.contains('legacy-printing')).toBe(false);
    });

    it('impression possible sans écriture : clé illisible ou offre requise ne masquent pas la carte', async () => {
        const page = await mountPage();
        const store = useLegacyStore();
        store.planRequired = { featureCode: 'legacy.prepare', requiredPlanCode: 'solo' };
        await flushPromises();
        expect(page.find('[data-test="legacy-print-open"]').exists()).toBe(true);
        expect(page.find('[data-test="legacy-print-kit-open"]').exists()).toBe(true);
    });
});
