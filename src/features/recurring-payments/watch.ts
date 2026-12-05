import { recurringAmountAt } from '@/features/recurring-payments/price-changes';
import {
    RECURRING_MISSED_DUES_ALERT,
    type RecurringDue,
    type RecurringExpense,
    type RecurringIncome
} from '@/features/recurring-payments/types';

/** Échéances sur douze mois pour une fréquence, comme l'API (`RecurringWatch.PerYear`). */
export function recurringPerYear(frequency: string | null | undefined): number {
    switch ((frequency ?? '').trim()) {
        case 'quotidien':
            return 365;
        case 'hebdomadaire':
            return 52;
        case 'trimestriel':
            return 4;
        case 'semestriel':
            return 2;
        case 'annuel':
            return 1;
        default:
            return 12;
    }
}

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

export type RecurringWatch = Required<Pick<RecurringExpense, 'annualAmount' | 'missedDues' | 'lastPaidAmount' | 'priceIncreased'>>;

/**
 * Suivi d'une charge (lot 3e), même règle que l'API : coût annualisé au tarif de la prochaine échéance, échéances échues
 * non réglées d'affilée, dernière échéance payée et hausse (réglée au moins un centime plus cher que prévu). Un virement
 * permanent n'est pas suivi.
 */
export function computeExpenseWatch(expense: RecurringExpense, dues: readonly RecurringDue[], today: string): RecurringWatch {
    const at = expense.nextDueDate ?? expense.endDate ?? expense.startDate;
    const annualAmount = round2(recurringAmountAt(expense.plannedAmount, expense.priceChanges, at) * recurringPerYear(expense.frequency));
    if (expense.expenseType === 'virement') return { annualAmount, missedDues: 0, lastPaidAmount: null, priceIncreased: false };

    const past = dues.filter((due) => due.scheduledAt < today).sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
    let missedDues = 0;
    for (const due of past) {
        if (due.status !== 'prevue' && due.status !== 'enRetard') break;
        missedDues += 1;
    }
    const lastPaid = dues.filter((due) => due.status === 'payee').sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))[0];
    const lastPaidAmount = lastPaid ? (lastPaid.actualAmount ?? lastPaid.plannedAmount) : null;
    const priceIncreased = !!lastPaid && lastPaidAmount != null && lastPaidAmount - lastPaid.plannedAmount >= 0.01;
    return { annualAmount, missedDues, lastPaidAmount, priceIncreased };
}

export type RecurringWatchAlert = { kind: 'priceIncrease'; paid: number } | { kind: 'missed'; count: number };

/** Signaux d'une charge active : hausse de tarif, puis « non vu depuis N échéances » (au moins deux d'affilée). */
export function recurringWatchAlerts(item: RecurringExpense | RecurringIncome): RecurringWatchAlert[] {
    if (!item.isActive || !('expenseType' in item)) return [];
    const alerts: RecurringWatchAlert[] = [];
    if (item.priceIncreased && item.lastPaidAmount != null) alerts.push({ kind: 'priceIncrease', paid: item.lastPaidAmount });
    if ((item.missedDues ?? 0) >= RECURRING_MISSED_DUES_ALERT) alerts.push({ kind: 'missed', count: item.missedDues ?? 0 });
    return alerts;
}

/** Coût annualisé d'une charge ; à défaut de la valeur de l'API, montant prévu × échéances par an. */
export function recurringAnnualAmount(item: Pick<RecurringExpense, 'annualAmount' | 'plannedAmount' | 'frequency'>): number {
    return item.annualAmount ?? round2(item.plannedAmount * recurringPerYear(item.frequency));
}
