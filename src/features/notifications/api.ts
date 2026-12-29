import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import { normalizeAppNotification, normalizeNotificationsListResult } from '@/features/notifications/normalize';
import type {
    AppNotification,
    DeleteAllNotificationsResult,
    MarkAllReadResult,
    NotificationsListQuery,
    NotificationsListResult,
    SnoozeDelay,
    UnreadCountResult
} from '@/features/notifications/types';

function toQuery(params: NotificationsListQuery): string {
    const search = new URLSearchParams();
    if (params.page != null) search.set('page', String(params.page));
    if (params.pageSize != null) search.set('pageSize', String(params.pageSize));
    if (params.unreadOnly != null) search.set('unreadOnly', String(params.unreadOnly));
    if (params.snoozed) search.set('snoozed', 'true');
    const qs = search.toString();
    return qs ? `?${qs}` : '';
}

function requireNotification(raw: unknown): AppNotification {
    const normalized = normalizeAppNotification(raw);
    if (!normalized) throw new Error('Invalid notification payload');
    return normalized;
}

/** `GET/POST/DELETE /api/notifications*` — JWT requis. */
export const notificationsApi = {
    async list(params: NotificationsListQuery = {}): Promise<NotificationsListResult> {
        const raw = await fetchWrapper.get(`/api/notifications${toQuery(params)}`);
        return normalizeNotificationsListResult(raw);
    },

    unreadCount() {
        return fetchWrapper.get('/api/notifications/unread-count') as Promise<UnreadCountResult>;
    },

    async markRead(id: number): Promise<AppNotification> {
        return requireNotification(await fetchWrapper.post(`/api/notifications/${id}/read`));
    },

    async snooze(id: number, delay: SnoozeDelay): Promise<AppNotification> {
        return requireNotification(await fetchWrapper.post(`/api/notifications/${id}/snooze`, { delay }));
    },

    /** Remet tout de suite une notification reportée dans la boîte. */
    async unsnooze(id: number): Promise<AppNotification> {
        return requireNotification(await fetchWrapper.delete(`/api/notifications/${id}/snooze`));
    },

    markAllRead() {
        return fetchWrapper.post('/api/notifications/read-all') as Promise<MarkAllReadResult>;
    },

    deleteAll() {
        return fetchWrapper.delete('/api/notifications') as Promise<DeleteAllNotificationsResult>;
    }
};
