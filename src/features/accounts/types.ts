export type AccountType = 'courant' | 'epargne' | 'credit' | 'cash' | 'investissement' | 'crypto' | 'other';

export type Currency = 'CHF' | 'EUR' | 'USD' | 'GBP';

export type AccountRole = 'owner' | 'viewer' | 'editor';
export type ShareRole = 'viewer' | 'editor';
export type ShareStatusRole = 'pending' | 'viewer' | 'editor';

/** Champs masquables pour un viewer (`balance` couvre initial + current). */
export type HiddenAccountField = 'iban' | 'accountNumber' | 'balance';

/**
 * Banque du compte (jamais masquée, même pour un viewer).
 * `name` = nom du tier, à afficher ; `bankName` = nom officiel SIX (sous-titre / infobulle).
 * `bankPublicId: null` = banque hors référentiel.
 */
export type AccountBank = {
    tierPublicId: string;
    name: string;
    bankPublicId: string | null;
    bankName: string | null;
    bic: string | null;
    iid: string | null;
};

export type Account = {
    publicId: string;
    name: string;
    type: AccountType;
    currency: Currency;
    /** Nullable pour un viewer si `balance` est dans `hiddenFields`. */
    initialBalance: number | null;
    /** Nullable pour un viewer si `balance` est dans `hiddenFields`. */
    currentBalance: number | null;
    iban: string | null;
    accountNumber: string | null;
    color: string | null;
    /** GUID du tier banque (= `bank.tierPublicId`). `null` = pas de banque. */
    institutionTierPublicId: string | null;
    /** Nom actuel du tier (= `bank.name`). Afficher tel quel — ne pas GET `/api/tiers/{id}` en editor/viewer. */
    institutionName: string | null;
    /** `null` si le compte n’a pas de banque (cash, etc.). */
    bank: AccountBank | null;
    isPrimary: boolean;
    isActive: boolean;
    createdAt: string;
    updatedAt: string | null;
    isOwned: boolean;
    myRole: AccountRole;
    /**
     * Champs masqués pour le destinataire courant.
     * Listé ici → afficher « caché » (même si une valeur non-null est renvoyée par erreur).
     * Owner / editor : toujours `[]`.
     */
    hiddenFields: HiddenAccountField[];
    /** Compte commun du foyer (titulaire technique : propriétaire du foyer ; tout membre y saisit des transactions). */
    isFamily?: boolean;
    /** Compte commun : l'utilisateur est propriétaire ou admin du foyer (modifier, archiver, supprimer). */
    familyCanManage?: boolean;
};

export type AccountShare = {
    publicId: string;
    userPublicId: string;
    displayName: string;
    photoUrl: string | null;
    role: ShareStatusRole;
    invitedRole: ShareRole | null;
    /** Champs masqués pour ce destinataire (pertinent si viewer / pending viewer). */
    hiddenFields: HiddenAccountField[];
    createdAt: string;
    updatedAt: string;
};

export type IncomingAccountShare = {
    publicId: string;
    accountPublicId: string;
    accountName: string;
    accountType: AccountType;
    currency: Currency;
    ownerPublicId: string;
    ownerDisplayName: string;
    ownerPhotoUrl: string | null;
    role: 'pending';
    invitedRole: ShareRole;
    /** Aperçu des champs qui seront masqués après acceptation. */
    hiddenFields: HiddenAccountField[];
    createdAt: string;
};

export type AccountsListResult = {
    items: Account[];
};

export type AccountSharesListResult = {
    items: AccountShare[];
};

export type IncomingAccountSharesResult = {
    items: IncomingAccountShare[];
};

export type CreateAccountPayload = {
    name: string;
    type: AccountType;
    currency?: Currency;
    initialBalance: number;
    iban?: string | null;
    accountNumber?: string | null;
    color?: string | null;
    isPrimary?: boolean;
    /** Un de mes tiers banque. Exclusif avec `bankPublicId` (`400` si les deux). */
    institutionTierPublicId?: string | null;
    /** Établissement du référentiel : le serveur réutilise ou crée le tier banque. */
    bankPublicId?: string | null;
    /** Empreinte `h:…` d’un IBAN chiffré (Coffre) : unicité sans voir l’IBAN. */
    ibanFingerprint?: string | null;
    /** Identifiant public choisi par le client (GUID minuscule) pour chiffrer avant l’envoi ; absent : le serveur le génère. */
    publicId?: string;
    /** Compte commun du foyer actif (propriétaire ou admin). */
    family?: boolean;
};

/**
 * PUT compte.
 * - Owner : état complet, banque résolue comme à la création. Courant / épargne : toujours renvoyer la banque actuelle.
 * - Editor : `name`, `accountNumber`, `color` ; banque `null` (= omise, non modifiable).
 */
export type UpdateAccountPayload = {
    name: string;
    accountNumber: string | null;
    color: string | null;
    type?: AccountType;
    currency?: Currency;
    initialBalance?: number;
    iban?: string | null;
    isPrimary?: boolean;
    institutionTierPublicId?: string | null;
    bankPublicId?: string | null;
    /** Empreinte `h:…` d’un IBAN chiffré (Coffre). */
    ibanFingerprint?: string | null;
};

