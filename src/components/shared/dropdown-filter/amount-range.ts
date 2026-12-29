import { parseAccountAmount } from '@/features/accounts/format';

/** Montant d'un filtre : apostrophes et espaces de milliers acceptés, `null` si vide, illisible ou négatif. */
export function parseAmountFilter(value: string | null | undefined): number | null {
    const amount = parseAccountAmount(value?.replace(/[’'\s]/g, ''));
    if (amount == null || amount < 0) return null;
    return amount;
}

export function serializeAmountFilter(value: string): string | undefined {
    const amount = parseAmountFilter(value);
    return amount == null ? undefined : String(amount);
}

export function isAmountRangeFilterActive(min: string | null | undefined, max: string | null | undefined): boolean {
    return parseAmountFilter(min) != null || parseAmountFilter(max) != null;
}

export function pageSizeForClientAmountFilter(
    min: string | null | undefined,
    max: string | null | undefined,
    defaultSize: number,
    maxSize: number
): number {
    return isAmountRangeFilterActive(min, max) ? maxSize : defaultSize;
}

export function amountInFilterRange(amount: number | null | undefined, min: number | null, max: number | null): boolean {
    if (min == null && max == null) return true;
    if (amount == null) return false;
    const value = Math.abs(amount);
    if (min != null && value < min) return false;
    if (max != null && value > max) return false;
    return true;
}
