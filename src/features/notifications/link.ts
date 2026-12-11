import { accountDetailPath } from '@/features/accounts/paths';
import { isSafeAppPath } from '@/features/auth/safe-return-url';
import { BUDGETS_PATHS, budgetDetailPath } from '@/features/budgets/paths';
import { exchangeConversationPath } from '@/features/exchanges/paths';
import {
    getAccountPublicId,
    getAccountSharePublicId,
    getBudgetPublicId,
    getExchangeWithUserPublicId,
    getFriendshipPublicId,
    getSavingsGoalPublicId,
    getSharedDebtPublicId,
    normalizePublicId
} from '@/features/notifications/normalize';
import type { AppNotification, NotificationType } from '@/features/notifications/types';
import { SAVINGS_GOALS_PATHS, savingsGoalDetailPath } from '@/features/savings-goals/paths';
import { DEBTS_PATHS, sharedDebtDetailPath } from '@/features/liabilities/paths';
import { SECURITY_PATHS, rewriteLegacySettingsLink } from '@/features/user-settings/settings-paths';

/**
 * Chemins `/app…` navigables (bloque `//evil`, `/\\…`, `/application`, `..`).
 * Délègue à `isSafeAppPath` — à utiliser avant tout `router.push` notif / OS.
 */
export function isSafeAppNotificationPath(path: string | null | undefined): boolean {
    return isSafeAppPath(path);
}

/**
 * Mappe les `link` API (chemins logiques) vers les routes front réelles.
 * Ex. `/security/devices` → `/app/parametres/securite` ;
 * `/security/access-log` → page Accès techniques ;
 * `/app/comptes?tab=Security` → `/app/parametres/securite`.
 * Avec une notif ami + metadata, ajoute `?tab=` / `?friendship=`.
 * Ne renvoie jamais de chemin hors `/app…` (open-redirect).
 */
export function resolveNotificationLink(
    link: string | null | undefined,
    notification?: Pick<AppNotification, 'type' | 'metadata'> | null
): string | null {
    const exchangeDeepLink = resolveExchangeDeepLink(notification);
    if (exchangeDeepLink) return exchangeDeepLink;

    const friendsDeepLink = resolveFriendsDeepLink(notification);
    if (friendsDeepLink) return friendsDeepLink;

    const accountsDeepLink = resolveAccountsDeepLink(notification);
    if (accountsDeepLink) return accountsDeepLink;

    const budgetsDeepLink = resolveBudgetsDeepLink(notification);
    if (budgetsDeepLink) return budgetsDeepLink;

    const savingsGoalsDeepLink = resolveSavingsGoalsDeepLink(notification);
    if (savingsGoalsDeepLink) return savingsGoalsDeepLink;

    const sharedDebtsDeepLink = resolveSharedDebtsDeepLink(notification);
    if (sharedDebtsDeepLink) return sharedDebtsDeepLink;

    if (!link) return null;
    const trimmed = link.trim();
    if (!trimmed.startsWith('/')) return null;

    const legacySettings = rewriteLegacySettingsLink(trimmed);
    if (legacySettings) return legacySettings;

    if (isSafeAppPath(trimmed)) return trimmed;
    if (trimmed === SECURITY_PATHS.accessLogAlias || trimmed.startsWith(`${SECURITY_PATHS.accessLogAlias}?`)) {
        return SECURITY_PATHS.accessLog;
    }
    if (trimmed === SECURITY_PATHS.transparencyAlias || trimmed.startsWith(`${SECURITY_PATHS.transparencyAlias}?`)) {
        return SECURITY_PATHS.transparency;
    }
    if (trimmed === '/security' || trimmed.startsWith('/security/')) {
        return '/app/parametres/securite';
    }
    if (trimmed === '/friends' || trimmed.startsWith('/friends/')) {
        return '/app/friends';
    }
    if (trimmed === '/accounts/shares' || trimmed.startsWith('/accounts/shares')) {
        return '/app/finances/comptes?tab=Invitations';
    }
    if (trimmed === '/accounts' || trimmed.startsWith('/accounts/')) {
        return '/app/finances/comptes';
    }
    if (trimmed === '/budgets' || trimmed.startsWith('/budgets/')) {
        return mapBudgetsApiLink(trimmed);
    }
    if (trimmed === '/savings-goals' || trimmed.startsWith('/savings-goals/')) {
        return mapSavingsGoalsApiLink(trimmed);
    }
    if (trimmed === '/shared-debts' || trimmed.startsWith('/shared-debts/')) {
        return mapSharedDebtsApiLink(trimmed);
    }
    return null;
}

