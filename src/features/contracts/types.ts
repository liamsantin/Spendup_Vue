/**
 * Contrats — API `/api/contracts` (voir `docs/features/contracts/contract.md`).
 * Un contrat porte les dates (échéance, reconduction, préavis) ; l'argent reste dans les récurrences liées.
 * Échéances et statut effectif sont calculés par l'API au jour du lecteur.
 */

export const CONTRACT_TYPES = ['assurance', 'abonnement', 'loyer', 'leasing', 'credit', 'service', 'other'] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];

export const CONTRACT_STATUSES = ['active', 'suspendu', 'resilie', 'expire'] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const CONTRACT_NOTICE_UNITS = ['days', 'months'] as const;
export type ContractNoticeUnit = (typeof CONTRACT_NOTICE_UNITS)[number];

export const CONTRACT_NOTICE_TERMS = ['term', 'endOfMonth', 'endOfQuarter', 'anyDay'] as const;
export type ContractNoticeTerm = (typeof CONTRACT_NOTICE_TERMS)[number];

export const CONTRACT_NAME_MAX = 150;
export const CONTRACT_NUMBER_MAX = 100;
export const CONTRACT_NOTES_MAX = 2000;
export const CONTRACT_RENEWAL_MONTHS_MAX = 120;
export const CONTRACT_NOTICE_DAYS_MAX = 730;
export const CONTRACT_NOTICE_MONTHS_MAX = 24;
export const CONTRACT_REMINDER_DAYS_MAX = 365;
export const CONTRACT_DEFAULT_RENEWAL_MONTHS = 12;
/** Seuil « à résilier bientôt » de la liste. */
export const CONTRACT_SOON_DAYS = 60;

export const CONTRACT_NOT_FOUND_MESSAGE = 'Contrat introuvable.';

/** Charge ou revenu récurrent lié. */
export type ContractLinkedRecurring = {
    publicId: string;
    name: string;
    amount: number;
    currency: string;
    frequency: string;
    endDate: string | null;
    isActive: boolean;
};

export type Contract = {
    publicId: string;
    name: string;
    type: ContractType;
    status: ContractStatus;
    /** Dates civiles `yyyy-MM-dd`. */
    startDate: string;
    endDate: string | null;
    renewalAuto: boolean;
    renewalMonths: number | null;
    noticeValue: number | null;
    noticeUnit: ContractNoticeUnit;
    /** Terme saisi ; `null` = déduit (voir `effectiveNoticeTerm`). */
    noticeTerm: ContractNoticeTerm | null;
    effectiveNoticeTerm: ContractNoticeTerm;
    termEnd: string | null;
    nextPossibleEnd: string | null;
    cancellationDeadline: string | null;
    daysToDeadline: number | null;
    cancellationSentOn: string | null;
    cancellationEffectiveOn: string | null;
    tierPublicId: string | null;
    tierName: string | null;
    contractNumber: string | null;
    reminderDaysBefore: number | null;
    notes: string | null;
    isFamily: boolean;
    canManage: boolean;
    expenses: ContractLinkedRecurring[];
    incomes: ContractLinkedRecurring[];
    createdAt: string;
    updatedAt: string | null;
};

export type ContractsListResult = { items: Contract[] };

/** Contrat proposé pour une charge sans contrat (reprise de l'existant, phase 5) ; rien n'est créé sans accord. */
export type ContractSuggestion = {
    recurringExpensePublicId: string;
    name: string;
    type: ContractType;
    startDate: string;
    /** Veille du renouvellement de la fiche d'assurance, sinon `null`. */
    endDate: string | null;
    renewalAuto: boolean;
    /** Numéro de police de la fiche d'assurance. */
    contractNumber: string | null;
    tierPublicId: string | null;
    tierName: string | null;
    isFamily: boolean;
    amount: number;
    currency: string;
    frequency: string;
};

export type ContractSuggestionsResult = { items: ContractSuggestion[] };

/** Types de charge repris en phase 5 (les autres se lient à la main depuis le formulaire). */
export const CONTRACT_SUGGESTION_EXPENSE_TYPES = ['assurance', 'abonnement', 'loyer', 'leasing', 'credit'] as const;

export type ContractPayload = {
    name: string;
    type: ContractType;
    startDate: string;
    endDate: string | null;
    renewalAuto: boolean;
    renewalMonths: number | null;
    noticeValue: number | null;
    noticeUnit: ContractNoticeUnit;
    noticeTerm: ContractNoticeTerm | null;
    tierPublicId: string | null;
    contractNumber: string | null;
    reminderDaysBefore: number | null;
    notes: string | null;
    recurringExpensePublicIds: string[] | null;
    recurringIncomePublicIds?: string[] | null;
    family?: boolean;
};

export type ContractCancellationPayload = {
    sentOn: string | null;
    effectiveOn: string | null;
    endRecurring: boolean;
    /** Arrêter aussi les revenus liés (faux par défaut). */
    endIncomes?: boolean;
};
