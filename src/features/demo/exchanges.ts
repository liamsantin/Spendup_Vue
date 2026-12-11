import type { ExchangeAck, ExchangeEntry, ExchangeKind, ExchangePerson, ExchangeThread } from '@/features/exchanges/types';
import { EXCHANGE_ACKS } from '@/features/exchanges/types';
import type { SharedDebt } from '@/features/shared-debts/types';
import { AppError } from '@/utils/errors/app-error';
import { createPublicId, demoDb, pageOf } from '@/features/demo/db';

/** Durée de vie d’une entrée du fil (roadmap Échanges, D7). */
const RETENTION_DAYS = 30;
const DAY_MS = 24 * 3600 * 1000;

type Result = { status: number; body: unknown } | null;
const ok = (body: unknown): Result => ({ status: 200, body });

/** Fil de démo : Marc a déclaré avoir remboursé 20 CHF du restaurant (même dette que `SHDMARC`). */
export function seedDemoExchanges(): ExchangeEntry[] {
    return [signal('EXCMARC', 'repaymentDeclared', 'received', 'FRDMARC', 'SHDMARC', 'Restaurant', 20, 'CHF', '2026-11-28T18:00:00.000Z')];
}

function signal(
    publicId: string,
    kind: ExchangeKind,
    direction: ExchangeEntry['direction'],
    withUserPublicId: string,
    sharedDebtPublicId: string,
    label: string,
    amount: number,
    currency: string,
    createdAt: string
): ExchangeEntry {
    return {
        publicId,
        kind,
        status: 'sent',
        direction,
        withUserPublicId,
        note: null,
        debt: { sharedDebtPublicId, label, amount, currency },
        ack: null,
        ackAt: null,
        canAck: direction === 'received',
        createdAt,
        respondedAt: null,
        expiresAt: null,
        erasesAt: new Date(Date.parse(createdAt) + RETENTION_DAYS * DAY_MS).toISOString()
    };
}

/** Écrit l’entrée d’un signal de dette rejoué en démo (rappel, déclaration, contestation), comme l’API. */
export function recordDemoDebtSignal(kind: 'debtReminder' | 'repaymentDeclared' | 'repaymentContested', debt: SharedDebt, amount: number) {
    const direction =
        kind === 'repaymentDeclared' ? (debt.role === 'debtor' ? 'sent' : 'received') : debt.role === 'creditor' ? 'sent' : 'received';
    demoDb().exchanges.unshift(
        signal(
            createPublicId(),
            kind,
            direction,
            debt.counterpart.publicId,
            debt.publicId,
            debt.label,
            amount,
            debt.currency,
            new Date().toISOString()
        )
    );
}

function person(userPublicId: string): ExchangePerson | null {
    const db = demoDb();
    const friend = db.friendsDirectory.find((item) => item.userPublicId === userPublicId);
    const isFriend = friend?.status === 'accepted';
    const isHouseholdMember = !!db.family?.members.some((m) => m.userPublicId === userPublicId && m.status === 'active');
    if (!friend || friend.status === 'blocked') return null;
    return {
        publicId: userPublicId,
        username: friend.username,
        firstName: friend.firstName,
        name: friend.name,
        profilePicture: friend.profilePicture,
        nickname: isFriend ? friend.nickname : null,
        isFriend,
        isHouseholdMember,
        canExchange: isFriend || isHouseholdMember
    };
}

function thread(withUserPublicId: string, query: URLSearchParams): ExchangeThread {
    const db = demoDb();
    const who = person(withUserPublicId);
    const entries = db.exchanges
        .filter((entry) => entry.withUserPublicId === withUserPublicId)
        .map((entry) => ({ ...entry, canAck: entry.direction === 'received' && !!who?.canExchange }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!who || (!who.canExchange && !entries.length)) throw new AppError('Personne introuvable.', 404);

    const open = db.sharedDebts.filter(
        (debt) =>
            debt.counterpart.publicId === withUserPublicId && (debt.status === 'aRembourser' || debt.status === 'partiellementRemboursee')
    );
    const byCurrency = new Map<string, number>();
    open.forEach((debt) => {
        const signed = debt.role === 'creditor' ? debt.remainingAmount : -debt.remainingAmount;
        byCurrency.set(debt.currency, (byCurrency.get(debt.currency) ?? 0) + signed);
    });
    const paged = pageOf(entries, query, 20);
    return {
        person: who,
        openDebtBalance: [...byCurrency.entries()].map(([currency, net]) => ({ currency, net: Math.round(net * 100) / 100 })),
        openDebtCount: open.length,
        shareCount: 0,
        retentionDays: RETENTION_DAYS,
        ...paged
    };
}

function ack(exchangePublicId: string, body: unknown): ExchangeEntry {
    const entry = demoDb().exchanges.find((item) => item.publicId === exchangePublicId);
    if (!entry) throw new AppError('Échange introuvable.', 404);
    if (entry.direction !== 'received') throw new AppError('Seul le destinataire peut répondre à cette entrée.', 400);
    const raw = (body ?? {}) as Record<string, unknown>;
    const value = raw.ack == null || raw.ack === '' ? null : String(raw.ack);
    if (value !== null && !(EXCHANGE_ACKS as readonly string[]).includes(value)) throw new AppError('Valeur invalide pour ack.', 400);
    entry.ack = value as ExchangeAck | null;
    entry.ackAt = value ? new Date().toISOString() : null;
    return { ...entry };
}

function summary() {
    const db = demoDb();
    const counts = new Map<string, number>();
    db.sharedDebts
        .filter((debt) => debt.role === 'creditor' && debt.declaredRepayment)
        .forEach((debt) => counts.set(debt.counterpart.publicId, (counts.get(debt.counterpart.publicId) ?? 0) + 1));
    return {
        items: [...counts.entries()].map(([userPublicId, repaymentsToConfirm]) => ({ userPublicId, pendingCount: 0, repaymentsToConfirm }))
    };
}

/** `/api/exchanges` rejoué en mémoire (roadmap Échanges, phase 2). */
export function routeExchanges(method: string, path: string, query: URLSearchParams, body: unknown): Result {
    if (path !== '/api/exchanges' && !path.startsWith('/api/exchanges/')) return null;
    if (path === '/api/exchanges' && method === 'GET') return ok(thread(String(query.get('with') ?? ''), query));
    if (path === '/api/exchanges/pending' && method === 'GET') return ok({ items: [] });
    if (path === '/api/exchanges/summary' && method === 'GET') return ok(summary());
    const ackMatch = /^\/api\/exchanges\/([^/]+)\/ack$/.exec(path);
    if (ackMatch && method === 'PUT') return ok(ack(decodeURIComponent(ackMatch[1]), body));
    throw new AppError('Échange introuvable.', 404);
}
