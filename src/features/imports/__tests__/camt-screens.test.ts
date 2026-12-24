import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { i18n } from '@/plugins/i18n';
import { flatDialogs } from '@/test/flat-dialogs';
import { createTestPinia } from '@/test/pinia';

/** Import d'un relevé camt à l'écran, du fichier au résultat : la démo répond à la place de l'API. */
vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import type { AccountBalanceSnapshot } from '@/features/accounts/types';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { demoSampleCamtText } from '@/features/demo/imports/sample-camt';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import ImportWorkspace from '@/features/imports/components/ImportWorkspace.vue';
import ImportUploadModal from '@/features/imports/components/modals/ImportUploadModal.vue';
import { useImportsStore } from '@/features/imports/stores/imports-store';
import type { Import } from '@/features/imports/types';

async function render(component: Parameters<typeof mount>[0], props: Record<string, unknown> = {}) {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { template: '<div />' } }] });
    await router.push('/');
    const wrapper = mount(component, {
        props,
        global: { plugins: [i18n, router], stubs: { ...flatDialogs, RecurringSuggestionsPanel: true } }
    }) as VueWrapper;
    return {
        wrapper,
        text: () => wrapper.text().replace(/\s+/g, ' '),
        click: async (label: string, root = '') => {
            const button = wrapper.findAll(`${root} button`).find((item) => [item.text(), item.attributes('aria-label')].includes(label));
            if (!button) throw new Error(`« ${label} » absent`);
            await button.trigger('click');
            await flushPromises();
        }
    };
}

async function openUpload() {
    const screen = await render(ImportUploadModal, { modelValue: false });
    await screen.wrapper.setProps({ modelValue: true });
    const selects = () => screen.wrapper.findAllComponents({ name: 'AppSelect' });
    await vi.waitFor(() => expect(selects()[0].props('modelValue')).toBe('ACCCOUR'));
    return { ...screen, selects, labels: () => selects().map((select) => select.props('label')) };
}

/** Relevé déjà analysé, ouvert en revue. */
async function openReview(text = demoSampleCamtText()) {
    const form = new FormData();
    form.append('file', new File([text], 'releve.xml'));
    const { publicId } = (await handleDemoRequest('POST', '/api/imports', form)) as Import;
    const store = useImportsStore();
    await store.openImport(publicId);
    const screen = await render({
        components: { ImportWorkspace },
        setup: () => ({ store }),
        template: '<ImportWorkspace v-if="store.current" :item="store.current" />'
    });
    const openCommit = async () => {
        await screen.click('Valider l’import');
        await vi.waitFor(() => expect(screen.wrapper.find('.import-commit').exists()).toBe(true));
    };
    return { ...screen, publicId, openCommit };
}

const snapshots = () => (handleDemoRequest('GET', '/api/accounts/ACCCOUR/balance-snapshots') as { items: AccountBalanceSnapshot[] }).items;

