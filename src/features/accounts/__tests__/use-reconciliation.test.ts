import { flushPromises } from '@vue/test-utils';
import { effectScope } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';

const api = vi.hoisted(() => ({
    getReconciliation: vi.fn(),
    pointTransactions: vi.fn(),
    lockReconciliation: vi.fn(),
    unlockReconciliation: vi.fn()
}));
const live = vi.hoisted(() => ({ notify: (() => {}) as (payload: unknown) => void, dispatch: vi.fn(), unsubscribe: vi.fn() }));

vi.mock('@/features/accounts/api', () => ({ accountsApi: api }));
vi.mock('@/features/notifications', () => ({
    useNotificationsStore: () => ({
        subscribeToAccountChanged: (listener: (payload: unknown) => void) => {
            live.notify = listener;
            return live.unsubscribe;
        },
        dispatchLocalAccountChanged: live.dispatch
    })
}));

import { useReconciliation } from '@/features/accounts/composables/useReconciliation';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Account, ReconciliationItem, ReconciliationSummary } from '@/features/accounts/types';
import { AppError } from '@/utils/errors/app-error';

const summary = (pointedCount: number, extra: Partial<ReconciliationSummary> = {}) =>
    ({
        pointedCount,
        unpointedCount: 2 - pointedCount,
        difference: 20 - pointedCount * 10,
        lockedAt: null,
        ...extra
    }) as ReconciliationSummary;
const item = (id: string, pointed = false) => ({ transactionPublicId: id, label: id, amount: 10, pointed }) as ReconciliationItem;
const page = (items: ReconciliationItem[], pointedCount = 0, totalCount = items.length) => ({
    summary: summary(pointedCount),
    items,
    page: 1,
    pageSize: 100,
    totalCount
});

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((yes, no) => {
        resolve = yes;
        reject = no;
    });
    return { promise, resolve, reject };
}

async function opened() {
    const scope = effectScope();
    const screen = scope.run(() => useReconciliation())!;
    await screen.open('ACC1', 'SNAP1');
    return { scope, screen, pointed: () => screen.items.value.map((entry) => entry.pointed) };
}

