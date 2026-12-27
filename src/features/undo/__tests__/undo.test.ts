import { isDeepStrictEqual } from 'node:util';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { axeViolations } from '@/test/axe';
import { createTestPinia } from '@/test/pinia';

vi.mock('@/utils/helpers/fetch-helpers', async () => (await import('@/test/demo-api')).demoFetchHelpers);

import { accountsApi } from '@/features/accounts/api';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { aliasesApi } from '@/features/aliases/api';
import { assetsApi } from '@/features/assets/api';
import { budgetsApi } from '@/features/budgets/api';
import { budgetToFormFields } from '@/features/budgets/payload';
import { useBudgetsStore } from '@/features/budgets/stores/budgets-store';
import { categoriesApi } from '@/features/categories/api';
import { categorizationRulesApi } from '@/features/categorization-rules/api';
import { contractsApi } from '@/features/contracts/api';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { liabilitiesApi } from '@/features/liabilities/api';
import { paymentMethodsApi } from '@/features/payment-methods/api';
import { personalLoansApi } from '@/features/personal-loans/api';
import { projectionsApi } from '@/features/projections/api';
import { recurringExpensesApi, recurringIncomesApi } from '@/features/recurring-payments/api';
import { savingsGoalsApi } from '@/features/savings-goals/api';
import { tagsApi } from '@/features/tags/api';
import { useTagsStore } from '@/features/tags/stores/tags-store';
import { tiersApi } from '@/features/tiers/api';
import { transactionsApi } from '@/features/transactions/api';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';
import { undoApi } from '@/features/undo/api';
import UndoBar from '@/features/undo/components/UndoBar.vue';
import { UNDO_MS, showUndo, undoable, useUndoBar } from '@/features/undo/undo';

let wrapper: VueWrapper;

beforeEach(() => {
    createTestPinia();
    resetDemoDb();
    wrapper = mount(UndoBar, { attachTo: document.body, global: { plugins: [i18n] } });
});

afterEach(() => {
    wrapper.unmount();
    vi.useRealTimers();
});

const barElement = () => document.querySelector<HTMLElement>('.undo-bar');
const undoButton = () => document.querySelector<HTMLButtonElement>('.undo-bar__action');
const copy = () => JSON.parse(JSON.stringify(demoDb())) as Record<string, unknown>;
/** Données de la démo qui diffèrent de `before` : leurs noms suffisent, un écart complet serait illisible. */
const changedSince = (before: Record<string, unknown>) =>
    Object.entries(copy())
        .filter(([key, value]) => !isDeepStrictEqual(value, before[key]))
        .map(([key]) => key);

/** Données que la démo n'a pas d'avance sous une forme supprimable. */
const created = { category: '', rule: '', archived: '', suspended: '' };
const RULE = {
    name: 'Zinc',
    labelContains: 'zinc',
    minAmount: null,
    maxAmount: null,
    sens: 'tous',
    categoryPublicId: 'CATFUN1',
    tierPublicId: null,
    taxNature: null,
    priority: 0,
    isActive: true
} as const;