/** Types échange produits en inbox (envoi reçu, envoi expiré). */
export function isExchangeNotificationType(type: string): boolean {
    return type === 'exchangeReceived' || type === 'exchangeExpired';
}

function resolveExchangeDeepLink(notification?: Pick<AppNotification, 'type' | 'metadata'> | null): string | null {
    if (!notification || !isExchangeNotificationType(notification.type)) return null;
    const withUser = getExchangeWithUserPublicId(notification.metadata);
    const path = withUser ? exchangeConversationPath(withUser) : null;
    return path && isSafeAppPath(path) ? path : null;
}

function friendsTabForType(type: NotificationType | string): 'Friends' | 'Requests' | null {
    switch (type) {
        case 'friendRequest':
        case 'friendRefused':
        case 'friendCanceled':
            return 'Requests';
        case 'friendAccepted':
        case 'friendRemoved':
        case 'friendBlocked':
            return 'Friends';
        default:
            return null;
    }
}

function resolveFriendsDeepLink(notification?: Pick<AppNotification, 'type' | 'metadata'> | null): string | null {
    if (!notification) return null;
    // Inclut l’historique (types amis plus produits) pour deep-link inbox.
    const tab = friendsTabForType(notification.type);
    if (tab == null) return null;

    const friendship = getFriendshipPublicId(notification.metadata);
    const params = new URLSearchParams();
    params.set('tab', tab);
    if (friendship) params.set('friendship', friendship);
    return `/app/friends?${params.toString()}`;
}

export function isSecurityNotificationType(type: string): boolean {
    return type === 'loginNewDevice' || type === 'securityAlert';
}

/** Types amis encore produits en inbox (`notificationReceived`). */
export function isFriendNotificationType(type: string): boolean {
    return type === 'friendRequest' || type === 'friendAccepted';
}

/** Types prioritaires, marqués à part dans l’inbox (rappel « Solde insuffisant » du calendrier). */
export function isPriorityNotificationType(type: string): boolean {
    return type === 'eventBalanceWarning';
}

/** Types alerte budget produits en inbox. */
export function isBudgetAlertNotificationType(type: string): boolean {
    return type === 'budgetAlert';
}

/** Types alerte objectif d’épargne produits en inbox. */
export function isSavingsGoalReachedNotificationType(type: string): boolean {
    return type === 'savingsGoalReached';
}

const SHARED_DEBT_NOTIFICATION_TYPES = new Set([
    'sharedDebtCreated',
    'sharedDebtSettled',
    'sharedDebtCanceled',
    'sharedDebtReminder',
    'sharedDebtRepaymentDeclared',
    'sharedDebtRepaymentContested'
]);

/** Types dette produits en inbox (débiteur ; créancier pour un remboursement déclaré). */
export function isSharedDebtNotificationType(type: string): boolean {
    return SHARED_DEBT_NOTIFICATION_TYPES.has(type);
}

/** Types partage de comptes produits en inbox. */
export function isAccountShareNotificationType(type: string): boolean {
    return (
        type === 'accountShareInvite' ||
        type === 'accountShareAccepted' ||
        type === 'accountShareRefused' ||
        type === 'accountShareRevoked' ||
        type === 'accountShareLeft' ||
        type === 'accountShareRoleChanged'
    );
}

