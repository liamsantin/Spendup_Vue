import { useNotificationsStore } from '@/features/notifications';
import { isTransactionAccountChange, parseAccountChangedPayload } from '@/features/notifications/normalize';
import type { AccountChangedPayload } from '@/features/notifications';
import { useAssetsStore } from '@/features/assets/stores/assets-store';
import { useTagsStore } from '@/features/tags/stores/tags-store';
import type { TransactionsCrud } from '@/features/transactions/stores/internal/transactions-crud';
import type { TransactionsState } from '@/features/transactions/stores/internal/transactions-state';

type RealtimeDeps = Pick<TransactionsCrud, 'refetchActive' | 'refreshAccountBalances'>;

/**
 * Abonnement SignalR `accountChanged` pour invalider les transactions (et les soldes).
 */
export function createTransactionsRealtime(state: TransactionsState, deps: RealtimeDeps) {
    const { removeByAccount, stripTag, stripAsset, initialized, invalidateAllLists } = state;
    const { refetchActive, refreshAccountBalances } = deps;

    let unsubscribeAccountChanged: (() => void) | null = null;
    let unsubscribeTagDeleted: (() => void) | null = null;
    let unsubscribeAssetDeleted: (() => void) | null = null;
    let refreshScheduled = false;
    const pendingAccountIds = new Set<string>();

    function flushPendingRefresh() {
        refreshScheduled = false;
        const ids = [...pendingAccountIds];
        pendingAccountIds.clear();
        if (!ids.length) return;
        invalidateAllLists();
        if (initialized.value) {
            void refetchActive(true);
        }
        void refreshAccountBalances(ids);
    }

    function scheduleRefresh(accountPublicId: string) {
        pendingAccountIds.add(accountPublicId);
        if (refreshScheduled) return;
        refreshScheduled = true;
        queueMicrotask(flushPendingRefresh);
    }

    function handleAccountChanged(payload: AccountChangedPayload) {
        const parsed = parseAccountChangedPayload(payload);
        if (!parsed) return;
        const { change, accountPublicId } = parsed;

        if (change === 'revoked') {
            removeByAccount(accountPublicId);
            invalidateAllLists();
            if (initialized.value) {
                void refetchActive(true);
            }
            return;
        }

        // Pointage d'un relevé : seule la mention « Pointée » change, relue à la prochaine ouverture de la liste.
        if (change === 'reconciliationUpdated') {
            invalidateAllLists();
            return;
        }

        if (isTransactionAccountChange(change)) {
            scheduleRefresh(accountPublicId);
        }
    }

    function ensureRealtimeBridge() {
        if (!unsubscribeAccountChanged) {
            const notifications = useNotificationsStore();
            unsubscribeAccountChanged = notifications.subscribeToAccountChanged(handleAccountChanged);
        }
        if (!unsubscribeTagDeleted) {
            unsubscribeTagDeleted = useTagsStore().subscribeToDeleted((publicId) => {
                stripTag(publicId);
            });
        }
        if (!unsubscribeAssetDeleted) {
            unsubscribeAssetDeleted = useAssetsStore().subscribeToDeleted((publicId) => {
                stripAsset(publicId);
            });
        }
    }

    function onAuthenticatedSession() {
        ensureRealtimeBridge();
    }

    function teardownRealtimeBridge() {
        unsubscribeAccountChanged?.();
        unsubscribeAccountChanged = null;
        unsubscribeTagDeleted?.();
        unsubscribeTagDeleted = null;
        unsubscribeAssetDeleted?.();
        unsubscribeAssetDeleted = null;
        pendingAccountIds.clear();
        refreshScheduled = false;
    }

    return {
        ensureRealtimeBridge,
        onAuthenticatedSession,
        teardownRealtimeBridge,
        handleAccountChanged
    };
}

export type TransactionsRealtime = ReturnType<typeof createTransactionsRealtime>;
