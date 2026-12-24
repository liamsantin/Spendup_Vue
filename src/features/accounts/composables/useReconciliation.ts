import { computed, onScopeDispose, ref } from 'vue';
import { useNotificationsStore } from '@/features/notifications';
import { getErrorMessage } from '@/utils/errors/app-error';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { ReconciliationItem, ReconciliationSummary } from '@/features/accounts/types';

type Target = { accountPublicId: string; snapshotPublicId: string };

/**
 * Pointage d'un relevé de solde : opérations de la période, coches enregistrées une à une, verrou.
 * Les appels partent un à la fois, dans l'ordre des clics : le dernier total reçu est donc toujours le bon.
 */
export function useReconciliation() {
    const store = useAccountsStore();
    const notifications = useNotificationsStore();

    const summary = ref<ReconciliationSummary | null>(null);
    const items = ref<ReconciliationItem[]>([]);
    const totalCount = ref(0);
    const error = ref<string | null>(null);
    /** Appels en cours ou en attente. */
    const pending = ref(0);

    let target: Target | null = null;
    let page = 1;
    let queue: Promise<void> = Promise.resolve();
    /** L'écran ne dit plus ce que dit le serveur : à relire quand plus rien n'attend. */
    let stale = false;
    /** Une coche ou un verrou a changé : la liste des relevés et celle des opérations l'apprennent à la fermeture. */
    let changed = false;

    function enqueue(task: (at: Target) => Promise<void>): Promise<void> {
        const at = target;
        if (!at) return Promise.resolve();
        pending.value += 1;
        queue = queue.then(async () => {
            try {
                await task(at);
            } catch (e: unknown) {
                if (at === target) error.value = getErrorMessage(e);
            } finally {
                pending.value -= 1;
            }
            if (stale && !pending.value && at === target) void enqueue(readFirstPage);
        });
        return queue;
    }

    async function readFirstPage(at: Target) {
        stale = false;
        const result = await store.loadReconciliation(at.accountPublicId, at.snapshotPublicId);
        if (at !== target) return;
        // Des coches faites pendant la lecture attendent leur tour : relire après elles, sans les effacer de l'écran.
        if (pending.value > 1) {
            stale = true;
            return;
        }
        page = 1;
        summary.value = result.summary;
        items.value = result.items;
        totalCount.value = result.totalCount;
    }

    async function readNextPage(at: Target) {
        const result = await store.loadReconciliation(at.accountPublicId, at.snapshotPublicId, page + 1);
        if (at !== target) return;
        page += 1;
        const known = new Set(items.value.map((item) => item.transactionPublicId));
        items.value = [...items.value, ...result.items.filter((item) => !known.has(item.transactionPublicId))];
        // Page vide : le serveur n'a plus rien, « Charger plus » disparaît.
        totalCount.value = result.items.length ? result.totalCount : items.value.length;
    }

    function write(send: (at: Target) => Promise<ReconciliationSummary>): Promise<void> {
        error.value = null;
        return enqueue(async (at) => {
            try {
                const next = await send(at);
                changed = true;
                if (at === target) summary.value = next;
            } catch (e: unknown) {
                // Verrou posé ou opération déplacée entre-temps par un co-détenteur : l'écran reprend l'état du serveur.
                stale = true;
                throw e;
            }
        });
    }

    /** La coche change tout de suite, le total suit la réponse. */
    function point(transactionPublicId: string, pointed: boolean): Promise<void> {
        const item = items.value.find((entry) => entry.transactionPublicId === transactionPublicId);
        if (!item || item.pointed === pointed) return Promise.resolve();
        item.pointed = pointed;
        return write((at) =>
            store.pointTransactions(at.accountPublicId, at.snapshotPublicId, { transactionPublicIds: [transactionPublicId], pointed })
        );
    }

    /** Toutes les opérations de la période, y compris celles qui ne sont pas encore affichées. */
    function pointAll(pointed: boolean): Promise<void> {
        for (const item of items.value) item.pointed = pointed;
        return write((at) => store.pointTransactions(at.accountPublicId, at.snapshotPublicId, { all: true, pointed }));
    }

    const lock = () => write((at) => store.lockReconciliation(at.accountPublicId, at.snapshotPublicId));
    const unlock = () => write((at) => store.unlockReconciliation(at.accountPublicId, at.snapshotPublicId));

    function open(accountPublicId: string, snapshotPublicId: string): Promise<void> {
        close();
        target = { accountPublicId, snapshotPublicId };
        summary.value = null;
        items.value = [];
        totalCount.value = 0;
        error.value = null;
        return enqueue(readFirstPage);
    }

    /** Les coches encore en attente partent quand même : elles sont cochées à l'écran. */
    function close() {
        const at = target;
        target = null;
        if (!at) return;
        void queue.then(() => {
            if (!changed) return;
            changed = false;
            notifications.dispatchLocalAccountChanged({ change: 'reconciliationUpdated', accountPublicId: at.accountPublicId });
        });
    }

    // Compte partagé : un co-détenteur pointe, verrouille ou change une opération pendant que l'écran est ouvert.
    const unsubscribe = notifications.subscribeToAccountChanged((payload) => {
        if (target && payload?.accountPublicId === target.accountPublicId) void enqueue(readFirstPage);
    });

    onScopeDispose(() => {
        unsubscribe();
        close();
    });

    return {
        summary,
        items,
        error,
        /** Première lecture en cours. */
        loading: computed(() => !summary.value && pending.value > 0),
        busy: computed(() => pending.value > 0),
        hasMore: computed(() => items.value.length > 0 && items.value.length < totalCount.value),
        open,
        close,
        loadMore: () => enqueue(readNextPage),
        point,
        pointAll,
        lock,
        unlock
    };
}