/** Chaque action annulable, sur la première donnée de démo qui s'y prête. Appliquer des règles : l'API seule le fait. */
const ACTIONS: Record<string, (undoId: string) => Promise<unknown>> = {
    transaction: (id) => transactionsApi.remove(demoDb().transactions[3].publicId, true, id),
    tiers: (id) => firstAccepted(demoDb().tiers, (publicId) => tiersApi.remove(publicId, id)),
    catégorie: (id) => categoriesApi.remove(created.category, id),
    budget: (id) => budgetsApi.remove(demoDb().budgets[0].publicId, id),
    objectif: (id) => savingsGoalsApi.remove(demoDb().goals[0].publicId, id),
    règle: (id) => categorizationRulesApi.remove(created.rule, id),
    'moyen de paiement': (id) => firstAccepted(demoDb().paymentMethods, (publicId) => paymentMethodsApi.remove(publicId, id)),
    charge: (id) => recurringExpensesApi.remove(demoDb().recurringExpenses[0].publicId, id),
    revenu: (id) => recurringIncomesApi.remove(demoDb().recurringIncomes[0].publicId, id),
    contrat: (id) => contractsApi.remove(demoDb().contracts[0].publicId, id),
    actif: (id) => firstAccepted(demoDb().assets, (publicId) => assetsApi.remove(publicId, id)),
    passif: (id) => firstAccepted(demoDb().liabilities, (publicId) => liabilitiesApi.remove(publicId, id)),
    'prêt personnel': (id) => personalLoansApi.remove(demoDb().personalLoans[0].publicId, id),
    projection: (id) => projectionsApi.remove(demoDb().projections[0].publicId, id),
    'ligne de projection': (id) =>
        projectionsApi.removeLine(demoDb().projections[0].publicId, demoDb().projections[0].lines[0].publicId, id),
    tag: (id) => tagsApi.remove(demoDb().tags[0].publicId, id),
    'compte archivé': (id) => firstAccepted(demoDb().accounts, (publicId) => accountsApi.archive(publicId, id)),
    'compte restauré': (id) => accountsApi.restore(created.archived, id),
    'contrat suspendu': (id) => firstAccepted(demoDb().contracts, (publicId) => contractsApi.suspend(publicId, id)),
    'contrat repris': (id) => contractsApi.resume(created.suspended, id),
    alias: (id) => {
        const [owner, aliases] = Object.entries(demoDb().aliases).find(([, list]) => list.length)!;
        const target = demoDb().tiers.some((tier) => tier.publicId === owner) ? 'tier' : 'paymentMethod';
        return aliasesApi.remove(target, owner, aliases[0].publicId, id);
    }
};

/** Première ligne pour laquelle la démo accepte l'action (certaines sont liées à des transactions). */
async function firstAccepted(rows: { publicId: string }[], run: (publicId: string) => Promise<unknown>) {
    for (const { publicId } of [...rows]) {
        const done = await run(publicId).then(
            () => true,
            () => false
        );
        if (done) return;
    }
    throw new Error('Aucune ligne ne s’y prête dans la démo');
}

describe('annuler une action (démo)', () => {
    it.each(Object.entries(ACTIONS))('%s : tout revient à l’identique', async (name, run) => {
        created.category = (await categoriesApi.create({ name: 'Zinc', type: 'depense', parentPublicId: null })).publicId;
        created.rule = (await categorizationRulesApi.create(RULE)).publicId;
        await firstAccepted(demoDb().accounts, async (publicId) => {
            created.archived = (await accountsApi.archive(publicId)).publicId;
        });
        await firstAccepted(demoDb().contracts, async (publicId) => {
            created.suspended = (await contractsApi.suspend(publicId)).publicId;
        });
        const before = copy();
        await run(name);
        expect(changedSince(before)).not.toEqual([]);
        await undoApi.undo(name);
        expect(changedSince(before)).toEqual([]);
    });

    it('une seule fois, et seulement une action connue', async () => {
        await contractsApi.remove(demoDb().contracts[0].publicId, 'une-fois');
        await undoApi.undo('une-fois');
        await expect(undoApi.undo('une-fois')).rejects.toMatchObject({ status: 404, code: 'UNDO_EXPIRED' });
        await expect(undoApi.undo('inconnue')).rejects.toMatchObject({ status: 404 });
    });

    it('refusée si la donnée a changé depuis, sans rien toucher', async () => {
        const account = demoDb().accounts[0];
        await transactionsApi.remove(
            demoDb().transactions.find((tx) => tx.movements[0].accountPublicId === account.publicId)!.publicId,
            true,
            'conflit'
        );
        demoDb().accounts[0].currentBalance = 1;
        const before = copy();
        await expect(undoApi.undo('conflit')).rejects.toMatchObject({ status: 409, code: 'UNDO_CONFLICT' });
        expect(changedSince(before)).toEqual([]);
    });

    it('ce qui a été fait entre-temps ailleurs est gardé', async () => {
        const ids = () => demoDb().contracts.map((contract) => contract.publicId);
        const [first, second, ...others] = ids();
        await contractsApi.remove(first, 'entre-temps');
        await contractsApi.remove(second);
        await undoApi.undo('entre-temps');
        expect(ids()).toEqual([first, ...others]);
    });
});

