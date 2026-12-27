import type {
    CalendarRsvpChangedPayload,
    AccountChange,
    AccountChangedPayload,
    AppNotification,
    CategoryChange,
    CategoryChangedPayload,
    NotificationReceivedPayload,
    TagChange,
    TagChangedPayload,
    NotificationsListResult,
    RecurringExpenseChange,
    RecurringExpenseChangedPayload,
    RecurringIncomeChange,
    RecurringIncomeChangedPayload,
    TierChange,
    TierChangedPayload,
    BudgetChange,
    BudgetChangedPayload,
    SavingsGoalChange,
    SavingsGoalChangedPayload,
    ImportChange,
    ImportChangedPayload,
    ImportTemplateChange,
    ImportTemplateChangedPayload,
    AssetChange,
    AssetChangedPayload,
    LiabilityChange,
    ContractChange,
    LiabilityChangedPayload,
    ContractChangedPayload,
    PersonalLoanChange,
    PersonalLoanChangedPayload,
    SharedDebtChange,
    SharedDebtChangedPayload,
    ExchangeChange,
    ExchangeChangedPayload
} from '@/features/notifications/types';

/** Identifiants publics SignalR / metadata (UUID, slug) — refuse vide, espaces, chemins. */
const PUBLIC_ID_RE = /^[A-Za-z0-9._~-]{1,128}$/;

const ACCOUNT_CHANGES = new Set<AccountChange>([
    'archived',
    'restored',
    'visibility',
    'updated',
    'balanceSnapshotCreated',
    'balanceSnapshotUpdated',
    'balanceSnapshotDeleted',
    'reconciliationUpdated',
    'revoked',
    'roleChanged',
    'paymentMethodCreated',
    'paymentMethodUpdated',
    'paymentMethodDeleted',
    'transactionCreated',
    'transactionUpdated',
    'transactionDeleted',
    'transactionsImported',
    'transactionsReverted',
    'investmentOperationCreated',
    'investmentOperationUpdated',
    'investmentOperationDeleted',
    'investmentPriceUpdated'
]);

/** `accountChanged` qui modifie les positions / opérations de placement d’un compte. */
const INVESTMENT_ACCOUNT_CHANGES = new Set<AccountChange>([
    'investmentOperationCreated',
    'investmentOperationUpdated',
    'investmentOperationDeleted',
    'investmentPriceUpdated'
]);

/** Changements qui touchent le journal (solde, dépensé, contributions) — un seul événement par import. */
const TRANSACTION_ACCOUNT_CHANGES = new Set<AccountChange>([
    'transactionCreated',
    'transactionUpdated',
    'transactionDeleted',
    'transactionsImported',
    'transactionsReverted'
]);

const CATEGORY_CHANGES = new Set<CategoryChange>(['categoryCreated', 'categoryUpdated', 'categoryDeleted']);
const TAG_CHANGES = new Set<TagChange>(['tagCreated', 'tagUpdated', 'tagDeleted']);
const TIER_CHANGES = new Set<TierChange>(['tierCreated', 'tierUpdated', 'tierDeleted']);
const RECURRING_EXPENSE_CHANGES = new Set<RecurringExpenseChange>([
    'recurringExpenseCreated',
    'recurringExpenseUpdated',
    'recurringExpenseDeleted'
]);
const RECURRING_INCOME_CHANGES = new Set<RecurringIncomeChange>([
    'recurringIncomeCreated',
    'recurringIncomeUpdated',
    'recurringIncomeDeleted'
]);
const BUDGET_CHANGES = new Set<BudgetChange>(['budgetCreated', 'budgetUpdated', 'budgetDeleted']);
const SAVINGS_GOAL_CHANGES = new Set<SavingsGoalChange>(['savingsGoalCreated', 'savingsGoalUpdated', 'savingsGoalDeleted']);
const IMPORT_CHANGES = new Set<ImportChange>([
    'importCreated',
    'importUpdated',
    'importCommitted',
    'importCancelled',
    'importReverted',
    'importDeleted'
]);
const IMPORT_TEMPLATE_CHANGES = new Set<ImportTemplateChange>(['importTemplateCreated', 'importTemplateUpdated', 'importTemplateDeleted']);
const ASSET_CHANGES = new Set<AssetChange>(['assetCreated', 'assetUpdated', 'assetDeleted', 'assetRealEstateChanged']);
const LIABILITY_CHANGES = new Set<LiabilityChange>(['liabilityCreated', 'liabilityUpdated', 'liabilityDeleted']);
const CONTRACT_CHANGES = new Set<ContractChange>(['contractCreated', 'contractUpdated', 'contractDeleted']);
const PERSONAL_LOAN_CHANGES = new Set<PersonalLoanChange>(['personalLoanCreated', 'personalLoanUpdated', 'personalLoanDeleted']);
const SHARED_DEBT_CHANGES = new Set<SharedDebtChange>([
    'sharedDebtCreated',
    'sharedDebtUpdated',
    'sharedDebtSettled',
    'sharedDebtCanceled',
    'sharedDebtDeleted',
    'sharedDebtReminded',
    'sharedDebtRepaymentDeclared',
    'sharedDebtRepaymentContested'
]);
const EXCHANGE_CHANGES = new Set<ExchangeChange>(['exchangeCreated', 'exchangeAcked', 'exchangeUpdated', 'exchangesCleared']);

