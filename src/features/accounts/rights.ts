import type { Account, AccountRole, AccountShare, UpdateAccountPayload } from '@/features/accounts/types';

/** Champs du foyer (phase 6), optionnels pour les appelants qui ne les ont pas. */
type FamilyFields = Partial<Pick<Account, 'isFamily' | 'familyCanManage'>>;

/** Compte commun : seuls le propriétaire et les admins du foyer le gèrent (l'API refuse sinon). */
function familyManaged(account: FamilyFields): boolean | null {
    return account.isFamily ? account.familyCanManage === true : null;
}

export function canViewAccount(account: Pick<Account, 'myRole'>): boolean {
    return account.myRole === 'owner' || account.myRole === 'editor' || account.myRole === 'viewer';
}

/**
 * Compte partagé : reçu (`!isOwned`) ou possédé avec au moins un partage accepté.
 * Utilisé pour afficher l’auteur des relevés de solde.
 */
export function isSharedAccount(account: Pick<Account, 'isOwned'>, shares: Pick<AccountShare, 'role'>[] = []): boolean {
    if (!account.isOwned) return true;
    return shares.some((s) => s.role === 'viewer' || s.role === 'editor');
}

/** Compte actif à soi ou du foyer. Un compte prêté par un ami se consulte, mais ne sert pas à ses propres réglages (l'API le refuse). */
export function isOwnActiveAccount(account: Partial<Pick<Account, 'isActive' | 'isOwned' | 'isFamily'>>): boolean {
    return account.isActive !== false && (account.isOwned !== false || account.isFamily === true);
}

export function canCreateAccount(): boolean {
    return true;
}

/** Rename léger + édition (owner ou editor) — compte actif uniquement. */
export function canEditAccount(account: Pick<Account, 'myRole' | 'isActive'> & FamilyFields): boolean {
    if (!account.isActive) return false;
    if (familyManaged(account) === false) return false;
    return account.myRole === 'owner' || account.myRole === 'editor';
}

/**
 * Champs structurants du compte (solde initial, IBAN, type, devise, primary, banque).
 * Owner seulement — le store omet / neutralise ces champs pour un editor avant le PUT.
 */
export function canEditAccountOwnerFields(account: Pick<Account, 'myRole'>): boolean {
    return account.myRole === 'owner';
}

/**
 * Payload PUT : un editor ne conserve que `name` / `accountNumber` / `color`.
 * La banque n’est pas modifiable : `institutionTierPublicId: null` (= omis), `bankPublicId` jamais envoyé.
 * @param account Compte local (rôle).
 * @param payload Payload demandé (peut encore contenir des champs owner).
 * @returns Payload sûr à envoyer à l’API.
 */
export function sanitizeUpdateAccountPayload(account: Pick<Account, 'myRole'>, payload: UpdateAccountPayload): UpdateAccountPayload {
    if (canEditAccountOwnerFields(account)) {
        return payload;
    }
    return {
        name: payload.name,
        accountNumber: payload.accountNumber,
        color: payload.color,
        institutionTierPublicId: null
    };
}

/** Créer / modifier / supprimer des relevés de solde — editor+ sur compte actif. */
export function canWriteBalanceSnapshots(account: Pick<Account, 'myRole' | 'isActive'>): boolean {
    if (!account.isActive) return false;
    return account.myRole === 'owner' || account.myRole === 'editor';
}

export function canArchiveAccount(account: Pick<Account, 'myRole' | 'isOwned' | 'isPrimary' | 'isActive'> & FamilyFields): boolean {
    const family = familyManaged(account);
    if (family !== null) return family && !account.isPrimary && account.isActive;
    if (!account.isOwned || account.isPrimary || !account.isActive) return false;
    return account.myRole === 'owner';
}

export function canRestoreAccount(account: Pick<Account, 'myRole' | 'isOwned' | 'isActive'> & FamilyFields): boolean {
    const family = familyManaged(account);
    if (family !== null) return family && !account.isActive;
    if (!account.isOwned || account.isActive) return false;
    return account.myRole === 'owner';
}

export function canSetPrimaryAccount(account: Pick<Account, 'myRole' | 'isOwned' | 'isPrimary' | 'isActive'> & FamilyFields): boolean {
    // un compte commun n'est jamais principal
    if (account.isFamily) return false;
    if (!account.isOwned || account.isPrimary || !account.isActive) return false;
    return account.myRole === 'owner';
}

export function canDeleteAccount(account: Pick<Account, 'myRole' | 'isOwned' | 'isPrimary'> & FamilyFields): boolean {
    const family = familyManaged(account);
    if (family !== null) return family && !account.isPrimary;
    if (!account.isOwned || account.isPrimary) return false;
    return account.myRole === 'owner';
}

/** Inviter / gérer les partages — owner owned sur compte actif. */
export function canManageShares(account: Pick<Account, 'myRole' | 'isOwned' | 'isActive'> & FamilyFields): boolean {
    // un compte commun ne se partage pas à un ami
    if (!account.isActive || account.isFamily) return false;
    return account.isOwned && account.myRole === 'owner';
}

/** Quitter un partage actif — destinataire uniquement (`isOwned: false`). */
export function canLeaveAccountShare(account: Pick<Account, 'isOwned' | 'myRole'> & FamilyFields): boolean {
    // compte commun : on quitte le foyer, pas le compte
    if (account.isOwned || account.isFamily) return false;
    return account.myRole === 'viewer' || account.myRole === 'editor';
}

export function isPrimaryActionBlocked(account: Pick<Account, 'isPrimary'>): boolean {
    return account.isPrimary;
}

export function roleLabelKey(role: AccountRole | 'pending'): string {
    return `comptesPage.roles.${role}`;
}
