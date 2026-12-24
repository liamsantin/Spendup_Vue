import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { flatDialogs } from '@/test/flat-dialogs';
import { createTestPinia } from '@/test/pinia';

/** La démo répond à la place de l'API : relevés de septembre, d'octobre (verrouillé) et du 6 novembre (à pointer). */
vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import AccountBalanceSnapshotsPanel from '@/features/accounts/components/panels/AccountBalanceSnapshotsPanel.vue';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { demoDb, resetDemoDb } from '@/features/demo/db';

async function openPanel(canWrite = true) {
    const store = useAccountsStore();
    store.onAuthenticatedSession();
    await store.loadAccounts();
    await store.loadAccountDetail('ACCCOUR');
    const wrapper = mount(AccountBalanceSnapshotsPanel, {
        props: { account: store.selectedAccount!, canWrite },
        global: {
            plugins: [i18n],
            stubs: { ...flatDialogs, AccountSnapshotForm: true }
        }
    });
    await vi.waitFor(() => expect(wrapper.findAll('.snapshot-row')).toHaveLength(3));

    const text = (selector: string) => wrapper.find(selector).text().replace(/\s+/g, ' ');
    const click = async (label: string, root = '[data-test="dialog"]') => {
        const button = wrapper.findAll(`${root} button`).find((candidate) => candidate.text() === label);
        if (!button) throw new Error(`« ${label} » absent`);
        await button.trigger('click');
        await flushPromises();
    };
    const row = (id: string) =>
        wrapper.findAll('.snapshot-row').find((candidate) => candidate.find(`[data-test="reconcile-${id}"]`).exists())!;
    const reconcile = async (id: string) => {
        await wrapper.find(`[data-test="reconcile-${id}"]`).trigger('click');
        await vi.waitFor(() => expect(wrapper.find('[data-test="reconciliation-remaining"]').exists()).toBe(true));
    };
    return { wrapper, text, click, row, reconcile };
}

const lockedAt = (id: string) => demoDb().balanceSnapshots.find((item) => item.publicId === id)?.lockedAt ?? null;

