/** Types d’événements inbox (sécu + amis produits). Anciens types amis peuvent rester en historique. */
export type NotificationType =
    | 'loginNewDevice'
    | 'securityAlert'
    | 'friendRequest'
    | 'friendAccepted'
    /** @deprecated plus produit — historique inbox uniquement */
    | 'friendRefused'
    /** @deprecated plus produit — historique inbox uniquement */
    | 'friendCanceled'
    /** @deprecated plus produit — historique inbox uniquement */
    | 'friendRemoved'
    /** @deprecated plus produit — historique inbox uniquement */
    | 'friendBlocked'
    | 'accountShareInvite'
    | 'accountShareAccepted'
    | 'accountShareRefused'
    | 'accountShareRevoked'
    | 'accountShareLeft'
    | 'accountShareRoleChanged'
    | 'budgetAlert'
    | 'savingsGoalReached'
    | 'sharedDebtCreated'
    | 'sharedDebtSettled'
    | 'sharedDebtCanceled'
    /** Roadmap Échanges, phase 1 : rappel (débiteur), remboursement déclaré (créancier), contesté (débiteur). */
    | 'sharedDebtReminder'
    | 'sharedDebtRepaymentDeclared'
    | 'sharedDebtRepaymentContested'
    /** Roadmap Échanges, phase 3 : envoi reçu (destinataire), envoi expiré (expéditeur). */
    | 'exchangeReceived'
    | 'exchangeExpired'
    | 'taxDeadline'
    | 'taxJointInvite'
    | 'aidReminder'
    /** Échéance de charge réglée plus cher que prévu (lot 3e). */
    | 'recurringPriceIncrease'
    /** Carte qui expire dans les 30 jours (lot 3e). */
    | 'paymentMethodExpiring'
    /** Dernier jour pour résilier un contrat qui approche (roadmap Contrats, phase 3). */
    | 'contractCancellationDeadline'
    | 'familyInvitation'
    | 'familyInvitationAnswered'
    | 'familyMemberJoined'
    | 'familyMemberLeft'
    | 'familyMemberRemoved'
    | 'familyRoleChanged'
    | 'familyOwnershipTransferred'
    | 'familyDissolved'
    | 'familyPlanLapsed'
    | 'familyPlanReadOnly'
    | 'other'
    | (string & {});

/** Item inbox — même forme REST / SignalR (camelCase). `metadata` est toujours un objet côté front (string JSON API parsée). */
export type AppNotification = {
    id: number;
    type: NotificationType;
    title: string;
    subtitle: string | null;
    message: string | null;
    /** Objet parsé ; l’API peut renvoyer une string JSON brute. */
    metadata?: Record<string, unknown> | null;
    isRead: boolean;
    readAt: string | null;
    link: string | null;
    photoUrl: string | null;
    createdAt: string;
    /** Retour prévu d’une notification reportée ; `null` dans la boîte. */
    snoozedUntil?: string | null;
    /** Dernier report, gardé après le retour. */
    snoozedAt?: string | null;
    /** Faux pour la sécurité du compte et l’accès au dossier pour les proches. */
    canSnooze?: boolean;
};

/** `POST /api/notifications/{id}/snooze` : retour à l’heure des rappels du jour choisi. */
export const SNOOZE_DELAYS = ['tomorrow', 'threeDays', 'nextWeek'] as const;
export type SnoozeDelay = (typeof SNOOZE_DELAYS)[number];

export type NotificationsListResult = {
    items: AppNotification[];
    unreadCount: number;
    snoozedCount: number;
    page: number;
    pageSize: number;
    totalCount: number;
};

export type UnreadCountResult = {
    unreadCount: number;
};

export type MarkAllReadResult = {
    markedCount: number;
    unreadCount: number;
};

export type DeleteAllNotificationsResult = {
    deletedCount: number;
};

/** Payload SignalR `inboxCleared` — inbox vidée (multi-appareils). */
export type InboxClearedPayload = {
    unreadCount: number;
};

