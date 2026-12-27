import { notificationsApi } from '@/features/notifications/api';
import type { AppNotification, SnoozeDelay } from '@/features/notifications/types';
import { getErrorMessage } from '@/utils/errors/app-error';
import type { NotificationsState } from '@/features/notifications/stores/internal/notifications-state';
import type { NotificationsNative } from '@/features/notifications/stores/internal/notifications-native';

/**
 * Actions REST de l’inbox notifications.
 * @param state État partagé du store.
 * @param native Helpers chips live (dismiss / clear).
 * @returns Les actions inbox.
 */
export function createNotificationsInbox(state: NotificationsState, native: NotificationsNative) {
    const {
        items,
        snoozedItems,
        snoozedCount,
        forgetSnoozed,
        page,
        pageSize,
        totalCount,
        loading,
        loadingMore,
        markingAll,
        clearingAll,
        inboxLoaded,
        error,
        hasMore,
        applyUnreadCount,
        upsertItem
    } = state;

    const { dismissLiveFriendChipsByNotificationId, clearLiveFriendChips } = native;

    /** Génération page-1 : ignore un append démarré avant un refresh. */
    let inboxListGen = 0;

    /**
     * Vide l’inbox locale après clear serveur / SignalR.
     * @param unread Compteur non lus à appliquer (défaut 0).
     */
    function applyInboxCleared(unread = 0) {
        inboxListGen += 1;
        applyUnreadCount(unread);
        items.value = [];
        snoozedItems.value = [];
        snoozedCount.value = 0;
        totalCount.value = 0;
        page.value = 1;
        loading.value = false;
        loadingMore.value = false;
        clearLiveFriendChips();
    }

    /** Récupère le badge non lus depuis l’API. */
    async function fetchUnreadCount() {
        const result = await notificationsApi.unreadCount();
        applyUnreadCount(result?.unreadCount ?? 0);
    }

    /**
     * Charge une page de l’inbox.
     * @param options Page et mode append.
     */
    async function loadInbox(options?: { page?: number; append?: boolean }) {
        const nextPage = options?.page ?? 1;
        const append = options?.append === true;
        const gen = append ? inboxListGen : ++inboxListGen;
        if (append) loadingMore.value = true;
        else loading.value = true;
        error.value = null;
        try {
            const result = await notificationsApi.list({
                page: nextPage,
                pageSize: pageSize.value
            });
            if (gen !== inboxListGen) return;
            const nextItems = Array.isArray(result?.items) ? result.items : [];
            if (append) {
                // Les notifs live sont préfixées : les pages offset se chevauchent → dédoublonnage par id.
                const seen = new Set(items.value.map((n) => n.id));
                items.value = [...items.value, ...nextItems.filter((n) => !seen.has(n.id))];
            } else {
                items.value = nextItems;
            }
            page.value = result?.page ?? nextPage;
            pageSize.value = result?.pageSize ?? pageSize.value;
            totalCount.value = result?.totalCount ?? nextItems.length;
            snoozedCount.value = result?.snoozedCount ?? 0;
            if (result?.unreadCount != null) applyUnreadCount(result.unreadCount);
            inboxLoaded.value = true;
        } catch (e: unknown) {
            if (gen === inboxListGen) {
                error.value = e instanceof Error ? e.message : String(e);
            }
            throw e;
        } finally {
            if (gen === inboxListGen) {
                loading.value = false;
                loadingMore.value = false;
            }
        }
    }

    /** Ouvre l’inbox (première page). */
    async function openInbox() {
        await loadInbox({ page: 1, append: false });
    }

    /** Charge la page suivante si disponible. */
    async function loadMore() {
        if (!hasMore.value || loading.value || loadingMore.value) return;
        await loadInbox({ page: page.value + 1, append: true });
    }

    /**
     * Marque une notification comme lue.
     * @param id Identifiant de la notification.
     */
    async function markRead(id: number) {
        // Lecture depuis le dropdown / inbox : retirer le chip live associé.
        dismissLiveFriendChipsByNotificationId(id);
        const updated = await notificationsApi.markRead(id);
        upsertItem(updated);
        try {
            await fetchUnreadCount();
        } catch {
            if (updated.isRead && state.unreadCount.value > 0) {
                applyUnreadCount(state.unreadCount.value - 1);
            }
        }
        return updated;
    }

    /** Notifications reportées, retour le plus proche d'abord (une page suffit : 50). */
    async function loadSnoozed() {
        const result = await notificationsApi.list({ snoozed: true, pageSize: 50 });
        snoozedItems.value = result.items;
        snoozedCount.value = result.totalCount;
    }

    /**
     * Reporte une notification : elle quitte la boîte jusqu'à la date rendue par l'API.
     * @returns La notification reportée.
     */
    async function snooze(id: number, delay: SnoozeDelay): Promise<AppNotification> {
        error.value = null;
        try {
            const snoozed = await notificationsApi.snooze(id, delay);
            dismissLiveFriendChipsByNotificationId(id);
            items.value = items.value.filter((item) => item.id !== id);
            totalCount.value = Math.max(0, totalCount.value - 1);
            snoozedCount.value += 1;
            snoozedItems.value = [...snoozedItems.value, snoozed].sort((a, b) =>
                (a.snoozedUntil ?? '').localeCompare(b.snoozedUntil ?? '')
            );
            await fetchUnreadCount().catch(() => undefined);
            return snoozed;
        } catch (e: unknown) {
            error.value = getErrorMessage(e);
            throw e;
        }
    }

    /** Remet tout de suite une notification reportée dans la boîte. */
    async function unsnooze(id: number) {
        await notificationsApi.unsnooze(id);
        forgetSnoozed(id);
        await openInbox();
    }

    /** Marque toutes les notifications comme lues. */
    async function markAllRead() {
        markingAll.value = true;
        error.value = null;
        try {
            const result = await notificationsApi.markAllRead();
            applyUnreadCount(result?.unreadCount ?? 0);
            items.value = items.value.map((n) => (n.isRead ? n : { ...n, isRead: true, readAt: n.readAt ?? new Date().toISOString() }));
            clearLiveFriendChips();
            return result;
        } catch (e: unknown) {
            error.value = e instanceof Error ? e.message : String(e);
            throw e;
        } finally {
            markingAll.value = false;
        }
    }

    /** Supprime toutes les notifications de l’inbox. */
    async function clearAll() {
        clearingAll.value = true;
        error.value = null;
        try {
            const result = await notificationsApi.deleteAll();
            applyInboxCleared(0);
            return result;
        } catch (e: unknown) {
            error.value = e instanceof Error ? e.message : String(e);
            throw e;
        } finally {
            clearingAll.value = false;
        }
    }

    return {
        applyInboxCleared,
        fetchUnreadCount,
        loadInbox,
        openInbox,
        loadMore,
        markRead,
        loadSnoozed,
        snooze,
        unsnooze,
        markAllRead,
        clearAll
    };
}

export type NotificationsInbox = ReturnType<typeof createNotificationsInbox>;