/** `accountChanged` qui modifie les placements du compte (opérations, cours). */
export function isInvestmentAccountChange(change: unknown): boolean {
    return typeof change === 'string' && INVESTMENT_ACCOUNT_CHANGES.has(change as AccountChange);
}

/** `accountChanged` qui modifie les transactions du compte (unitaire ou import / revert groupé). */
export function isTransactionAccountChange(change: unknown): boolean {
    return typeof change === 'string' && TRANSACTION_ACCOUNT_CHANGES.has(change as AccountChange);
}

/** Normalise un publicId (trim + charset) ; `null` si invalide. */
export function normalizePublicId(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!PUBLIC_ID_RE.test(trimmed)) return null;
    return trimmed;
}

/** Parse le `metadata` API (souvent une string JSON) en objet. */
export function parseNotificationMetadata(raw: unknown): Record<string, unknown> | null {
    if (raw == null) return null;

    if (typeof raw === 'object' && !Array.isArray(raw)) {
        return raw as Record<string, unknown>;
    }

    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;

    try {
        const parsed: unknown = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parsed as Record<string, unknown>;
        }
    } catch {
        return null;
    }
    return null;
}

export function getFriendshipPublicId(metadata: Record<string, unknown> | null | undefined): string | null {
    return normalizePublicId(metadata?.friendshipPublicId);
}

/** Personne de l’échange (`withUserPublicId`) : fil `/app/friends/{publicId}`. */
export function getExchangeWithUserPublicId(metadata: Record<string, unknown> | null | undefined): string | null {
    return normalizePublicId(metadata?.withUserPublicId);
}

export function getAccountSharePublicId(metadata: Record<string, unknown> | null | undefined): string | null {
    return normalizePublicId(metadata?.sharePublicId);
}

export function getAccountPublicId(metadata: Record<string, unknown> | null | undefined): string | null {
    return normalizePublicId(metadata?.accountPublicId);
}

export function getBudgetPublicId(metadata: Record<string, unknown> | null | undefined): string | null {
    return normalizePublicId(metadata?.budgetPublicId);
}

export function getSavingsGoalPublicId(metadata: Record<string, unknown> | null | undefined): string | null {
    return normalizePublicId(metadata?.savingsGoalPublicId);
}

export function getSharedDebtPublicId(metadata: Record<string, unknown> | null | undefined): string | null {
    return normalizePublicId(metadata?.sharedDebtPublicId);
}

/**
 * Valide un payload SignalR `accountChanged` (change connu + publicId).
 * @returns Payload normalisé, ou `null` si malformé.
 */
export function parseAccountChangedPayload(raw: unknown): AccountChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!ACCOUNT_CHANGES.has(change as AccountChange)) return null;
    const accountPublicId = normalizePublicId(payload.accountPublicId);
    if (!accountPublicId) return null;
    return { change: change as AccountChange, accountPublicId };
}

/**
 * Valide un payload SignalR `categoryChanged` (change connu + publicId).
 * @returns Payload normalisé, ou `null` si malformé.
 */
