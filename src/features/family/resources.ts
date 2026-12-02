import type { Account } from '@/features/accounts/types';
import type { Budget } from '@/features/budgets/types';
import type { SavingsGoal } from '@/features/savings-goals/types';

/** Ressources communes du foyer (phase 6) : comptes, budgets et objectifs marqués `isFamily`. */
export type FamilySharedResources = {
    accounts: Account[];
    budgets: Budget[];
    goals: SavingsGoal[];
};

/**
 * Filtre les listes habituelles sur les ressources du foyer : comptes actifs, budgets actifs de la période en cours,
 * objectifs non abandonnés.
 */
export function pickFamilyResources(accounts: Account[], budgets: Budget[], goals: SavingsGoal[]): FamilySharedResources {
    return {
        accounts: accounts.filter((a) => a.isFamily && a.isActive).sort((a, b) => a.name.localeCompare(b.name)),
        budgets: budgets.filter((b) => b.isFamily && b.isActive && b.isCurrent).sort((a, b) => a.name.localeCompare(b.name)),
        goals: goals.filter((g) => g.isFamily && g.status !== 'abandonne').sort((a, b) => a.name.localeCompare(b.name))
    };
}

/** Solde total des comptes communs, par devise (soldes masqués ignorés). */
export function balancesByCurrency(accounts: Account[]): { currency: string; amount: number }[] {
    const totals = new Map<string, number>();
    for (const account of accounts) {
        if (account.currentBalance == null) continue;
        totals.set(account.currency, (totals.get(account.currency) ?? 0) + account.currentBalance);
    }
    return [...totals.entries()].map(([currency, amount]) => ({ currency, amount }));
}

/**
 * Comptes que l'utilisateur peut mettre en commun : les siens, personnels, actifs, hors compte principal
 * (l'API refuse aussi un compte partagé à un ami ou lié à un objectif, une récurrence ou un bien).
 */
export function movableAccounts(accounts: Account[]): Account[] {
    return accounts.filter((a) => a.isOwned && !a.isFamily && a.isActive && !a.isPrimary);
}