describe('pointage d’un relevé', () => {
    beforeEach(() => {
        createTestPinia();
        Object.values(api).forEach((mock) => mock.mockReset());
        live.dispatch.mockReset();
        live.unsubscribe.mockReset();
        api.getReconciliation.mockImplementation(async () => page([item('A'), item('B')]));
        useAccountsStore().accounts = [{ publicId: 'ACC1', myRole: 'owner', isActive: true } as Account];
    });

    it('coche tout de suite, envoie une opération à la fois et garde le dernier total', async () => {
        const { screen, pointed } = await opened();
        const first = deferred<ReconciliationSummary>();
        const second = deferred<ReconciliationSummary>();
        api.pointTransactions.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

        void screen.point('A', true);
        void screen.point('B', true);
        await flushPromises();
        expect(pointed()).toEqual([true, true]);
        expect(screen.busy.value).toBe(true);
        expect(api.pointTransactions.mock.calls).toEqual([['ACC1', 'SNAP1', { transactionPublicIds: ['A'], pointed: true }]]);

        first.resolve(summary(1));
        await flushPromises();
        expect(api.pointTransactions).toHaveBeenCalledTimes(2);
        second.resolve(summary(2));
        await flushPromises();
        expect(screen.summary.value).toMatchObject({ pointedCount: 2, difference: 0 });
        expect(screen.busy.value).toBe(false);
    });

    it('ne renvoie pas une coche déjà dans cet état, et pointe d’un coup toute la période', async () => {
        const { screen, pointed } = await opened();
        await screen.point('A', false);
        expect(api.pointTransactions).not.toHaveBeenCalled();
        api.pointTransactions.mockResolvedValue(summary(2));
        await screen.pointAll(true);
        expect(api.pointTransactions).toHaveBeenCalledWith('ACC1', 'SNAP1', { all: true, pointed: true });
        expect(pointed()).toEqual([true, true]);
    });

    it('écriture refusée : le message reste, l’écran reprend l’état du serveur', async () => {
        const { screen, pointed } = await opened();
        api.pointTransactions.mockRejectedValue(new AppError('Cette période est verrouillée.', 400));
        await screen.point('A', true);
        await flushPromises();
        expect(screen.error.value).toBe('Cette période est verrouillée.');
        expect(api.getReconciliation).toHaveBeenCalledTimes(2);
        expect(pointed()).toEqual([false, false]);
    });

    it('un co-détenteur change la période : relecture, sans effacer une coche en attente', async () => {
        const { screen, pointed } = await opened();
        const write = deferred<ReconciliationSummary>();
        const reading = deferred<ReturnType<typeof page>>();
        api.pointTransactions.mockReturnValue(write.promise);
        api.getReconciliation.mockReturnValueOnce(reading.promise);

        live.notify({ change: 'transactionUpdated', accountPublicId: 'AUTRE' });
        live.notify({ change: 'transactionUpdated', accountPublicId: 'ACC1' });
        await flushPromises();
        void screen.point('A', true);
        reading.resolve(page([item('A'), item('B', true)], 1));
        await flushPromises();
        // La lecture partie avant la coche ne la connaît pas : elle est écartée.
        expect(pointed()).toEqual([true, false]);

        api.getReconciliation.mockImplementation(async () => page([item('A', true), item('B', true)], 2));
        write.resolve(summary(2));
        await flushPromises();
        expect(pointed()).toEqual([true, true]);
        expect(api.getReconciliation).toHaveBeenCalledTimes(3);
    });

    it('charge la suite sans doublon', async () => {
        api.getReconciliation.mockImplementationOnce(async () => page([item('A'), item('B')], 0, 3));
        const { screen } = await opened();
        expect(screen.hasMore.value).toBe(true);
        api.getReconciliation.mockImplementationOnce(async () => page([item('B'), item('C')], 0, 3));
        await screen.loadMore();
        expect(api.getReconciliation).toHaveBeenLastCalledWith('ACC1', 'SNAP1', 2, 100);
        expect(screen.items.value.map((entry) => entry.transactionPublicId)).toEqual(['A', 'B', 'C']);
        expect(screen.hasMore.value).toBe(false);
    });

    it('à la fermeture, une coche en attente part quand même, puis le reste de l’app est prévenu une fois', async () => {
        const { scope, screen } = await opened();
        const first = deferred<ReconciliationSummary>();
        api.pointTransactions.mockReturnValueOnce(first.promise).mockResolvedValue(summary(2));
        void screen.point('A', true);
        void screen.point('B', true);
        screen.close();
        first.resolve(summary(1));
        await flushPromises();
        expect(api.pointTransactions).toHaveBeenCalledTimes(2);
        expect(live.dispatch.mock.calls).toEqual([[{ change: 'reconciliationUpdated', accountPublicId: 'ACC1' }]]);

        scope.stop();
        await flushPromises();
        expect(live.dispatch).toHaveBeenCalledTimes(1);
        expect(live.unsubscribe).toHaveBeenCalledOnce();
    });

    it('ne prévient personne si rien n’a changé', async () => {
        const { screen } = await opened();
        screen.close();
        await flushPromises();
        expect(live.dispatch).not.toHaveBeenCalled();
    });

    it('refuse d’écrire sans droit, sans appeler l’API', async () => {
        useAccountsStore().accounts = [{ publicId: 'ACC1', myRole: 'viewer', isActive: true } as Account];
        const { screen } = await opened();
        await screen.lock();
        expect(api.lockReconciliation).not.toHaveBeenCalled();
        expect(screen.error.value).toBe('Action non autorisée sur ce compte.');
    });
});
