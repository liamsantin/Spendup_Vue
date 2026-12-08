import { AppError } from '@/utils/errors/app-error';
import type { DemoDb } from '@/features/demo/db';
import type { TransactionInternalTransfer, InternalTransferLeg } from '@/features/transactions/internal-transfers';
import type { Transaction } from '@/features/transactions/types';

/**
 * Corrections des flux du mode démo, mêmes règles que l'API (C-F2, C-F5) :
 * - les deux jambes d'un virement interne ne sont ni une dépense ni un revenu ;
 * - la part reliée d'un remboursement n'est pas un revenu : elle réduit la dépense de la catégorie de la facture,
 *   le jour où le remboursement arrive.
 */

/** Écart de dates de la détection automatique, et de la proposition manuelle (jours). */
const AUTO_WINDOW_DAYS = 3;
const CANDIDATE_WINDOW_DAYS = 7;

type Tx = DemoDb['transactions'][number];

function dayNumber(ymd: string): number {
    return Math.round(Date.parse(`${ymd}T00:00:00Z`) / 86_400_000);
}

function accountOf(tx: Tx): string | null {
    return tx.movements.length === 1 ? (tx.movements[0]?.accountPublicId ?? null) : null;
}

function find(db: DemoDb, id: string): Tx {
    const tx = db.transactions.find((row) => row.publicId === id);
    if (!tx) throw new AppError('Transaction introuvable.', 404);
    return tx;
}

/** Contrepartie vivante d'une jambe reliée : une dépense et un revenu de même montant et même devise. */
export function internalCounterpart(
    db: DemoDb,
    tx: Pick<Transaction, 'type' | 'amount' | 'currency' | 'internalTransferPublicId'>
): Tx | null {
    if (!tx.internalTransferPublicId) return null;
    const other = db.transactions.find((row) => row.publicId === tx.internalTransferPublicId);
    if (!other || other.amount !== tx.amount || other.currency !== tx.currency) return null;
    const pair = new Set([tx.type, other.type]);
    return pair.has('depense') && pair.has('revenu') ? other : null;
}

/** Parts reliées d'un remboursement, avec la catégorie de la facture. */
export function reimbursementParts(
    db: DemoDb,
    tx: Pick<Transaction, 'publicId' | 'type'>
): { amount: number; categoryPublicId: string | null }[] {
    if (tx.type !== 'revenu') return [];
    return db.reimbursementLinks
        .filter((link) => link.reimbursementPublicId === tx.publicId)
        .map((link) => {
            const invoice = db.transactions.find((row) => row.publicId === link.invoicePublicId);
            return invoice?.type === 'depense' ? { amount: link.amount, categoryPublicId: invoice.categoryPublicId ?? null } : null;
        })
        .filter((part): part is { amount: number; categoryPublicId: string | null } => part !== null);
}

function matches(debit: Tx, credit: Tx, windowDays: number): boolean {
    const debitAccount = accountOf(debit);
    const creditAccount = accountOf(credit);
    return (
        debit.type === 'depense' &&
        credit.type === 'revenu' &&
        !!debitAccount &&
        !!creditAccount &&
        debitAccount !== creditAccount &&
        debit.amount != null &&
        debit.amount === credit.amount &&
        debit.currency === credit.currency &&
        Math.abs(dayNumber(debit.operationDate) - dayNumber(credit.operationDate)) <= windowDays
    );
}

function unlinkedOwnLegs(db: DemoDb): Tx[] {
    const owned = new Set(db.accounts.filter((account) => account.isOwned).map((account) => account.publicId));
    return db.transactions.filter(
        (tx) => (tx.type === 'depense' || tx.type === 'revenu') && !internalCounterpart(db, tx) && owned.has(accountOf(tx) ?? '')
    );
}

function setLink(db: DemoDb, debit: Tx, credit: Tx) {
    for (const tx of [debit, credit]) {
        const previous = tx.internalTransferPublicId ? db.transactions.find((row) => row.publicId === tx.internalTransferPublicId) : null;
        if (previous && previous.internalTransferPublicId === tx.publicId) previous.internalTransferPublicId = null;
    }
    debit.internalTransferPublicId = credit.publicId;
    credit.internalTransferPublicId = debit.publicId;
}

