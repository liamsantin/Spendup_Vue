import type { Contract } from '@/features/contracts/types';

/** Horizon de la carte « À résilier bientôt » du tableau de bord (roadmap Contrats, section 9). */
export const DASHBOARD_CONTRACT_DAYS = 30;

/** Contrats actifs dont le dernier jour pour résilier tombe dans les 30 jours, le plus proche d'abord. */
export function dueSoonContracts(items: readonly Contract[], limit = 5): Contract[] {
    return items
        .filter(
            (c) =>
                c.status === 'active' &&
                c.cancellationDeadline !== null &&
                c.daysToDeadline !== null &&
                c.daysToDeadline >= 0 &&
                c.daysToDeadline <= DASHBOARD_CONTRACT_DAYS
        )
        .sort((a, b) => (a.daysToDeadline ?? 0) - (b.daysToDeadline ?? 0))
        .slice(0, limit);
}
