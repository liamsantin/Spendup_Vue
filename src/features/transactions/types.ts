import type { TransactionSort } from '@/features/transactions/format';
import type { TransactionSplitPart } from '@/features/transactions/split';
import type { TransactionTaxNatureStatus } from '@/features/transactions/tax-nature';

export type TransactionType = 'depense' | 'revenu' | 'transfert';
export type TransactionStatus = 'validee';
export type TransactionSource = 'manuelle' | 'recurrence' | 'import';
export type MovementSens = 'debit' | 'credit';

export type TransactionFile = {
    publicId: string;
    nameOriginal: string;
    sizeBytes: number;
    mimeType: string;
};

export type TransactionMovement = {
    accountPublicId: string;
    /** `null` si le viewer a le solde masqué sur un compte touché. */
    amount: number | null;
    sens: MovementSens;
    /** Vu sur un relevé de la banque (pointage entre deux relevés de solde). */
    pointed?: boolean;
};

/** Change d'un transfert entre devises. Montants `null` si le viewer a le solde masqué sur un compte touché. */
export type TransactionExchange = {
    /** Montant reçu, dans la devise du compte cible. */
    counterpartyAmount: number | null;
    counterpartyCurrency: string;
    /** Frais compris dans le montant débité, dans la devise du compte source. */
    feeAmount: number | null;
    /** Taux réel hors frais : `1 devise débitée = taux devise reçue`. */
    rate: number | null;
};

export type Transaction = {
    publicId: string;
    type: TransactionType;
    status: TransactionStatus;
    source: TransactionSource;
    /** Présent si `source === "recurrence"`. */
    recurringExpensePublicId: string | null;
    recurringIncomePublicId: string | null;
    duePublicId: string | null;
    /** Montant prévu de l’échéance, si `source === "recurrence"` (API ou cache local). */
    duePlannedAmount: number | null;
    label: string;
    /** `null` si le viewer a le solde masqué. */
    amount: number | null;
    currency: string;
    /** Date calendaire `yyyy-MM-dd`. */
    operationDate: string;
    /** Date calendaire `yyyy-MM-dd`, ou `null`. */
    valueDate: string | null;
    paymentMethodPublicId: string | null;
    categoryPublicId: string | null;
    /** Contrepartie **personnelle** : `null` aussi quand le tier appartient à un co-détenteur. */
    tierPublicId: string | null;
    createdByUserPublicId: string;
    createdByDisplayName: string;
    createdByPhotoUrl: string | null;
    createdAt: string;
    updatedAt: string | null;
    movements: TransactionMovement[];
    /** Transfert entre devises seulement ; `amount` et `currency` sont alors le montant débité, frais compris. */
    exchange?: TransactionExchange | null;
    /** Justificatifs PDF. Toujours un tableau (éventuellement vide). */
    files: TransactionFile[];
    /**
     * Objectif d’épargne lié. `null` si détaché, ou si le viewer n’est pas le propriétaire
     * (ami sur un compte partagé).
     */
    savingsGoalPublicId: string | null;
    /**
     * Tags **de l’utilisateur courant**, triés par nom. Jamais `null` (tableau vide).
     * Sur un compte partagé : uniquement tes libellés, pas ceux du co-détenteur.
     */
    tagPublicIds: string[];
    /**
     * Actif du patrimoine lié. `null` si détaché, si l’actif est supprimé,
     * ou si le viewer n’en est pas le propriétaire (compte partagé).
     */
    assetPublicId: string | null;
    /** Nature fiscale confirmée sur la transaction (module Impôts), ou `null`. */
    taxNature?: string | null;
    /** `confirmee`, `ecartee`, ou `null` : la suggestion de la catégorie s'applique. */
    taxNatureStatus?: TransactionTaxNatureStatus | null;
    /** Enfant gardé, pour la nature « garde ». */
    taxBeneficiary?: string | null;
    /** Autre jambe du virement interne relié : la transaction n'est alors ni une dépense ni un revenu. */
    internalTransferPublicId?: string | null;
    /** Ventilation **du lecteur** sur plusieurs catégories (dépense seulement) ; vide sinon. `categoryPublicId` est alors la plus grosse part. */
    splits?: TransactionSplitPart[];
};

export type TransactionList = {
    items: Transaction[];
    page: number;
    pageSize: number;
    totalCount: number;
};

