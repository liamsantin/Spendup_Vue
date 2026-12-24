/**
 * Relevés de solde de la démo et pointage entre deux relevés : mêmes règles que l'API (`AccountReconciliation`,
 * `LockedPeriods`). Fonctions sur la base reçue en argument : elles servent aussi à fabriquer les données de départ.
 */
import { snapshotIsoToYmd } from '@/features/accounts/format';
import { PERIOD_LOCKED_CODE, type LockedPeriod } from '@/features/accounts/period-lock';
import type { Account, AccountBalanceSnapshot, ReconciliationSummary } from '@/features/accounts/types';
import type { DemoDb } from '@/features/demo/db';
import { DEMO_USER_PUBLIC_ID } from '@/features/demo/user';
import { roundCents } from '@/features/exchange-rates/convert';
import type { Transaction, TransactionMovement } from '@/features/transactions/types';
import { AppError } from '@/utils/errors/app-error';

/** Relevé de solde : la réponse de l'API, et le relevé qui ouvre sa période une fois celle-ci verrouillée. */
export interface DemoBalanceSnapshot extends AccountBalanceSnapshot {
    openingSnapshotPublicId: string | null;
}

/** Mouvement : le relevé sur lequel il est pointé, et l'identifiant de l'écriture chez la banque (relevé camt). */
export type DemoMovement = TransactionMovement & { pointedOn?: string | null; bankReference?: string | null };

/** Période fermée par un relevé de solde. */
export interface DemoPeriod {
    closing: DemoBalanceSnapshot;
    opening: DemoBalanceSnapshot | null;
    /** Premier jour ; `null` depuis l'ouverture du compte. */
    from: string | null;
    to: string;
    openingBalance: number;
    /** Premier jour proposé au pointage : plus tôt que `from` si les périodes précédentes sont verrouillées. */
    itemsFrom: string | null;
}

export function movementOn(tx: Pick<Transaction, 'movements'>, accountPublicId: string): DemoMovement | undefined {
    return tx.movements.find((move) => move.accountPublicId === accountPublicId);
}

export function signedAmount(move: TransactionMovement): number {
    const amount = move.amount ?? 0;
    return move.sens === 'credit' ? amount : -amount;
}

/**
 * Solde calculé en fin de journée ; sans jour, solde avant la première opération. Part du solde actuel : le solde initial des
 * comptes de démo ne tient pas compte de leurs opérations.
 */
export function balanceAt(db: DemoDb, account: Account, day: string | null): number {
    let balance = account.currentBalance ?? 0;
    for (const tx of db.transactions) {
        const move = movementOn(tx, account.publicId);
        if (move && (day == null || tx.operationDate > day)) balance -= signedAmount(move);
    }
    return roundCents(balance);
}

export function snapshotDay(db: DemoDb, snapshot: AccountBalanceSnapshot): string {
    return snapshotIsoToYmd(snapshot.snapshotAt, new Date(), db.settings.timezone);
}

/** Relevés du compte, du plus récent au plus ancien. */
export function snapshotsOf(db: DemoDb, accountPublicId: string): DemoBalanceSnapshot[] {
    return db.balanceSnapshots
        .filter((item) => item.accountPublicId === accountPublicId)
        .sort((a, b) => b.snapshotAt.localeCompare(a.snapshotAt) || b.createdAt.localeCompare(a.createdAt));
}

/** Relevé saisi ou importé par Sacha, période ouverte. N'est pas ajouté à la base. */
export function newSnapshot(
    values: Pick<DemoBalanceSnapshot, 'publicId' | 'accountPublicId' | 'balance' | 'snapshotAt' | 'source' | 'note' | 'createdAt'>
): DemoBalanceSnapshot {
    return {
        ...values,
        updatedAt: null,
        createdByUserPublicId: DEMO_USER_PUBLIC_ID,
        createdByDisplayName: 'Sacha Démo',
        createdByPhotoUrl: null,
        lockedAt: null,
        lockedFrom: null,
        lockedTo: null,
        openingSnapshotPublicId: null
    };
}