export type InviteAccountSharePayload = {
    userPublicId: string;
    role: ShareRole;
    /**
     * Uniquement pour `viewer`. Omis → défaut `["iban","accountNumber"]`.
     * `[]` explicite = tout visible. Ignoré pour `editor`.
     */
    hiddenFields?: HiddenAccountField[];
};

export type UpdateAccountShareRolePayload = {
    role: ShareRole;
    /**
     * Uniquement pour `viewer`. Omis → conserve l’existant (sauf bascule editor→viewer → défaut).
     * `[]` explicite = tout visible. Ignoré pour `editor`.
     */
    hiddenFields?: HiddenAccountField[];
};

export type BalanceSnapshotSource = 'manual' | 'bank_import' | 'statement' | 'system';

export type AccountBalanceSnapshot = {
    publicId: string;
    accountPublicId: string;
    balance: number;
    snapshotAt: string;
    source: BalanceSnapshotSource;
    note: string | null;
    createdAt: string;
    updatedAt: string | null;
    /** Auteur du relevé — peut être null si inconnu / soft-deleted. */
    createdByUserPublicId: string | null;
    createdByDisplayName: string | null;
    createdByPhotoUrl: string | null;
    /** Solde calculé par l'application à la date du relevé : l'écart se lit contre lui, pas contre le solde d'aujourd'hui. */
    computedBalance?: number | null;
    /** Période pointée et verrouillée que ce relevé ferme ; `null` si elle est ouverte. */
    lockedAt?: string | null;
    /** Premier jour verrouillé (`yyyy-MM-dd`) ; `null` depuis l'ouverture du compte. */
    lockedFrom?: string | null;
    lockedTo?: string | null;
};

export type AccountBalanceSnapshotsListResult = {
    items: AccountBalanceSnapshot[];
    page: number;
    pageSize: number;
    totalCount: number;
};

export type ListBalanceSnapshotsQuery = {
    page?: number;
    pageSize?: number;
};

export type CreateBalanceSnapshotPayload = {
    balance: number;
    /** ISO UTC (`…Z`). Date calendaire convertie via `ymdToSnapshotIso` (aujourd’hui = maintenant, passé = midi UTC). */
    snapshotAt: string;
    note?: string | null;
};

/** PUT complet — mêmes champs que create. Ne pas envoyer `source`. `note: null` efface. */
export type UpdateBalanceSnapshotPayload = {
    balance: number;
    snapshotAt: string;
    note: string | null;
    /** Confirme le retrait du verrou, quand le relevé ferme ou ouvre une période verrouillée. */
    unlockPeriod?: boolean;
};

/** Période entre deux relevés de solde : les opérations pointées doivent expliquer l'écart entre les deux soldes. */
export type ReconciliationSummary = {
    accountPublicId: string;
    balanceSnapshotPublicId: string;
    openingSnapshotPublicId: string | null;
    currency: Currency;
    /** Premier jour (`yyyy-MM-dd`) ; `null` depuis l'ouverture du compte. */
    from: string | null;
    to: string;
    openingBalance: number;
    closingBalance: number;
    expectedTotal: number;
    pointedTotal: number;
    /** Reste à expliquer. À zéro, la période peut être verrouillée. */
    difference: number;
    pointedCount: number;
    unpointedCount: number;
    unpointedTotal: number;
    lockedAt: string | null;
};

export type ReconciliationItem = {
    transactionPublicId: string;
    operationDate: string;
    valueDate: string | null;
    label: string;
    /** Montant signé, dans la devise du compte. */
    amount: number;
    pointed: boolean;
    /** Datée d'une période précédente déjà verrouillée, où elle n'a pas été pointée. */
    carriedOver: boolean;
};

export type Reconciliation = {
    summary: ReconciliationSummary;
    /** De la plus ancienne à la plus récente. */
    items: ReconciliationItem[];
    page: number;
    pageSize: number;
    totalCount: number;
};

/** Opérations à pointer (500 au plus), ou toutes celles de l'écran. */
export type PointTransactionsPayload = { transactionPublicIds: string[]; pointed: boolean } | { all: true; pointed: boolean };

export const ACCOUNT_TYPES: AccountType[] = ['courant', 'epargne', 'credit', 'cash', 'investissement', 'crypto', 'other'];

/** Types de compte pour lesquels une banque est obligatoire. */
export const BANK_REQUIRED_ACCOUNT_TYPES: readonly AccountType[] = ['courant', 'epargne'];

export const CURRENCIES: Currency[] = ['CHF', 'EUR', 'USD', 'GBP'];

export const ACCOUNT_COLOR_PRESETS = ['#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#64748B'] as const;

export const HIDDEN_ACCOUNT_FIELDS: HiddenAccountField[] = ['iban', 'accountNumber', 'balance'];

/** Défaut serveur à l’invitation viewer si `hiddenFields` est omis. */
export const DEFAULT_VIEWER_HIDDEN_FIELDS: HiddenAccountField[] = ['iban', 'accountNumber'];