export function parseCategoryChangedPayload(raw: unknown): CategoryChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!CATEGORY_CHANGES.has(change as CategoryChange)) return null;
    const categoryPublicId = normalizePublicId(payload.categoryPublicId);
    if (!categoryPublicId) return null;
    return { change: change as CategoryChange, categoryPublicId };
}

/**
 * Valide un payload SignalR `tagChanged` (change connu + publicId).
 * @returns Payload normalisé, ou `null` si malformé.
 */
export function parseTagChangedPayload(raw: unknown): TagChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!TAG_CHANGES.has(change as TagChange)) return null;
    const tagPublicId = normalizePublicId(payload.tagPublicId);
    if (!tagPublicId) return null;
    return { change: change as TagChange, tagPublicId };
}

/**
 * Valide un payload SignalR `tierChanged` (change connu + publicId).
 * @returns Payload normalisé, ou `null` si malformé.
 */
export function parseTierChangedPayload(raw: unknown): TierChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!TIER_CHANGES.has(change as TierChange)) return null;
    const tierPublicId = normalizePublicId(payload.tierPublicId);
    if (!tierPublicId) return null;
    return { change: change as TierChange, tierPublicId };
}

export function parseRecurringExpenseChangedPayload(raw: unknown): RecurringExpenseChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!RECURRING_EXPENSE_CHANGES.has(change as RecurringExpenseChange)) return null;
    const recurringExpensePublicId = normalizePublicId(payload.recurringExpensePublicId);
    if (!recurringExpensePublicId) return null;
    return { change: change as RecurringExpenseChange, recurringExpensePublicId };
}

export function parseRecurringIncomeChangedPayload(raw: unknown): RecurringIncomeChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!RECURRING_INCOME_CHANGES.has(change as RecurringIncomeChange)) return null;
    const recurringIncomePublicId = normalizePublicId(payload.recurringIncomePublicId);
    if (!recurringIncomePublicId) return null;
    return { change: change as RecurringIncomeChange, recurringIncomePublicId };
}

export function parseBudgetChangedPayload(raw: unknown): BudgetChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!BUDGET_CHANGES.has(change as BudgetChange)) return null;
    const budgetPublicId = normalizePublicId(payload.budgetPublicId);
    if (!budgetPublicId) return null;
    return { change: change as BudgetChange, budgetPublicId };
}

export function parseSavingsGoalChangedPayload(raw: unknown): SavingsGoalChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!SAVINGS_GOAL_CHANGES.has(change as SavingsGoalChange)) return null;
    const savingsGoalPublicId = normalizePublicId(payload.savingsGoalPublicId);
    if (!savingsGoalPublicId) return null;
    return { change: change as SavingsGoalChange, savingsGoalPublicId };
}

export function parseImportChangedPayload(raw: unknown): ImportChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!IMPORT_CHANGES.has(change as ImportChange)) return null;
    const importPublicId = normalizePublicId(payload.importPublicId);
    if (!importPublicId) return null;
    return { change: change as ImportChange, importPublicId };
}

export function parseImportTemplateChangedPayload(raw: unknown): ImportTemplateChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!IMPORT_TEMPLATE_CHANGES.has(change as ImportTemplateChange)) return null;
    const templatePublicId = normalizePublicId(payload.templatePublicId);
    if (!templatePublicId) return null;
    return { change: change as ImportTemplateChange, templatePublicId };
}

export function parseAssetChangedPayload(raw: unknown): AssetChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!ASSET_CHANGES.has(change as AssetChange)) return null;
    const assetPublicId = normalizePublicId(payload.assetPublicId);
    if (!assetPublicId) return null;
    return { change: change as AssetChange, assetPublicId };
}

export function parseLiabilityChangedPayload(raw: unknown): LiabilityChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!LIABILITY_CHANGES.has(change as LiabilityChange)) return null;
    const liabilityPublicId = normalizePublicId(payload.liabilityPublicId);
    if (!liabilityPublicId) return null;
    return { change: change as LiabilityChange, liabilityPublicId };
}

export function parseContractChangedPayload(raw: unknown): ContractChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!CONTRACT_CHANGES.has(change as ContractChange)) return null;
    const contractPublicId = normalizePublicId(payload.contractPublicId);
    if (!contractPublicId) return null;
    return { change: change as ContractChange, contractPublicId };
}

