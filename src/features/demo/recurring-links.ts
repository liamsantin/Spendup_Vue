import type { DemoDb } from '@/features/demo/db';
import { isOpenDue, todayYmd } from '@/features/demo/recurring';
import type { RecurringDue, RecurringKind } from '@/features/recurring-payments/types';

/** Liens entre opérations et échéances du mode démo, mêmes règles que l'API : une échéance réglée a toujours son opération. */

/** La date de paiement n'est pas renvoyée au front : elle sert au restant d'un passif. */
export type DemoDue = RecurringDue & { paymentDate?: string | null };

type Tx = DemoDb['transactions'][number];

export function duesOf(db: DemoDb, kind: RecurringKind): Record<string, DemoDue[]> {
    return kind === 'expense' ? db.expenseDues : db.incomeDues;
}

/** L'opération règle l'échéance : montant et date de paiement viennent d'elle. */
export function settleDueWith(kind: RecurringKind, templateId: string, due: DemoDue, tx: Tx): void {
    const amount = tx.amount ?? due.plannedAmount;
    if (kind === 'expense') due.status = 'payee';
    else due.status = amount < due.plannedAmount ? 'partiel' : 'encaisse';
    due.actualAmount = amount;
    due.paymentDate = tx.operationDate;
    due.transactionPublicId = tx.publicId;
    if (tx.source === 'manuelle') tx.source = 'recurrence';
    tx.recurringExpensePublicId = kind === 'expense' ? templateId : null;
    tx.recurringIncomePublicId = kind === 'income' ? templateId : null;
    tx.duePublicId = due.publicId;
    tx.duePlannedAmount = due.plannedAmount;
}

function linkOf(db: DemoDb, tx: Tx): { kind: RecurringKind; templateId: string; due: DemoDue } | null {
    const kind = tx.recurringExpensePublicId ? 'expense' : 'income';
    const templateId = tx.recurringExpensePublicId ?? tx.recurringIncomePublicId;
    const due = templateId ? duesOf(db, kind)[templateId]?.find((row) => row.transactionPublicId === tx.publicId) : undefined;
    return templateId && due ? { kind, templateId, due } : null;
}

/** L'opération ne règle plus rien : son échéance redevient ouverte. */
export function reopenDueOf(db: DemoDb, tx: Tx): void {
    const link = linkOf(db, tx);
    if (link) {
        link.due.status = link.kind === 'expense' ? 'prevue' : 'prevu';
        link.due.actualAmount = null;
        link.due.paymentDate = null;
        link.due.transactionPublicId = null;
    }
    if (tx.source === 'recurrence') tx.source = 'manuelle';
    tx.recurringExpensePublicId = null;
    tx.recurringIncomePublicId = null;
    tx.duePublicId = null;
    tx.duePlannedAmount = null;
}

/**
 * Récurrence demandée pour une opération enregistrée : elle règle l'échéance ouverte la plus proche de sa date, `null` rouvre
 * la sienne, la même récurrence met à jour montant et date. Un virement garde son échéance : son formulaire ne l'envoie pas.
 */
export function linkRecurrence(
    db: DemoDb,
    tx: Tx,
    wanted: { recurringExpensePublicId?: string | null; recurringIncomePublicId?: string | null }
): void {
    const current = linkOf(db, tx);
    const kind = tx.type === 'revenu' ? 'income' : 'expense';
    const requested = kind === 'expense' ? wanted.recurringExpensePublicId : wanted.recurringIncomePublicId;
    if (current && (requested === undefined || requested === current.templateId || tx.type === 'transfert')) {
        settleDueWith(current.kind, current.templateId, current.due, tx);
        return;
    }
    if (requested === undefined) return;
    reopenDueOf(db, tx);
    if (!requested) return;
    const distance = (due: DemoDue) => Math.abs(Date.parse(due.scheduledAt) - Date.parse(tx.operationDate));
    const open = (duesOf(db, kind)[requested] ?? []).filter(isOpenDue).sort((a, b) => distance(a) - distance(b));
    if (open[0]) settleDueWith(kind, requested, open[0], tx);
}

/**
 * Échéances passées du jeu d'exemple : celle du mois d'une opération de la démo est réglée par elle. Les autres sont
 * retirées, sinon elles s'afficheraient « en retard » faute d'opération.
 */
export function linkSeedDues(db: DemoDb): void {
    const today = todayYmd();
    for (const kind of ['expense', 'income'] as const) {
        const all = duesOf(db, kind);
        for (const templateId of Object.keys(all)) {
            const operations = db.transactions.filter(
                (tx) => (kind === 'expense' ? tx.recurringExpensePublicId : tx.recurringIncomePublicId) === templateId
            );
            for (const due of all[templateId]) {
                if (due.scheduledAt >= today) continue;
                const tx = operations.find((row) => row.operationDate.slice(0, 7) === due.scheduledAt.slice(0, 7));
                if (tx) settleDueWith(kind, templateId, due, tx);
            }
            all[templateId] = all[templateId].filter((due) => due.scheduledAt >= today || due.transactionPublicId);
        }
    }
}