export type NotificationConnectedPayload = {
    connectionId: string;
    userId: string;
};

/** Payload SignalR `sessionEnded` — session invalidée côté API. */
export type SessionEndedPayload = {
    reason: 'session_ended' | (string & {});
    /** Appareil ciblé ; `null` = toutes les sessions. */
    deviceIdentifier: string | null;
};

export type NotificationReceivedPayload = {
    notification: AppNotification;
    unreadCount: number;
};

/** Payload SignalR `friendshipChanged` — live sans inbox / badge. */
export type FriendshipChange = 'refused' | 'canceled' | 'blocked' | 'removed' | 'nicknameUpdated';

export type FriendshipChangedPayload = {
    change: FriendshipChange;
    friendshipPublicId: string;
};

/**
 * Payload SignalR `accountChanged` — sync live même si pushNotifications est off
 * (archive/restore/visibilité/relevés/révocation/changement de rôle). Les notifs inbox
 * restent pour historique/badge ; ne pas compter uniquement sur elles pour la liste.
 */
export type AccountChange =
    | 'archived'
    | 'restored'
    | 'visibility'
    | 'updated'
    | 'balanceSnapshotCreated'
    | 'balanceSnapshotUpdated'
    | 'balanceSnapshotDeleted'
    /** Opérations pointées sur un relevé de solde, période verrouillée ou déverrouillée. */
    | 'reconciliationUpdated'
    | 'revoked'
    | 'roleChanged'
    | 'paymentMethodCreated'
    | 'paymentMethodUpdated'
    | 'paymentMethodDeleted'
    | 'transactionCreated'
    | 'transactionUpdated'
    | 'transactionDeleted'
    | 'transactionsImported'
    | 'transactionsReverted'
    | 'investmentOperationCreated'
    | 'investmentOperationUpdated'
    | 'investmentOperationDeleted'
    | 'investmentPriceUpdated';

export type AccountChangedPayload = {
    change: AccountChange;
    accountPublicId: string;
};

/** Payload SignalR `categoryChanged` — sync de l’arbre perso (acteur inclus). */
export type CategoryChange = 'categoryCreated' | 'categoryUpdated' | 'categoryDeleted';

export type CategoryChangedPayload = {
    change: CategoryChange;
    categoryPublicId: string;
};

/** Payload SignalR `tagChanged` — sync du vocabulaire perso (acteur inclus, pas d’inbox). */
export type TagChange = 'tagCreated' | 'tagUpdated' | 'tagDeleted';

export type TagChangedPayload = {
    change: TagChange;
    tagPublicId: string;
};

/** Payload SignalR `tierChanged` — sync de l’annuaire de tiers perso (acteur inclus). */
export type TierChange = 'tierCreated' | 'tierUpdated' | 'tierDeleted';

export type TierChangedPayload = {
    change: TierChange;
    tierPublicId: string;
};

/** Payload SignalR `recurringExpenseChanged` — templates perso (acteur inclus, pas d’inbox). */
export type RecurringExpenseChange = 'recurringExpenseCreated' | 'recurringExpenseUpdated' | 'recurringExpenseDeleted';

export type RecurringExpenseChangedPayload = {
    change: RecurringExpenseChange;
    recurringExpensePublicId: string;
};

/** Payload SignalR `recurringIncomeChanged` — templates perso (acteur inclus, pas d’inbox). */
export type RecurringIncomeChange = 'recurringIncomeCreated' | 'recurringIncomeUpdated' | 'recurringIncomeDeleted';

export type RecurringIncomeChangedPayload = {
    change: RecurringIncomeChange;
    recurringIncomePublicId: string;
};

/** Payload SignalR `budgetChanged` — sync CRUD perso (acteur inclus, pas d’inbox). */
export type BudgetChange = 'budgetCreated' | 'budgetUpdated' | 'budgetDeleted';

export type BudgetChangedPayload = {
    change: BudgetChange;
    budgetPublicId: string;
};