function accountsTabForType(type: NotificationType | string): 'Accounts' | 'Invitations' | null {
    switch (type) {
        case 'accountShareInvite':
            return 'Invitations';
        case 'accountShareAccepted':
        case 'accountShareRefused':
        case 'accountShareRevoked':
        case 'accountShareLeft':
        case 'accountShareRoleChanged':
            return 'Accounts';
        default:
            return null;
    }
}

function resolveAccountsDeepLink(notification?: Pick<AppNotification, 'type' | 'metadata'> | null): string | null {
    if (!notification) return null;
    const tab = accountsTabForType(notification.type);
    if (tab == null) return null;

    // Compte toujours accessible : ouvrir sa fiche (pas après un retrait / départ du partage).
    const account = getAccountPublicId(notification.metadata);
    if (account && tab === 'Accounts' && notification.type !== 'accountShareRevoked' && notification.type !== 'accountShareLeft') {
        return accountDetailPath(account);
    }

    const params = new URLSearchParams();
    params.set('tab', tab);
    const share = getAccountSharePublicId(notification.metadata);
    if (share && tab === 'Invitations') params.set('share', share);
    return `/app/finances/comptes?${params.toString()}`;
}

/**
 * Décode un segment de lien API ; `%` malformé (URIError) → chaîne vide (repli sur la liste).
 * @param segment Segment brut.
 */
function safeDecodeSegment(segment: string): string {
    try {
        return decodeURIComponent(segment);
    } catch {
        return '';
    }
}

function mapBudgetsApiLink(link: string): string {
    const rest = link.slice('/budgets'.length);
    if (rest.startsWith('/')) {
        const id = normalizePublicId(safeDecodeSegment(rest.slice(1).split(/[?#]/)[0] ?? ''));
        if (id) return budgetDetailPath(id);
    }
    return BUDGETS_PATHS.list;
}

function resolveBudgetsDeepLink(notification?: Pick<AppNotification, 'type' | 'metadata'> | null): string | null {
    if (!notification || !isBudgetAlertNotificationType(String(notification.type))) return null;
    const id = getBudgetPublicId(notification.metadata);
    if (id) return budgetDetailPath(id);
    if (typeof notification.metadata?.link === 'string') {
        const mapped = mapBudgetsApiLink(notification.metadata.link);
        if (mapped) return mapped;
    }
    return BUDGETS_PATHS.list;
}

function mapSavingsGoalsApiLink(link: string): string {
    const rest = link.slice('/savings-goals'.length);
    if (rest.startsWith('/')) {
        const id = normalizePublicId(safeDecodeSegment(rest.slice(1).split(/[?#]/)[0] ?? ''));
        if (id) return savingsGoalDetailPath(id);
    }
    return SAVINGS_GOALS_PATHS.list;
}

function resolveSavingsGoalsDeepLink(notification?: Pick<AppNotification, 'type' | 'metadata'> | null): string | null {
    if (!notification || !isSavingsGoalReachedNotificationType(String(notification.type))) return null;
    const id = getSavingsGoalPublicId(notification.metadata);
    if (id) return savingsGoalDetailPath(id);
    if (typeof notification.metadata?.link === 'string') {
        const mapped = mapSavingsGoalsApiLink(notification.metadata.link);
        if (mapped) return mapped;
    }
    return SAVINGS_GOALS_PATHS.list;
}

function mapSharedDebtsApiLink(link: string): string {
    const rest = link.slice('/shared-debts'.length);
    if (rest.startsWith('/')) {
        const id = normalizePublicId(safeDecodeSegment(rest.slice(1).split(/[?#]/)[0] ?? ''));
        if (id) return sharedDebtDetailPath(id);
    }
    return DEBTS_PATHS.shared;
}

function resolveSharedDebtsDeepLink(notification?: Pick<AppNotification, 'type' | 'metadata'> | null): string | null {
    if (!notification || !isSharedDebtNotificationType(String(notification.type))) return null;
    const id = getSharedDebtPublicId(notification.metadata);
    if (id) return sharedDebtDetailPath(id);
    return DEBTS_PATHS.shared;
}