describe('import d’un relevé camt à l’écran', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date(2026, 10, 14, 12), toFake: ['Date'] });
        vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
        markDemoSession();
        createTestPinia();
        resetDemoDb();
    });
    afterEach(() => {
        clearDemoSession();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('le relevé désigne son compte : ni compte ni modèle à choisir', async () => {
        const { wrapper, click, selects, labels } = await openUpload();
        expect(labels()).toEqual(['Compte cible', 'Modèle', 'Moyen de paiement par défaut']);

        await click('ou le relevé camt d’exemple');
        expect(labels()).toEqual(['Compte cible']);
        expect(selects()[0].props('modelValue')).toBe('');
        expect(selects()[0].find('input').element.value).toBe('Compte du relevé, reconnu par son IBAN');

        await click('Analyser le fichier');
        await vi.waitFor(() => expect(wrapper.emitted('created')).toHaveLength(1));
        expect(wrapper.emitted('created')![0][0]).toMatchObject({ sourceType: 'camt', accountPublicId: 'ACCCOUR' });
    });

    it('le compte choisi à la main l’emporte, et un relevé d’un autre compte est refusé', async () => {
        const { wrapper, click, selects, text } = await openUpload();
        selects()[0].vm.$emit('update:modelValue', 'ACCEURO');
        await click('ou le relevé camt d’exemple');
        expect(selects()[0].props('modelValue')).toBe('ACCEURO');

        await click('Analyser le fichier');
        await vi.waitFor(() => expect(text()).toContain('Ce relevé'));
        expect(wrapper.emitted('created')).toBeUndefined();
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('le compte prérempli revient quand le relevé est retiré', async () => {
        const { click, selects } = await openUpload();
        await click('ou le relevé camt d’exemple');
        await click('Retirer le fichier');
        expect(selects()[0].props('modelValue')).toBe('ACCCOUR');
    });

    it('de la revue au résultat : soldes du relevé, solde gardé, opérations pointées', async () => {
        const { wrapper, text, click, openCommit } = await openReview();
        const { bankClosingBalance } = handleDemoRequest('GET', `/api/imports/${useImportsStore().current!.publicId}/preview`) as {
            bankClosingBalance: number;
        };
        expect(text()).toContain('…2957');
        expect(text()).toContain('Des écritures en attente ne sont pas reprises');
        expect(wrapper.find('.import-statement').text()).toContain('14 nov. 2026');

        await openCommit();
        expect(text()).toContain('Le solde correspond à votre relevé');
        expect(text()).toContain('Le solde de clôture sera gardé dans les relevés de solde du compte');
        await click('Ignorer et créer 6 transactions');
        await vi.waitFor(() => expect(text()).toContain('6 transactions créées'));
        const result = wrapper.find('[data-test="import-result-statement"]').text();
        expect(result).toContain('Solde de clôture gardé dans les relevés de solde du compte.');
        expect(result).toContain('9 opérations pointées');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/app/finances/comptes/ACCCOUR?tab=snapshots');
        expect(snapshots()[0]).toMatchObject({ source: 'bank_import', balance: bankClosingBalance });
    });

    it('période verrouillée : demande avant de valider, puis avant d’annuler l’import', async () => {
        // Une écriture du relevé tombe en octobre, vérifié et verrouillé.
        const { wrapper, text, click, openCommit } = await openReview(demoSampleCamtText().replaceAll('2026-11-10', '2026-10-20'));
        const before = demoDb().transactions.length;
        await openCommit();
        const submit = wrapper.findAll('[data-test="dialog"] button').find((button) => button.text().startsWith('Ignorer et créer'))!;
        await submit.trigger('click');
        await vi.waitFor(() => expect(text()).toContain('Compte courant, du 1 oct. 2026 au 31 oct. 2026'));
        expect(demoDb().transactions).toHaveLength(before);

        await click('Continuer', '[data-test="confirmation"]');
        await vi.waitFor(() => expect(text()).toContain('transactions créées'));
        expect(snapshots().some((snapshot) => snapshot.lockedAt)).toBe(false);

        // La clôture du relevé explique tout : sa période se verrouille, et l'annulation la rouvre.
        const closing = snapshots().find((snapshot) => snapshot.source === 'bank_import')!;
        Object.assign(demoDb().balanceSnapshots.find((snapshot) => snapshot.publicId === closing.publicId)!, {
            lockedAt: '2026-11-14T11:00:00.000Z',
            lockedFrom: '2026-11-07',
            lockedTo: '2026-11-14'
        });
        await click('Annuler cet import');
        await click('Annuler cet import', '[data-test="confirmation"]');
        await vi.waitFor(() => expect(text()).toContain('Compte courant, du 7 nov. 2026 au 14 nov. 2026'));
        expect(demoDb().transactions.length).toBeGreaterThan(before);
        await click('Continuer', '[data-test="confirmation"]');
        await vi.waitFor(() => expect(text()).toContain('Import annulé'));
        expect(demoDb().transactions).toHaveLength(before);
        expect(snapshots().some((snapshot) => snapshot.source === 'bank_import')).toBe(false);
    });
});
