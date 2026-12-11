/** Échanges entre deux personnes (roadmap Échanges) : fil éphémère d’envois et de signaux. */

export const EXCHANGE_KINDS = [
    'file',
    'tier',
    'categoryTemplate',
    'budgetTemplate',
    'debtReminder',
    'repaymentDeclared',
    'repaymentContested'
] as const;
export type ExchangeKind = (typeof EXCHANGE_KINDS)[number];

export const EXCHANGE_STATUSES = ['pending', 'accepted', 'refused', 'withdrawn', 'expired', 'sent'] as const;
export type ExchangeStatus = (typeof EXCHANGE_STATUSES)[number];

export const EXCHANGE_ACKS = ['received', 'thanks', 'onIt'] as const;
export type ExchangeAck = (typeof EXCHANGE_ACKS)[number];

export type ExchangeDirection = 'sent' | 'received';

export type ExchangePerson = {
    publicId: string;
    username: string | null;
    firstName: string | null;
    name: string | null;
    profilePicture: string | null;
    nickname: string | null;
    isFriend: boolean;
    isHouseholdMember: boolean;
    /** La paire tient : rappels, déclarations, accusés et envois possibles. */
    canExchange: boolean;
};

export type ExchangeBalanceLine = {
    currency: string;
    /** Positif : la personne me doit. */
    net: number;
};

export type ExchangeDebtSignal = {
    sharedDebtPublicId: string | null;
    label: string;
    amount: number;
    currency: string;
};

/** Fichier porté par un envoi, figé à l’envoi. */
export type ExchangeFile = {
    name: string;
    extension: string;
    mimeType: string;
    sizeBytes: number;
    documentDate: string | null;
};

export type ExchangeEntry = {
    publicId: string;
    kind: ExchangeKind;
    status: ExchangeStatus;
    direction: ExchangeDirection;
    withUserPublicId: string;
    note: string | null;
    debt: ExchangeDebtSignal | null;
    ack: ExchangeAck | null;
    ackAt: string | null;
    canAck: boolean;
    createdAt: string;
    respondedAt: string | null;
    expiresAt: string | null;
    erasesAt: string;
    /** Envoi `file` : le fichier porté. */
    file?: ExchangeFile | null;
    /** Ce que l’acceptation a créé chez moi (destinataire seulement). */
    copiedRefPublicId?: string | null;
    /** Je suis le destinataire, l’envoi attend et la paire tient. */
    canAccept?: boolean;
    /** Je suis l’expéditeur et l’envoi attend encore. */
    canWithdraw?: boolean;
};

/** Envoi d’un objet (phase 3 : un fichier). */
export type SendExchangeRequest = {
    recipientUserPublicId: string;
    kind: 'file';
    filePublicId: string;
    note?: string | null;
};

/** Longueur maximale de la note d’un envoi. */
export const EXCHANGE_NOTE_MAX = 280;

export type ExchangeThread = {
    person: ExchangePerson;
    openDebtBalance: ExchangeBalanceLine[];
    openDebtCount: number;
    shareCount: number;
    retentionDays: number;
    items: ExchangeEntry[];
    page: number;
    pageSize: number;
    totalCount: number;
};

export type ExchangeSummaryItem = {
    userPublicId: string;
    pendingCount: number;
    repaymentsToConfirm: number;
};

export type ExchangeSummary = {
    items: ExchangeSummaryItem[];
};

export type ExchangePendingItem = {
    entry: ExchangeEntry;
    from: ExchangePerson;
};

export type ExchangePendingList = {
    items: ExchangePendingItem[];
};

export const EXCHANGE_THREAD_PAGE_SIZE = 20;
