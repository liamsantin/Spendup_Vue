import { demoDb, pageOf } from '@/features/demo/db';
import type { AppNotification, SnoozeDelay } from '@/features/notifications/types';
import { AppError } from '@/utils/errors/app-error';

/** Boîte de réception de la démo (`/api/notifications*`), reports compris. */
type DemoResult = { status: number; body: unknown };

/** Sécurité du compte et accès au dossier pour les proches : jamais reportables. */
const NEVER_SNOOZED = ['loginNewDevice', 'securityAlert', 'legacyAccess'];

const ok = (body: unknown): DemoResult => ({ status: 200, body });
const view = (item: AppNotification) => ({ ...item, canSnooze: !NEVER_SNOOZED.includes(item.type) });

/** Retour à l'heure des rappels : demain, dans trois jours ou lundi prochain. */
function returnDate(delay: SnoozeDelay): string {
    const date = new Date();
    const days = { tomorrow: 1, threeDays: 3, nextWeek: (8 - date.getDay()) % 7 || 7 }[delay];
    date.setDate(date.getDate() + days);
    date.setHours(demoDb().settings.reminderHour ?? 8, 0, 0, 0);
    return date.toISOString();
}

/** Reports échus : de nouveau en tête de boîte, non lus. */
function returnDue(): void {
    const db = demoDb();
    const now = new Date().toISOString();
    const due = db.notifications.filter((item) => item.snoozedUntil && item.snoozedUntil <= now);
    if (!due.length) return;
    for (const item of due) Object.assign(item, { snoozedUntil: null, isRead: false, readAt: null, createdAt: now });
    db.notifications = [...due, ...db.notifications.filter((item) => !due.includes(item))];
}

export function routeNotifications(method: string, path: string, query: URLSearchParams, body: unknown): DemoResult | null {
    if (!path.startsWith('/api/notifications')) return null;
    returnDue();
    const db = demoDb();
    const inbox = db.notifications.filter((item) => !item.snoozedUntil);
    const unread = inbox.filter((item) => !item.isRead);

    if (path === '/api/notifications/unread-count' && method === 'GET') return ok({ unreadCount: unread.length });
    if (path === '/api/notifications' && method === 'GET') {
        const snoozed = db.notifications.filter((item) => item.snoozedUntil).sort((a, b) => a.snoozedUntil!.localeCompare(b.snoozedUntil!));
        const page = pageOf((query.get('snoozed') === 'true' ? snoozed : inbox).map(view), query);
        return ok({ ...page, unreadCount: unread.length, snoozedCount: snoozed.length });
    }
    if (path === '/api/notifications' && method === 'DELETE') {
        const deletedCount = db.notifications.length;
        db.notifications = [];
        return ok({ deletedCount });
    }
    if (path === '/api/notifications/read-all' && method === 'POST') {
        const readAt = new Date().toISOString();
        for (const item of unread) Object.assign(item, { isRead: true, readAt });
        return ok({ markedCount: unread.length, unreadCount: 0 });
    }

    const [, id, action] = /^\/api\/notifications\/(\d+)\/(read|snooze)$/.exec(path) ?? [];
    const item = db.notifications.find((entry) => entry.id === Number(id));
    if (!item) throw new AppError('Notification introuvable.', 404);
    if (action === 'read' && !item.isRead) Object.assign(item, { isRead: true, readAt: new Date().toISOString() });
    if (action === 'snooze' && method === 'DELETE') Object.assign(item, { snoozedUntil: null, snoozedAt: null });
    if (action === 'snooze' && method === 'POST') {
        if (!view(item).canSnooze) throw new AppError('Cette notification ne peut pas être reportée.', 400);
        const { delay } = body as { delay: SnoozeDelay };
        Object.assign(item, { snoozedUntil: returnDate(delay), snoozedAt: new Date().toISOString() });
    }
    return ok(view(item));
}
