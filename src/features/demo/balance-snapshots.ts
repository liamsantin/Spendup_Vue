/** Démo : routes `/api/accounts/:id/balance-snapshots`, pointage compris. */
import type { Account, AccountBalanceSnapshot, PointTransactionsPayload, Reconciliation } from '@/features/accounts/types';
import { createPublicId, demoDb, pageOf } from '@/features/demo/db';
import {
    balanceAt,
    lockPeriod,
    newSnapshot,
    periodMovements,
    periodOf,
    releaseLockedPeriods,
    removeSnapshot,
    setMark,
    signedAmount,
    snapshotDay,
    snapshotsOf,
    summarizePeriod,
    unlockPeriod,
    type DemoBalanceSnapshot
} from '@/features/demo/reconciliation';
import { roundCents } from '@/features/exchange-rates/convert';
import { AppError } from '@/utils/errors/app-error';

type DemoResult = { status: number; body: unknown };
type SnapshotBody = { balance?: number; snapshotAt?: string; note?: string | null; unlockPeriod?: boolean };

const PATH = /^\/api\/accounts\/([^/]+)\/balance-snapshots(?:\/([^/]+)(\/reconciliation(?:\/(?:points|lock))?)?)?$/;
const MAX_POINTED = 500;

function ok(body: unknown): DemoResult {
    return { status: 200, body };
}

function invalid(message: string): never {
    throw new AppError(message, 400);
}

function notFound(message: string): never {
    throw new AppError(message, 404);
}

function toResponse(account: Account, snapshot: DemoBalanceSnapshot): AccountBalanceSnapshot {
    return { ...snapshot, computedBalance: balanceAt(demoDb(), account, snapshotDay(demoDb(), snapshot)) };
}

function readBody(body: unknown) {
    const { balance, snapshotAt, note } = (body ?? {}) as SnapshotBody;
    if (typeof balance !== 'number' || !Number.isFinite(balance)) invalid('Le solde est obligatoire.');
    const at = new Date(snapshotAt ?? '');
    if (Number.isNaN(at.getTime())) invalid('La date du relevé est obligatoire.');
    if (at.getTime() > Date.now() + 5 * 60_000) invalid('La date du relevé ne peut pas être dans le futur.');
    const trimmed = note?.trim() || null;
    if (trimmed && trimmed.length > 255) invalid('La note du relevé dépasse 255 caractères.');
    return { balance: roundCents(balance), snapshotAt: at.toISOString(), note: trimmed };
}

function create(account: Account, body: unknown): AccountBalanceSnapshot {
    const snapshot = newSnapshot({
        ...readBody(body),
        publicId: createPublicId(),
        accountPublicId: account.publicId,
        source: 'manual',
        createdAt: new Date().toISOString()
    });
    demoDb().balanceSnapshots.push(snapshot);
    return toResponse(account, snapshot);
}

function update(account: Account, snapshot: DemoBalanceSnapshot, body: unknown): AccountBalanceSnapshot {
    const db = demoDb();
    const next = readBody(body);
    if (next.balance !== snapshot.balance || snapshotDay(db, { ...snapshot, ...next }) !== snapshotDay(db, snapshot)) {
        releaseLockedPeriods(db, [], [snapshot.publicId], (body as SnapshotBody).unlockPeriod);
    }
    Object.assign(snapshot, next, { updatedAt: new Date().toISOString() });
    return toResponse(account, snapshot);
}

function reconciliation(account: Account, closing: DemoBalanceSnapshot, query: URLSearchParams): Reconciliation {
    const db = demoDb();
    const period = periodOf(db, account, closing);
    const items = periodMovements(db, account, period).map(({ tx, move }) => ({
        transactionPublicId: tx.publicId,
        operationDate: tx.operationDate,
        valueDate: tx.valueDate ?? null,
        label: tx.label,
        amount: signedAmount(move),
        pointed: !!move.pointedOn,
        carriedOver: !!period.from && tx.operationDate < period.from
    }));
    return { summary: summarizePeriod(db, account, period), ...pageOf(items, query) };
}

function point(account: Account, closing: DemoBalanceSnapshot, body: PointTransactionsPayload) {
    const db = demoDb();
    const ids = 'transactionPublicIds' in body ? [...new Set(body.transactionPublicIds)] : null;
    if (ids && !ids.length) invalid('Indiquez au moins une opération à pointer.');
    if (ids && ids.length > MAX_POINTED) invalid('Pointez au plus 500 opérations à la fois.');
    if (closing.lockedTo) invalid('Cette période est verrouillée : retirez le verrou avant de changer le pointage.');
    const period = periodOf(db, account, closing);
    const moves = periodMovements(db, account, period).filter(({ tx }) => !ids || ids.includes(tx.publicId));
    if (ids && moves.length !== ids.length) {
        invalid("Une opération n'est pas à pointer sur ce relevé : elle est hors de la période ou déjà pointée sur un autre relevé.");
    }
    for (const { move } of moves) setMark(move, body.pointed ? closing.publicId : null);
    return summarizePeriod(db, account, period);
}

function lock(account: Account, closing: DemoBalanceSnapshot) {
    const db = demoDb();
    if (!closing.lockedTo) {
        const period = periodOf(db, account, closing);
        if (summarizePeriod(db, account, period).difference !== 0) {
            invalid('Le total pointé ne correspond pas à l’écart entre les deux relevés : la période ne peut pas être verrouillée.');
        }
        lockPeriod(period, new Date().toISOString());
    }
    return summarizePeriod(db, account, periodOf(db, account, closing));
}

/** `null` si le chemin n'est pas celui d'un relevé de solde. */
export function routeBalanceSnapshots(method: string, path: string, query: URLSearchParams, body: unknown): DemoResult | null {
    const found = PATH.exec(path);
    if (!found) return null;
    const db = demoDb();
    const [, accountId, snapshotId, sub] = found;
    const account = db.accounts.find((item) => item.publicId === decodeURIComponent(accountId));
    if (!account) notFound('Compte introuvable.');
    if (method !== 'GET' && !account.isActive) invalid('Ce compte est archivé : restaurez-le d’abord.');

    if (!snapshotId) {
        if (method === 'GET') {
            const page = pageOf(snapshotsOf(db, account.publicId), query);
            return ok({ ...page, items: page.items.map((item) => toResponse(account, item)) });
        }
        return method === 'POST' ? ok(create(account, body)) : null;
    }

    const snapshot = snapshotsOf(db, account.publicId).find((item) => item.publicId === decodeURIComponent(snapshotId));
    if (!snapshot) notFound('Relevé de solde introuvable.');
    if (sub === '/reconciliation' && method === 'GET') return ok(reconciliation(account, snapshot, query));
    if (sub === '/reconciliation/points' && method === 'PUT') return ok(point(account, snapshot, body as PointTransactionsPayload));
    if (sub === '/reconciliation/lock' && method === 'POST') return ok(lock(account, snapshot));
    if (sub === '/reconciliation/lock' && method === 'DELETE') {
        unlockPeriod(snapshot);
        return ok(summarizePeriod(db, account, periodOf(db, account, snapshot)));
    }
    if (sub || (method !== 'PUT' && method !== 'DELETE')) return null;

    if (snapshot.source !== 'manual') invalid('Seuls les relevés manuels peuvent être modifiés ou supprimés.');
    if (method === 'PUT') return ok(update(account, snapshot, body));
    releaseLockedPeriods(db, [], [snapshot.publicId], query.get('unlockPeriod') === 'true');
    removeSnapshot(db, snapshot.publicId);
    return { status: 204, body: undefined };
}