export type ListTransactionsQuery = {
    accountPublicId?: string;
    categoryPublicId?: string;
    tagPublicId?: string;
    tierPublicId?: string;
    recurringExpensePublicId?: string;
    recurringIncomePublicId?: string;
    /** Transactions accessibles liées à cet actif. 404 si l’actif est inconnu, à autrui ou supprimé. */
    assetPublicId?: string;
    /** Type filtré par le serveur, avant la pagination : `totalCount` porte sur ce type seul. */
    type?: TransactionType;
    from?: string;
    to?: string;
    /**
     * Recherche serveur (100 car. max) : chaque mot doit apparaître dans le libellé, le montant, les dates,
     * le compte, la catégorie, les tags, le tiers, le moyen de paiement ou les justificatifs.
     */
    search?: string;
    /** Bornes de montant (valeur absolue, incluses), filtrées par le serveur avant la pagination. */
    minAmount?: number | null;
    maxAmount?: number | null;
    paymentMethodPublicId?: string;
    /** Budget (période courante) : `in` = dépenses comptées, `out` = dépenses modifiables à y ajouter. Filtré par le serveur. */
    budgetPublicId?: string;
    budgetScope?: 'in' | 'out';
    savingsGoalPublicId?: string;
    /** Tri serveur, pour que les pages chargées soient les premières dans cet ordre. */
    sort?: TransactionSort;
    page?: number;
    pageSize?: number;
};

/** Change d'un transfert entre devises : montant reçu obligatoire, frais compris dans `amount` ; refusés partout ailleurs. */
export type TransactionExchangePayload = {
    counterpartyAmount?: number;
    feeAmount?: number;
};

/** Confirme une écriture dans une période pointée et verrouillée (`409 PERIOD_LOCKED` sinon) : le verrou est retiré. */
export type UnlockPeriodPayload = { unlockPeriod?: boolean };

export type CreateTransactionPayload = {
    type: TransactionType;
    accountPublicId: string;
    counterpartyAccountPublicId?: string | null;
    label: string;
    amount: number;
    operationDate: string;
    valueDate?: string | null;
    paymentMethodPublicId?: string | null;
    categoryPublicId?: string | null;
    tierPublicId?: string | null;
    /** Lien optionnel vers un template de charge (type `depense`). */
    recurringExpensePublicId?: string | null;
    /** Lien optionnel vers un template de revenu (type `revenu`). */
    recurringIncomePublicId?: string | null;
    /** PDF déjà uploadés via `/api/files`. Max 5, dédupliqués côté API. */
    filePublicIds?: string[];
    /** Objectif d’épargne optionnel. Refusé si l’objectif n’a pas de compte / devise / mouvement. */
    savingsGoalPublicId?: string | null;
    /** Actif du patrimoine. Absent ou `null` : pas de rattachement. */
    assetPublicId?: string | null;
    /** Max 10, doublons ignorés. Omis ou `[]` = aucun tag. */
    tagPublicIds?: string[];
} & TransactionExchangePayload &
    UnlockPeriodPayload;

export type UpdateTransactionPayload = {
    label: string;
    amount: number;
    operationDate: string;
    valueDate: string | null;
    paymentMethodPublicId: string | null;
    categoryPublicId: string | null;
    /** État complet : `null` détache le tier. */
    tierPublicId: string | null;
    /** État complet : `null` détache le template de charge. */
    recurringExpensePublicId: string | null;
    /** État complet : `null` détache le template de revenu. */
    recurringIncomePublicId: string | null;
    /** État complet : omettre ou `null` détache l’objectif. */
    savingsGoalPublicId: string | null;
    /** État complet : omettre ou `null` détache l’actif. Renvoyer la valeur lue pour le conserver. */
    assetPublicId: string | null;
    /** État complet : omettre ou `[]` détache **tes** tags (ceux d’un co-détenteur restent). */
    tagPublicIds: string[];
} & TransactionExchangePayload &
    UnlockPeriodPayload;

export type AttachTransactionFilePayload = {
    filePublicId: string;
};

export const TRANSACTION_TYPES: TransactionType[] = ['depense', 'revenu', 'transfert'];

export const TRANSACTION_LABEL_MAX = 255;
export const TRANSACTION_SEARCH_MAX = 100;
export const TRANSACTION_PAGE_SIZE_DEFAULT = 50;
export const TRANSACTION_PAGE_SIZE_MAX = 200;
/** Justificatifs PDF par transaction. */
export const TRANSACTION_FILES_MAX = 5;
export const FILE_ALREADY_LINKED_MESSAGE = 'Fichier déjà lié.';
export const TRANSACTION_MAX_FILES_MESSAGE = 'Une transaction accepte au plus 5 fichiers.';
export const TRANSACTION_ASSET_ALREADY_LINKED_MESSAGE = 'Cette transaction est déjà liée à un autre actif.';

/** Commerçant lu sur un ticket, pour proposer tier et catégorie. */
export type ReceiptSuggestionPayload = { accountPublicId: string; merchant: string; amount: number | null };

/** Tier et catégorie proposés (ou `null`). */
export type ReceiptSuggestion = { tierPublicId: string | null; categoryPublicId: string | null };