export function shiftDay(ymd: string, days: number): string {
    const date = new Date(`${ymd}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

/** Premier jour des périodes verrouillées qui se suivent jusqu'à ce relevé ; `null` si elles partent de l'ouverture du compte. */
function firstLockedDay(snapshots: DemoBalanceSnapshot[], last: DemoBalanceSnapshot): string | null {
    let first: string | null = null;
    let current: DemoBalanceSnapshot | undefined = last;
    while (current?.lockedTo) {
        first = current.lockedFrom ?? null;
        const opening: string | null = current.openingSnapshotPublicId;
        current = snapshots.find((item) => item.publicId === opening);
    }
    return first;
}

/** Période figée au verrouillage, sinon depuis le dernier relevé d'un jour antérieur. */
export function periodOf(db: DemoDb, account: Account, closing: DemoBalanceSnapshot): DemoPeriod {
    const snapshots = snapshotsOf(db, account.publicId);
    const to = closing.lockedTo ?? snapshotDay(db, closing);
    const opening = closing.lockedTo
        ? snapshots.find((item) => item.publicId === closing.openingSnapshotPublicId)
        : snapshots.find((item) => snapshotDay(db, item) < to);
    const openFrom = opening ? shiftDay(snapshotDay(db, opening), 1) : null;
    const from = closing.lockedTo ? (closing.lockedFrom ?? null) : openFrom;
    return {
        closing,
        opening: opening ?? null,
        from,
        to,
        openingBalance: opening?.balance ?? balanceAt(db, account, null),
        itemsFrom: opening?.lockedTo ? firstLockedDay(snapshots, opening) : from
    };
}

/** Opérations de l'écran, de la plus ancienne à la plus récente : pointées sur ce relevé, ou sur aucun jusqu'à la clôture. */
export function periodMovements(db: DemoDb, account: Account, period: DemoPeriod): { tx: Transaction; move: DemoMovement }[] {
    return db.transactions
        .flatMap((tx) => {
            const move = movementOn(tx, account.publicId);
            return move ? [{ tx, move }] : [];
        })
        .filter(({ tx, move }) =>
            move.pointedOn
                ? move.pointedOn === period.closing.publicId
                : tx.operationDate <= period.to && (!period.itemsFrom || tx.operationDate >= period.itemsFrom)
        )
        .sort((a, b) => a.tx.operationDate.localeCompare(b.tx.operationDate) || a.tx.createdAt.localeCompare(b.tx.createdAt));
}

export function summarizePeriod(db: DemoDb, account: Account, period: DemoPeriod): ReconciliationSummary {
    const moves = periodMovements(db, account, period).map(({ move }) => move);
    const pointed = moves.filter((move) => move.pointedOn);
    const unpointed = moves.filter((move) => !move.pointedOn);
    const total = (items: DemoMovement[]) => roundCents(items.reduce((sum, move) => sum + signedAmount(move), 0));
    const expectedTotal = roundCents(period.closing.balance - period.openingBalance);
    return {
        accountPublicId: account.publicId,
        balanceSnapshotPublicId: period.closing.publicId,
        openingSnapshotPublicId: period.opening?.publicId ?? null,
        currency: account.currency,
        from: period.from,
        to: period.to,
        openingBalance: period.openingBalance,
        closingBalance: period.closing.balance,
        expectedTotal,
        pointedTotal: total(pointed),
        difference: roundCents(expectedTotal - total(pointed)),
        pointedCount: pointed.length,
        unpointedCount: unpointed.length,
        unpointedTotal: total(unpointed),
        lockedAt: period.closing.lockedAt ?? null
    };
}

/** Pointe un mouvement sur un relevé, ou retire son pointage. */
export function setMark(move: DemoMovement, snapshotPublicId: string | null): void {
    move.pointedOn = snapshotPublicId;
    move.pointed = snapshotPublicId != null;
}

/** Retire un relevé et le pointage de ses opérations. */
export function removeSnapshot(db: DemoDb, snapshotPublicId: string): void {
    for (const tx of db.transactions) {
        for (const move of tx.movements as DemoMovement[]) if (move.pointedOn === snapshotPublicId) setMark(move, null);
    }
    db.balanceSnapshots = db.balanceSnapshots.filter((item) => item.publicId !== snapshotPublicId);
}

export function lockPeriod(period: DemoPeriod, at: string): void {
    Object.assign(period.closing, {
        lockedAt: at,
        lockedFrom: period.from,
        lockedTo: period.to,
        openingSnapshotPublicId: period.opening?.publicId ?? null
    });
}

/** Rouvre la période ; ses opérations restent pointées. */
export function unlockPeriod(closing: DemoBalanceSnapshot): void {
    Object.assign(closing, { lockedAt: null, lockedFrom: null, lockedTo: null, openingSnapshotPublicId: null });
}

/** Un compte touché à une date, et le relevé sur lequel l'écriture est pointée s'il y en a un. */
export interface PeriodTouch {
    accountPublicId: string;
    date: string;
    pointedOn?: string | null;
}

export function touchesOf(tx: Pick<Transaction, 'movements'>, date: string): PeriodTouch[] {
    return tx.movements.map((move: DemoMovement) => ({ accountPublicId: move.accountPublicId, date, pointedOn: move.pointedOn }));
}

/** Retire le verrou des périodes touchées, ou refuse (`409`) sans confirmation. À appeler avant d'écrire. */
export function releaseLockedPeriods(
    db: DemoDb,
    touches: readonly PeriodTouch[],
    snapshotIds: readonly string[],
    confirmed: boolean | undefined
): void {
    const covers = (closing: DemoBalanceSnapshot, day: string) =>
        !!closing.lockedTo && day <= closing.lockedTo && (!closing.lockedFrom || day >= closing.lockedFrom);
    const touched = db.balanceSnapshots
        .filter(
            (closing) =>
                closing.lockedTo &&
                (snapshotIds.includes(closing.publicId) ||
                    snapshotIds.includes(closing.openingSnapshotPublicId ?? '') ||
                    touches.some(
                        (touch) =>
                            touch.pointedOn === closing.publicId ||
                            (touch.accountPublicId === closing.accountPublicId && covers(closing, touch.date))
                    ))
        )
        .sort((a, b) => (a.lockedTo ?? '').localeCompare(b.lockedTo ?? ''));
    if (touched.length && confirmed !== true) {
        const periods = touched.map(
            (closing): LockedPeriod => ({
                accountPublicId: closing.accountPublicId,
                balanceSnapshotPublicId: closing.publicId,
                from: closing.lockedFrom ?? null,
                to: closing.lockedTo ?? ''
            })
        );
        throw new AppError(
            'Cette opération touche une période pointée et verrouillée. Confirmez pour continuer : le verrou sera retiré.',
            409,
            PERIOD_LOCKED_CODE,
            { periods }
        );
    }
    touched.forEach(unlockPeriod);
}

/** Dernier jour du mois de `ymd`, décalé de `months` mois. */
function monthEnd(ymd: string, months: number): string {
    const [year, month] = ymd.split('-').map(Number);
    return new Date(Date.UTC(year, month + months, 0)).toISOString().slice(0, 10);
}

/**
 * Compte courant de Sacha : fin des deux derniers mois, le dernier pointé et verrouillé, puis un solde relevé en cours de
 * mois, encore à pointer. Soldes calculés sur les opérations déjà décalées au mois courant.
 */
export function seedBalanceSnapshots(db: DemoDb): void {
    const account = db.accounts.find((item) => item.publicId === 'ACCCOUR');
    const days = [...new Set(db.transactions.filter((tx) => movementOn(tx, 'ACCCOUR')).map((tx) => tx.operationDate))].sort();
    const last = days.at(-1);
    if (!account || !last) return;
    const inMonth = days.filter((day) => day.slice(0, 7) === last.slice(0, 7));
    const middle = inMonth.length > 1 ? [inMonth[Math.floor((inMonth.length - 1) / 2)]] : [];
    db.balanceSnapshots = [monthEnd(last, -2), monthEnd(last, -1), ...middle].map((day, index) =>
        newSnapshot({
            publicId: `SNP000${index + 1}`,
            accountPublicId: account.publicId,
            balance: balanceAt(db, account, day),
            snapshotAt: `${day}T12:00:00.000Z`,
            source: 'manual',
            note: null,
            createdAt: `${day}T12:00:00.000Z`
        })
    );
    const period = periodOf(db, account, db.balanceSnapshots[1]);
    for (const { move } of periodMovements(db, account, period)) setMark(move, period.closing.publicId);
    lockPeriod(period, period.closing.snapshotAt);
}
