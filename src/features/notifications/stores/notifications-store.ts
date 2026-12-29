import { defineStore } from 'pinia';
import { watch } from 'vue';
import { i18n } from '@/plugins/i18n';
import {
    createNotificationsState,
    createNotificationsNative,
    createNotificationsInbox,
    createNotificationsHub,
    createNotificationsLifecycle,
    type LiveFriendChip
} from '@/features/notifications/stores/internal';

export type { LiveFriendChip };

/**
 * Façade Pinia du store notifications : inbox, hub SignalR, chips live et cycle de vie.
 */
export const useNotificationsStore = defineStore('notifications', () => {
    const state = createNotificationsState();
    const native = createNotificationsNative(state);
    const inbox = createNotificationsInbox(state, native);
    const hub = createNotificationsHub(state, {
        pushLiveFriendChip: native.pushLiveFriendChip,
        maybeShowNativeOsNotification: native.maybeShowNativeOsNotification,
        applyInboxCleared: inbox.applyInboxCleared,
        fetchUnreadCount: inbox.fetchUnreadCount,
        loadInbox: inbox.loadInbox
    });
    // Les textes sont traduits par l'API à la lecture (Accept-Language) : un changement de langue recharge l'inbox déjà affichée.
    watch(
        () => i18n.global.locale.value,
        () => {
            if (state.inboxLoaded.value) void inbox.loadInbox({ page: 1, append: false });
        }
    );
    const lifecycle = createNotificationsLifecycle(state, {
        clearLiveFriendChips: native.clearLiveFriendChips,
        fetchUnreadCount: inbox.fetchUnreadCount,
        wireHubHandlers: hub.wireHubHandlers,
        startHub: hub.startHub,
        stopHub: hub.stopHub,
        resetHubFlags: hub.resetHubFlags
    });

    return {
        items: state.items,
        snoozedItems: state.snoozedItems,
        snoozedCount: state.snoozedCount,
        unreadCount: state.unreadCount,
        page: state.page,
        pageSize: state.pageSize,
        totalCount: state.totalCount,
        loading: state.loading,
        loadingMore: state.loadingMore,
        markingAll: state.markingAll,
        clearingAll: state.clearingAll,
        inboxLoaded: state.inboxLoaded,
        error: state.error,
        hubConnected: state.hubConnected,
        liveFriendChips: state.liveFriendChips,
        hasUnread: state.hasUnread,
        badgeContent: state.badgeContent,
        hasMore: state.hasMore,
        hasItems: state.hasItems,
        subscribeToFriendNotifications: hub.subscribeToFriendNotifications,
        subscribeToAccountShareNotifications: hub.subscribeToAccountShareNotifications,
        subscribeToFriendshipChanged: hub.subscribeToFriendshipChanged,
        subscribeToAccountChanged: hub.subscribeToAccountChanged,
        subscribeToCategoryChanged: hub.subscribeToCategoryChanged,
        subscribeToTagChanged: hub.subscribeToTagChanged,
        subscribeToTierChanged: hub.subscribeToTierChanged,
        subscribeToRecurringExpenseChanged: hub.subscribeToRecurringExpenseChanged,
        subscribeToRecurringIncomeChanged: hub.subscribeToRecurringIncomeChanged,
        subscribeToBudgetChanged: hub.subscribeToBudgetChanged,
        subscribeToSavingsGoalChanged: hub.subscribeToSavingsGoalChanged,
        subscribeToImportChanged: hub.subscribeToImportChanged,
        subscribeToImportTemplateChanged: hub.subscribeToImportTemplateChanged,
        subscribeToAssetChanged: hub.subscribeToAssetChanged,
        subscribeToLiabilityChanged: hub.subscribeToLiabilityChanged,
        subscribeToContractChanged: hub.subscribeToContractChanged,
        subscribeToPersonalLoanChanged: hub.subscribeToPersonalLoanChanged,
        subscribeToSharedDebtChanged: hub.subscribeToSharedDebtChanged,
        subscribeToExchangeChanged: hub.subscribeToExchangeChanged,
        subscribeToCalendarRsvpChanged: hub.subscribeToCalendarRsvpChanged,
        subscribeToResync: hub.subscribeToResync,
        dispatchLocalAccountChanged: hub.dispatchLocalAccountChanged,
        dispatchLocal: hub.dispatchLocal,
        dismissLiveFriendChip: native.dismissLiveFriendChip,
        dismissLiveFriendChipsByNotificationId: native.dismissLiveFriendChipsByNotificationId,
        holdLiveFriendChips: native.holdLiveFriendChips,
        releaseLiveFriendChips: native.releaseLiveFriendChips,
        fetchUnreadCount: inbox.fetchUnreadCount,
        loadInbox: inbox.loadInbox,
        openInbox: inbox.openInbox,
        loadMore: inbox.loadMore,
        markRead: inbox.markRead,
        loadSnoozed: inbox.loadSnoozed,
        snooze: inbox.snooze,
        unsnooze: inbox.unsnooze,
        markAllRead: inbox.markAllRead,
        clearAll: inbox.clearAll,
        syncRealtimePreference: lifecycle.syncRealtimePreference,
        onAuthenticatedSession: lifecycle.onAuthenticatedSession,
        reset: lifecycle.reset
    };
});
