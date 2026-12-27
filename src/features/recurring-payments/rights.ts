import type { Account } from '@/features/accounts/types';

/** Templates personnels : tout user authentifié les voit. Confirm / write sur le compte cible : editor+ actif. */
export function canWriteRecurringOnAccount(account: Pick<Account, 'myRole' | 'isActive'>): boolean {
    if (!account.isActive) return false;
    return account.myRole === 'owner' || account.myRole === 'editor';
}

/**
 * Modifier ou supprimer une récurrence suit le droit sur son compte. Celle qui a perdu le sien (mis en commun sans elle, partage d'un ami
 * terminé) reste à sa personne, qui lui en choisit un autre. Liste vide : les comptes ne sont pas encore chargés.
 */
export function canEditRecurring(
    accountPublicId: string | null | undefined,
    accounts: readonly Pick<Account, 'publicId' | 'myRole' | 'isActive'>[]
): boolean {
    const account = accounts.find((item) => item.publicId === accountPublicId);
    return account ? canWriteRecurringOnAccount(account) : accounts.length > 0;
}

export function canConfirmRecurringOnAccount(account: Pick<Account, 'myRole' | 'isActive'> | null | undefined): boolean {
    if (!account) return false;
    return canWriteRecurringOnAccount(account);
}