describe('pointage depuis l’onglet des relevés de solde', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date(2026, 10, 14, 12), toFake: ['Date'] });
        createTestPinia();
        resetDemoDb();
    });
    afterEach(() => vi.useRealTimers());

    it('coche les opérations jusqu’à expliquer l’écart, puis verrouille la période', async () => {
        const { wrapper, text, click, row, reconcile } = await openPanel();
        expect(row('SNP0002').text()).toContain('Période verrouillée');
        expect(row('SNP0003').text()).toContain('Pointer les opérations');

        await reconcile('SNP0003');
        expect(text('[data-test="dialog"]')).toContain('Compte courant, du 1 nov. 2026 au 6 nov. 2026');
        expect(text('[data-test="reconciliation-remaining"]')).toBe('3’766.60 CHF');
        expect(text('[data-test="reconciliation-hint"]')).toContain('Cochez les opérations');
        const lock = wrapper.find('[data-test="reconciliation-lock"]');
        expect(lock.attributes('disabled')).toBeDefined();

        const boxes = wrapper.findAll('.reconciliation-row input[type="checkbox"]');
        expect(boxes).toHaveLength(6);
        await boxes[0].setValue(true);
        await flushPromises();
        expect(text('[data-test="dialog"]')).toContain('Pointé (1 sur 6)');

        await wrapper.find('.reconciliation-all input[type="checkbox"]').setValue(true);
        await flushPromises();
        expect(text('[data-test="dialog"]')).toContain('Pointé (6 sur 6)');
        expect(text('[data-test="reconciliation-remaining"]')).toBe('0.00 CHF');
        expect(text('[data-test="reconciliation-hint"]')).toContain('le compte correspond à la banque');

        await click('Verrouiller la période');
        expect(text('[data-test="reconciliation-hint"]')).toContain('Période vérifiée et verrouillée');
        expect(wrapper.findAll('.reconciliation-row input:disabled')).toHaveLength(6);

        // À la fermeture, la ligne du relevé montre le verrou.
        await click('Fermer');
        await vi.waitFor(() => expect(row('SNP0003').text()).toContain('Période verrouillée'));
        expect(row('SNP0003').text()).toContain('Voir le pointage');
    });

    it('retire le verrou depuis la même fenêtre', async () => {
        const { text, click, reconcile } = await openPanel();
        await reconcile('SNP0002');
        expect(text('[data-test="reconciliation-remaining"]')).toBe('0.00 CHF');
        await click('Retirer le verrou');
        expect(lockedAt('SNP0002')).toBeNull();
        expect(text('[data-test="reconciliation-hint"]')).toContain('Verrouillez la période');
    });

    it('se consulte sans rien pouvoir changer', async () => {
        const { wrapper, row, reconcile } = await openPanel(false);
        expect(row('SNP0003').text()).toContain('Voir le pointage');
        expect(wrapper.findAll('.snapshot-row__actions')).toHaveLength(0);
        await reconcile('SNP0003');
        expect(wrapper.find('[data-test="reconciliation-lock"]').exists()).toBe(false);
        expect(wrapper.find('.reconciliation-all').exists()).toBe(false);
        expect(wrapper.findAll('.reconciliation-row input:disabled')).toHaveLength(6);
    });

    it('demande avant de supprimer un relevé qui ferme une période verrouillée', async () => {
        const { wrapper, click, row, text } = await openPanel();
        await row('SNP0002').find('button[aria-label="Supprimer"]').trigger('click');
        await click('Supprimer', '[data-test="confirmation"]');
        await vi.waitFor(() => expect(wrapper.findAll('[data-test="confirmation"]')).toHaveLength(2));
        expect(wrapper.text()).toContain('Compte courant, du 1 oct. 2026 au 31 oct. 2026');
        expect(lockedAt('SNP0002')).not.toBeNull();

        await click('Continuer', '[data-test="confirmation"]');
        await vi.waitFor(() => expect(wrapper.findAll('.snapshot-row')).toHaveLength(2));
        expect(demoDb().balanceSnapshots.some((item) => item.publicId === 'SNP0002')).toBe(false);
        expect(text('.snapshots-panel')).not.toContain('Période verrouillée');
        expect(wrapper.find('.su-alert').exists()).toBe(false);
    });

    it('demande avant de corriger le solde, et garde la saisie si la personne renonce', async () => {
        const { wrapper, click, row } = await openPanel();
        await row('SNP0002').find('button[aria-label="Modifier"]').trigger('click');
        await flushPromises();
        const form = wrapper.findComponent({ name: 'AccountSnapshotForm' });
        (form.props('form') as { balance: number }).balance = 1400;
        await click('Enregistrer');
        await vi.waitFor(() => expect(wrapper.text()).toContain('Modifier une période verrouillée ?'));
        wrapper.findAllComponents({ name: 'PeriodUnlockModal' }).forEach((modal) => modal.props('unlock').cancel());
        await flushPromises();
        expect(wrapper.find('[data-test="dialog"]').exists()).toBe(true);
        expect(lockedAt('SNP0002')).not.toBeNull();

        await click('Enregistrer');
        await vi.waitFor(() => expect(wrapper.text()).toContain('Modifier une période verrouillée ?'));
        await click('Continuer', '[data-test="confirmation"]');
        await vi.waitFor(() => expect(wrapper.find('[data-test="dialog"]').exists()).toBe(false));
        expect(lockedAt('SNP0002')).toBeNull();
        expect(demoDb().balanceSnapshots.find((item) => item.publicId === 'SNP0002')?.balance).toBe(1400);
    });

    it('un solde repris d’un import ne se corrige ni ne se supprime ici', async () => {
        demoDb().balanceSnapshots.find((item) => item.publicId === 'SNP0003')!.source = 'bank_import';
        const { row } = await openPanel();
        expect(row('SNP0003').findAll('.snapshot-row__actions button')).toHaveLength(0);
        expect(row('SNP0002').findAll('.snapshot-row__actions button')).toHaveLength(2);
    });
});
