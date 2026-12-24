import { AppError } from '@/utils/errors/app-error';

/** Refus d'une écriture qui touche une période pointée et verrouillée. Rien n'a été écrit. */
export const PERIOD_LOCKED_CODE = 'PERIOD_LOCKED';

/** Période fermée par un relevé de solde. */
export type LockedPeriod = {
    accountPublicId: string;
    balanceSnapshotPublicId: string;
    /** Premier jour (`yyyy-MM-dd`) ; `null` = depuis l'ouverture du compte. */
    from: string | null;
    to: string;
};

export function isPeriodLocked(error: unknown): boolean {
    return AppError.fromUnknown(error).code === PERIOD_LOCKED_CODE;
}

/** Périodes citées par le refus ; `null` pour toute autre erreur. */
export function lockedPeriodsOf(error: unknown): LockedPeriod[] | null {
    if (!isPeriodLocked(error)) return null;
    const details = AppError.fromUnknown(error).details as { periods?: LockedPeriod[] | null } | null | undefined;
    return Array.isArray(details?.periods) ? details.periods : [];
}