/** Relie les paires sans ambiguïté des comptes possédés ; avec `seeds`, seules celles qui en contiennent une. */
export function detectInternalTransfers(db: DemoDb, seeds?: ReadonlySet<string>): number {
    const legs = unlinkedOwnLegs(db);
    const credits = legs.filter((tx) => tx.type === 'revenu');
    const matchesByDebit = legs
        .filter((tx) => tx.type === 'depense')
        .map((debit) => ({ debit, credits: credits.filter((credit) => matches(debit, credit, AUTO_WINDOW_DAYS)) }));
    const creditCounts = new Map<string, number>();
    for (const { credits: found } of matchesByDebit) {
        for (const credit of found) creditCounts.set(credit.publicId, (creditCounts.get(credit.publicId) ?? 0) + 1);
    }
    let linked = 0;
    for (const { debit, credits: found } of matchesByDebit) {
        const credit = found[0];
        if (found.length !== 1 || !credit || creditCounts.get(credit.publicId) !== 1) continue;
        if (seeds && !seeds.has(debit.publicId) && !seeds.has(credit.publicId)) continue;
        setLink(db, debit, credit);
        linked++;
    }
    return linked;
}

function toLeg(tx: Tx): InternalTransferLeg {
    return {
        publicId: tx.publicId,
        label: tx.label,
        operationDate: tx.operationDate,
        amount: tx.amount ?? 0,
        accountPublicId: accountOf(tx)
    };
}

/** `GET /api/transactions/:id/internal-transfer` du mode démo. */
export function buildInternalTransfer(db: DemoDb, id: string): TransactionInternalTransfer {
    const tx = find(db, id);
    const counterpart = internalCounterpart(db, tx);
    if (counterpart) return { publicId: tx.publicId, counterpart: toLeg(counterpart), candidates: [] };
    if (tx.type !== 'depense' && tx.type !== 'revenu') return { publicId: tx.publicId, counterpart: null, candidates: [] };
    const candidates = unlinkedOwnLegs(db)
        .filter((other) => (tx.type === 'depense' ? matches(tx, other, CANDIDATE_WINDOW_DAYS) : matches(other, tx, CANDIDATE_WINDOW_DAYS)))
        .sort(
            (a, b) =>
                Math.abs(dayNumber(a.operationDate) - dayNumber(tx.operationDate)) -
                Math.abs(dayNumber(b.operationDate) - dayNumber(tx.operationDate))
        )
        .slice(0, 5)
        .map(toLeg);
    return { publicId: tx.publicId, counterpart: null, candidates };
}

/** `POST /api/transactions/:id/internal-transfer` du mode démo. */
export function linkInternalTransfer(db: DemoDb, id: string, counterpartId: string): TransactionInternalTransfer {
    const first = find(db, id);
    const second = find(db, counterpartId);
    const debit = first.type === 'depense' ? first : second;
    const credit = debit === first ? second : first;
    if (debit.type !== 'depense' || credit.type !== 'revenu')
        throw new AppError('Un virement interne relie une dépense et un revenu.', 400);
    const debitAccount = accountOf(debit);
    if (!debitAccount || !accountOf(credit) || debitAccount === accountOf(credit)) {
        throw new AppError('Les deux transactions doivent être sur deux comptes différents.', 400);
    }
    if (debit.amount !== credit.amount || debit.currency !== credit.currency) {
        throw new AppError('Les deux transactions doivent avoir le même montant et la même devise.', 400);
    }
    setLink(db, debit, credit);
    return buildInternalTransfer(db, id);
}

/** `DELETE /api/transactions/:id/internal-transfer` du mode démo. */
export function unlinkInternalTransfer(db: DemoDb, id: string): TransactionInternalTransfer {
    const tx = find(db, id);
    if (!tx.internalTransferPublicId) throw new AppError('Lien introuvable.', 404);
    const other = db.transactions.find((row) => row.publicId === tx.internalTransferPublicId);
    if (other?.internalTransferPublicId === tx.publicId) other.internalTransferPublicId = null;
    tx.internalTransferPublicId = null;
    return buildInternalTransfer(db, id);
}