export function parsePersonalLoanChangedPayload(raw: unknown): PersonalLoanChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!PERSONAL_LOAN_CHANGES.has(change as PersonalLoanChange)) return null;
    const personalLoanPublicId = normalizePublicId(payload.personalLoanPublicId);
    if (!personalLoanPublicId) return null;
    return { change: change as PersonalLoanChange, personalLoanPublicId };
}

export function parseSharedDebtChangedPayload(raw: unknown): SharedDebtChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!SHARED_DEBT_CHANGES.has(change as SharedDebtChange)) return null;
    const sharedDebtPublicId = normalizePublicId(payload.sharedDebtPublicId);
    if (!sharedDebtPublicId) return null;
    return { change: change as SharedDebtChange, sharedDebtPublicId };
}

export function parseExchangeChangedPayload(raw: unknown): ExchangeChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const change = typeof payload.change === 'string' ? payload.change.trim() : '';
    if (!EXCHANGE_CHANGES.has(change as ExchangeChange)) return null;
    const withUserPublicId = normalizePublicId(payload.withUserPublicId);
    if (!withUserPublicId) return null;
    const exchangePublicId = payload.exchangePublicId == null ? null : normalizePublicId(payload.exchangePublicId);
    return { change: change as ExchangeChange, exchangePublicId: exchangePublicId || null, withUserPublicId };
}

/** Payload `calendarRsvpChanged` validé, ou `null`. */
export function parseCalendarRsvpChangedPayload(raw: unknown): CalendarRsvpChangedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const eventPublicId = normalizePublicId(payload.eventPublicId);
    const userPublicId = normalizePublicId(payload.userPublicId);
    const status = typeof payload.status === 'string' ? payload.status.trim() : '';
    if (!eventPublicId || !status) return null;
    return { eventPublicId, userPublicId: userPublicId || null, status };
}

/** Normalise un item inbox / SignalR (metadata string → objet). */
export function normalizeAppNotification(raw: unknown): AppNotification | null {
    if (!raw || typeof raw !== 'object') return null;
    const n = raw as Record<string, unknown>;
    if (typeof n.id !== 'number') return null;

    return {
        id: n.id,
        type: (typeof n.type === 'string' ? n.type : 'other') as AppNotification['type'],
        title: typeof n.title === 'string' ? n.title : '',
        subtitle: typeof n.subtitle === 'string' ? n.subtitle : n.subtitle == null ? null : String(n.subtitle),
        message: typeof n.message === 'string' ? n.message : n.message == null ? null : String(n.message),
        metadata: parseNotificationMetadata(n.metadata),
        isRead: Boolean(n.isRead),
        readAt: typeof n.readAt === 'string' ? n.readAt : n.readAt == null ? null : String(n.readAt),
        link: typeof n.link === 'string' ? n.link : n.link == null ? null : String(n.link),
        photoUrl: typeof n.photoUrl === 'string' ? n.photoUrl : n.photoUrl == null ? null : String(n.photoUrl),
        createdAt: typeof n.createdAt === 'string' ? n.createdAt : '',
        snoozedUntil: typeof n.snoozedUntil === 'string' ? n.snoozedUntil : null,
        snoozedAt: typeof n.snoozedAt === 'string' ? n.snoozedAt : null,
        canSnooze: n.canSnooze === true
    };
}

export function normalizeNotificationsListResult(raw: unknown): NotificationsListResult {
    const result = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const itemsRaw = Array.isArray(result.items) ? result.items : [];
    const items = itemsRaw.map(normalizeAppNotification).filter((n): n is AppNotification => n != null);
    return {
        items,
        unreadCount: Number(result.unreadCount) || 0,
        snoozedCount: Number(result.snoozedCount) || 0,
        page: Number(result.page) || 1,
        pageSize: Number(result.pageSize) || items.length || 20,
        totalCount: Number(result.totalCount) || items.length
    };
}

export function normalizeNotificationReceivedPayload(raw: unknown): NotificationReceivedPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const payload = raw as Record<string, unknown>;
    const notification = normalizeAppNotification(payload.notification);
    if (!notification) return null;
    return {
        notification,
        unreadCount: Number(payload.unreadCount) || 0
    };
}
