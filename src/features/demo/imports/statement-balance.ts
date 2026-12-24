/**
 * Import d'un relevé camt en démo : le solde de clôture devient un relevé de solde du compte, et les écritures du fichier y
 * sont pointées. Portage de `ImportStatementBalance` et `ImportStatementPointing` de l'API.
 */
import { ymdToSnapshotIso } from '@/features/accounts/format';
import type { Account } from '@/features/accounts/types';
import type { ImportStatement } from '@/features/imports/types';
import { createPublicId, localYmd, type DemoDb } from '@/features/demo/db';
import type { DemoImportLine } from '@/features/demo/imports/analysis';
import {
    movementOn,
    newSnapshot,
    periodOf,
    setMark,
    signedAmount,
    snapshotDay,
    snapshotsOf,
    type DemoBalanceSnapshot
} from '@/features/demo/reconciliation';
import { roundCents } from '@/features/exchange-rates/convert';

/** Relevé de clôture : celui du même montant que le compte a déjà ce jour-là, sinon un nouveau. Rien si la clôture est à venir. */
export function keepClosingBalance(
    db: DemoDb,
    account: Account,
    statement: ImportStatement
): { snapshot: DemoBalanceSnapshot; created: boolean } | null {
    const { closingBalance, closingDate } = statement;
    const now = new Date();
    if (closingBalance == null || !closingDate || closingDate > localYmd(now)) return null;
    const known = snapshotsOf(db, account.publicId).find(
        (item) => item.balance === closingBalance && snapshotDay(db, item) === closingDate
    );
    if (known) return { snapshot: known, created: false };
    const snapshot = newSnapshot({
        publicId: createPublicId(),
        accountPublicId: account.publicId,
        balance: closingBalance,
        snapshotAt: ymdToSnapshotIso(closingDate, now, db.settings.timezone),
        source: 'bank_import',
        note: null,
        createdAt: now.toISOString()
    });
    db.balanceSnapshots.push(snapshot);
    return { snapshot, created: true };
}

/**
 * Pointe les transactions des écritures du relevé, créées par l'import ou reconnues comme doublon et ignorées. Laisse de
 * côté un montant corrigé et une transaction déjà pointée. À appeler avant l'oubli des valeurs d'origine.
 */
export function pointStatementLines(db: DemoDb, account: Account, closing: DemoBalanceSnapshot, lines: DemoImportLine[]): number {
    if (closing.lockedTo) return 0;
    const { from, to } = periodOf(db, account, closing);
    let pointed = 0;
    for (const line of lines) {
        const id = line.transactionPublicId ?? (line.status === 'ignoree' ? line.duplicateOfTransactionPublicId : null);
        const day = line.original?.operationDate;
        if (!id || !day || day > to || (from && day < from)) continue;
        const tx = db.transactions.find((item) => item.publicId === id);
        const move = tx && movementOn(tx, account.publicId);
        if (!move || move.pointedOn || roundCents(signedAmount(move)) !== line.original?.amount) continue;
        setMark(move, closing.publicId);
        pointed += 1;
    }
    return pointed;
}
