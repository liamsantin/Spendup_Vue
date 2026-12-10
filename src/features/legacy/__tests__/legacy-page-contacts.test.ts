import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createVuetify } from 'vuetify';
import { createTestPinia } from '@/test/pinia';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { demoPublicKey } from '@/features/demo/legacy-contacts';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import { useLegacyContactsStore } from '@/features/legacy/stores/legacy-contacts-store';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';

/**
 * Phase 4, en démo : carte des proches (statuts, empreinte, accès préparé, scellement automatique d'un proche accepté),
 * invitation et réglages par la modale, et « Dossiers qui me sont confiés » (accepter, refuser, se retirer).
 */
vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({
        t: (key: string, values?: Record<string, unknown>) => (values?.name ? `${key}:${values.name}` : key),
        locale: ref('fr')
    })
}));

const { default: AppLegacyPage } = await import('@/views/app/planning/dossier-proches/AppLegacyPage.vue');

const vuetify = createVuetify();
const stubs = {
    AppPageShell: { template: '<div class="shell"><slot /></div>' },
    AppModalBase: {
        template: '<div v-if="modelValue" class="modal"><slot /><slot name="footer" :close="() => {}" /></div>',
        props: ['modelValue']
    },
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
            const contacts = useLegacyContactsStore();
            if (!useLegacyStore().hasDossier || contacts.loading || contacts.contacts.length === 0) throw new Error('chargement');
        },
        { timeout: 15000 }
    );
    await flushPromises();
    return wrapper;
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
    wrapper?.unmount();
    wrapper = null;
    clearDemoSession();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('proches de confiance (démo)', () => {
    it('carte : Marc accepté avec empreinte et accès préparé, Chloé invitée avec échéance', async () => {
        const page = await mountPage();
        const items = page.findAll('[data-test="legacy-contact"]');
        expect(items).toHaveLength(2);
        expect(items[0].text()).toContain('Marc');
        expect(items[0].find('[data-test="legacy-contact-status"]').text()).toBe('legacyPage.contacts.status.accepted');
        expect(items[0].find('[data-test="legacy-contact-fingerprint"] code').text()).toMatch(/^([0-9A-F]{4} ){7}[0-9A-F]{4}$/);
        expect(items[0].find('[data-test="legacy-contact-sealed"]').text()).toBe('legacyPage.contacts.sealed');
        expect(items[1].text()).toContain('chloe@example.ch');
        expect(items[1].text()).toContain('legacyPage.contacts.expires');
        expect(page.find('[data-test="legacy-contact-fingerprint"]').exists()).toBe(true);
    });

    it('un proche accepté sans accès préparé est scellé à l’ouverture de la page', async () => {
        const chloe = demoDb().legacyContacts[1];
        Object.assign(chloe, { status: 'accepted', inviteEmail: null, contactName: 'Chloé', contactPublicKey: demoPublicKey(3) });
        const page = await mountPage();
        await vi.waitFor(() => expect(useLegacyContactsStore().contacts.every((c) => c.sealed)).toBe(true));
        expect(demoDb().legacyContacts[1].sealed).toBe(true);
        expect(page.find('[data-test="legacy-contacts-seal-pending"]').exists()).toBe(false);
    });

    it('invitation par la modale : adresse invalide refusée, puis proche ajouté avec les réglages choisis', async () => {
        const page = await mountPage();
        await page.find('[data-test="legacy-contact-invite"]').trigger('click');
        await flushPromises();
        await page.find('[data-test="legacy-contact-email"] input').setValue('pas-une-adresse');
        await page.find('[data-test="legacy-contact-save"]').trigger('click');
        await flushPromises();
        expect(page.text()).toContain('legacyPage.contacts.editor.emailInvalid');

        await page.find('[data-test="legacy-contact-email"] input').setValue('nouveau@example.ch');
        await page.find('[data-test="legacy-contact-section-gifts"] input').setValue(false);
        await page.find('[data-test="legacy-contact-save"]').trigger('click');
        await flushPromises();

        const created = useLegacyContactsStore().contacts.find((c) => c.inviteEmail === 'nouveau@example.ch');
        expect(created?.sections).toHaveLength(13);
        expect(created?.sections).not.toContain('gifts');
        expect(page.findAll('[data-test="legacy-contact"]')).toHaveLength(3);
    });

    it('dossiers confiés : invitation d’Hélène acceptée, puis retrait ; refus d’une invitation', async () => {
        const page = await mountPage();
        await vi.waitFor(() => expect(page.find('[data-test="legacy-entrusted"]').exists()).toBe(true));
        expect(page.find('[data-test="legacy-entrusted-item"]').text()).toContain('legacyPage.entrusted.from:Hélène');

        await page.find('[data-test="legacy-entrusted-accept"]').trigger('click');
        await flushPromises();
        expect(page.find('[data-test="legacy-entrusted-status"]').text()).toBe('legacyPage.entrusted.status.accepted');
        expect(page.find('[data-test="legacy-entrusted-leave"]').exists()).toBe(true);

        await useLegacyContactsStore().leave(useLegacyContactsStore().entrusted[0].publicId);
        await flushPromises();
        expect(page.find('[data-test="legacy-entrusted"]').exists()).toBe(false);
    });

    it('demande d’Hélène, fin de délai simulée, puis lecture ; Marc ouvert puis retiré', async () => {
        const page = await mountPage();
        await vi.waitFor(() => expect(page.find('[data-test="legacy-entrusted-accept"]').exists()).toBe(true));
        await page.find('[data-test="legacy-entrusted-accept"]').trigger('click');
        await flushPromises();
        await page.find('[data-test="legacy-entrusted-request-death"]').trigger('click');
        await flushPromises();
        expect(page.find('[data-test="legacy-entrusted-access"]').text()).toContain('legacyPage.access.opensAt');
        expect(page.find('[data-test="legacy-entrusted-read"]').exists()).toBe(false);

        await page.find('[data-test="legacy-entrusted-advance"]').trigger('click');
        await flushPromises();
        await page.find('[data-test="legacy-entrusted-read"]').trigger('click');
        await flushPromises();
        await vi.waitFor(() => expect(page.find('[data-test="legacy-opened-item"]').text()).toContain('Classeur bleu'));

        await page.find('[data-test="legacy-opened-back"]').trigger('click');
        await flushPromises();
        const marc = page.findAll('[data-test="legacy-contact"]')[0];
        await marc.find('[data-test="legacy-contact-open-incapacity"]').trigger('click');
        await flushPromises();
        expect(marc.find('[data-test="legacy-contact-access"]').text()).toBe('legacyPage.access.status.opened');
        await marc.find('[data-test="legacy-contact-revoke-access"]').trigger('click');
        await flushPromises();
        expect(marc.find('[data-test="legacy-contact-access"]').text()).toBe('legacyPage.access.status.revoked');
    });

    it('phase 7 : parcours d’un proche, de la demande à l’export pour le notaire', async () => {
        const page = await mountPage();
        await vi.waitFor(() => expect(page.find('[data-test="legacy-entrusted-accept"]').exists()).toBe(true));
        await page.find('[data-test="legacy-entrusted-accept"]').trigger('click');
        await flushPromises();
        await page.find('[data-test="legacy-entrusted-request-death"]').trigger('click');
        await flushPromises();
        await page.find('[data-test="legacy-entrusted-advance"]').trigger('click');
        await flushPromises();
        await page.find('[data-test="legacy-entrusted-read"]').trigger('click');
        await vi.waitFor(() => expect(page.find('[data-test="legacy-checklist"]').exists()).toBe(true));
        await flushPromises();

        expect(page.find('[data-test="legacy-opened-erases-at"]').text()).toContain('legacyPage.access.erasesAt');
        await page.find('[data-test="legacy-checklist-toggle-testament"]').setValue(true);
        await flushPromises();
        expect(page.find('[data-test="legacy-checklist-status-testament"]').text()).toBe('legacyPage.firstDays.checklist.doneByMe');
        const entrusted = demoDb().legacyEntrusted[0].publicId;
        expect(demoDb().legacyTasks[entrusted]).toMatchObject([{ task: 'testament', doneByMe: true }]);

        await page.find('[data-test="legacy-opened-notary"]').trigger('click');
        await flushPromises();
        const notary = document.querySelector('[data-test="legacy-print-notary"]');
        expect(notary).not.toBeNull();
        expect(notary!.querySelector('[data-test="legacy-print-notary-text"]')).not.toBeNull();
        expect(notary!.querySelector('[data-test="legacy-print-cited-demo-access-testament"]')?.textContent).toContain(
            'testament-copie.pdf'
        );
        expect(notary!.querySelector('[data-test="legacy-print-day-status-testament"]')?.textContent).toContain(
            'legacyPage.firstDays.checklist.doneByMe'
        );
        expect(notary!.querySelector('[data-test="legacy-print-day-status-announce"]')?.textContent).toContain(
            'legacyPage.firstDays.checklist.todo'
        );
        expect(notary!.textContent).not.toContain('enc:d1:');
    });

    it('refuser une invitation la fait disparaître', async () => {
        const page = await mountPage();
        await vi.waitFor(() => expect(page.find('[data-test="legacy-entrusted-decline"]').exists()).toBe(true));
        await page.find('[data-test="legacy-entrusted-decline"]').trigger('click');
        await flushPromises();
        expect(demoDb().legacyEntrusted).toEqual([]);
        expect(page.find('[data-test="legacy-entrusted"]').exists()).toBe(false);
    });
});