/** Payload SignalR `savingsGoalChanged` — sync CRUD perso (acteur inclus, pas d’inbox). */
export type SavingsGoalChange = 'savingsGoalCreated' | 'savingsGoalUpdated' | 'savingsGoalDeleted';

export type SavingsGoalChangedPayload = {
    change: SavingsGoalChange;
    savingsGoalPublicId: string;
};

/** Payload SignalR `importChanged` — imports du créateur, session acteur incluse (sync multi-onglets). */
export type ImportChange = 'importCreated' | 'importUpdated' | 'importCommitted' | 'importCancelled' | 'importReverted' | 'importDeleted';

export type ImportChangedPayload = {
    change: ImportChange;
    importPublicId: string;
};

/** Payload SignalR `importTemplateChanged` — modèles d’import perso (acteur inclus, pas d’inbox). */
export type ImportTemplateChange = 'importTemplateCreated' | 'importTemplateUpdated' | 'importTemplateDeleted';

export type ImportTemplateChangedPayload = {
    change: ImportTemplateChange;
    templatePublicId: string;
};

/** Payload SignalR `assetChanged` — actifs patrimoniaux perso (acteur inclus, pas d’inbox). */
export type AssetChange = 'assetCreated' | 'assetUpdated' | 'assetDeleted' | 'assetRealEstateChanged';

export type AssetChangedPayload = {
    change: AssetChange;
    assetPublicId: string;
};

/** Payload SignalR `liabilityChanged` — passifs perso (acteur inclus, pas d’inbox). */
export type LiabilityChange = 'liabilityCreated' | 'liabilityUpdated' | 'liabilityDeleted';

export type LiabilityChangedPayload = {
    change: LiabilityChange;
    liabilityPublicId: string;
};

/** Payload SignalR `contractChanged` — contrats (acteur inclus, membres du foyer, pas d’inbox). */
export type ContractChange = 'contractCreated' | 'contractUpdated' | 'contractDeleted';

export type ContractChangedPayload = {
    change: ContractChange;
    contractPublicId: string;
};

/** Payload SignalR `personalLoanChanged` — prêts entre personnes perso (acteur inclus, pas d’inbox). */
export type PersonalLoanChange = 'personalLoanCreated' | 'personalLoanUpdated' | 'personalLoanDeleted';

export type PersonalLoanChangedPayload = {
    change: PersonalLoanChange;
    personalLoanPublicId: string;
};

/** Payload SignalR `sharedDebtChanged` — dettes entre amis (créancier **et** débiteur). */
export type SharedDebtChange =
    | 'sharedDebtCreated'
    | 'sharedDebtUpdated'
    | 'sharedDebtSettled'
    | 'sharedDebtCanceled'
    | 'sharedDebtDeleted'
    | 'sharedDebtReminded'
    | 'sharedDebtRepaymentDeclared'
    | 'sharedDebtRepaymentContested';

export type SharedDebtChangedPayload = {
    change: SharedDebtChange;
    sharedDebtPublicId: string;
};

/** Payload SignalR `exchangeChanged` — fil d’échanges avec une personne (roadmap Échanges). */
export type ExchangeChange = 'exchangeCreated' | 'exchangeAcked' | 'exchangeUpdated' | 'exchangesCleared';

export type ExchangeChangedPayload = {
    change: ExchangeChange;
    /** Entrée concernée ; null quand tout le fil a changé (blocage). */
    exchangePublicId: string | null;
    /** L’autre personne, vue du destinataire du message. */
    withUserPublicId: string;
};

/** Payload SignalR `calendarRsvpChanged` — un invité a répondu à un événement (organisateur et autres invités). */
export type CalendarRsvpChangedPayload = {
    eventPublicId: string;
    /** Nul pour un invité sans compte (réponse par le lien de l'e-mail). */
    userPublicId: string | null;
    status: string;
};

export type NotificationsListQuery = {
    page?: number;
    pageSize?: number;
    unreadOnly?: boolean;
    /** Seulement les reportées, retour le plus proche d’abord. */
    snoozed?: boolean;
};