describe('bandeau « Annuler »', () => {
    it('supprimer une transaction puis annuler : la liste et le solde reviennent', async () => {
        const accounts = useAccountsStore();
        const store = useTransactionsStore();
        await accounts.loadAccounts();
        await store.loadList();
        const [target] = store.items;
        const balances = () => accounts.accounts.map((account) => account.currentBalance);
        const [ids, amounts] = [store.items.map((item) => item.publicId), balances()];

        await store.deleteTransaction(target.publicId, { unlockPeriod: true });
        await flushPromises();
        expect(barElement()?.textContent).toContain('Transaction supprimée.');
        expect(store.items.map((item) => item.publicId)).not.toContain(target.publicId);

        undoButton()!.click();
        await vi.waitFor(() => expect(barElement()?.textContent).toContain('C’est annulé.'));
        expect(store.items.map((item) => item.publicId)).toEqual(ids);
        expect(balances()).toEqual(amounts);
        expect(undoButton()).toBeNull();
    });

    it('budget mis en pause, contrat suspendu : chaque écran revient à l’état d’avant', async () => {
        const budgets = useBudgetsStore();
        await budgets.loadList();
        const { publicId, currency } = budgets.items.find((item) => item.isActive)!;
        const active = () => budgets.items.find((item) => item.publicId === publicId)?.isActive;
        const fields = { ...budgetToFormFields(budgets.items.find((item) => item.publicId === publicId)!), isActive: false };
        await budgets.updateBudget(publicId, fields, { lockedCurrency: currency, undo: 'budgetPaused' });
        await flushPromises();
        expect(barElement()?.textContent).toContain('Budget mis en pause.');
        expect(active()).toBe(false);
        await useUndoBar().runUndo();
        expect(active()).toBe(true);

        const contracts = useContractsStore();
        await contracts.loadList();
        const contract = contracts.items.find((item) => item.status === 'active' && !item.cancellationEffectiveOn)!;
        await contracts.suspendContract(contract.publicId);
        expect(contracts.findByPublicId(contract.publicId)?.status).toBe('suspendu');
        await useUndoBar().runUndo();
        expect(contracts.findByPublicId(contract.publicId)?.status).toBe('active');
    });

    it('Ctrl+Z annule, sauf dans un champ de saisie', async () => {
        const store = useTagsStore();
        await store.loadList();
        const { publicId } = store.items[0];
        await store.deleteTag(publicId);
        await flushPromises();
        const press = (target: EventTarget) =>
            target.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
        const field = document.body.appendChild(document.createElement('input'));
        press(field);
        field.remove();
        expect(undoButton()).not.toBeNull();

        press(document.body);
        await vi.waitFor(() => expect(store.items.map((tag) => tag.publicId)).toContain(publicId));
    });

    it('une action en échec n’affiche rien', async () => {
        await expect(undoable('tagDeleted', () => Promise.reject(new Error('refusée')), vi.fn())).rejects.toThrow('refusée');
        await flushPromises();
        expect(barElement()).toBeNull();
    });

    it('annulation refusée : le message de l’API', async () => {
        await undoable('tagDeleted', (id) => tagsApi.remove(demoDb().tags[0].publicId, id), vi.fn());
        vi.spyOn(undoApi, 'undo').mockRejectedValue(new Error('Trop tard'));
        await useUndoBar().runUndo();
        await flushPromises();
        expect(barElement()?.className).toContain('is-failed');
        expect(barElement()?.textContent).toContain('Trop tard');
    });

    it('disparaît après huit secondes, mais attend sous la souris', async () => {
        vi.useFakeTimers();
        showUndo({ text: 'Fait', undo: vi.fn() });
        await flushPromises();
        barElement()!.dispatchEvent(new Event('mouseenter'));
        vi.advanceTimersByTime(UNDO_MS * 2);
        await flushPromises();
        expect(barElement()).not.toBeNull();
        barElement()!.dispatchEvent(new Event('mouseleave'));
        vi.advanceTimersByTime(UNDO_MS);
        await flushPromises();
        expect(barElement()).toBeNull();
    });

    it('accessible (axe)', async () => {
        showUndo({ text: 'Fait', undo: vi.fn() });
        await flushPromises();
        expect(await axeViolations(barElement()!)).toEqual([]);
    });
});
