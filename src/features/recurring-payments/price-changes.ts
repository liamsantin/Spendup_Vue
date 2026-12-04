/**
 * Tarifs datés d'une charge récurrente (lot 3c) : « à partir du 1er octobre, 1 650 ». Même règle que l'API : chaque échéance
 * prend le dernier tarif en vigueur à sa date ; avant le premier, le montant prévu de la charge.
 */
import type { RecurringPriceChange } from '@/features/recurring-payments/types';

/** Montant d'une échéance à cette date (`yyyy-MM-dd`). */
export function recurringAmountAt(baseAmount: number, changes: readonly RecurringPriceChange[] | undefined, date: string): number {
    let amount = baseAmount;
    for (const change of [...(changes ?? [])].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))) {
        if (change.effectiveFrom > date) break;
        amount = change.amount;
    }
    return amount;
}

/** Prochain changement de tarif après cette date, ou `null`. */
export function nextPriceChange(changes: readonly RecurringPriceChange[] | undefined, date: string): RecurringPriceChange | null {
    return [...(changes ?? [])].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)).find((c) => c.effectiveFrom > date) ?? null;
}
