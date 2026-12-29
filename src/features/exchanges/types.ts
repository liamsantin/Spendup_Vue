/** Échanges entre deux personnes (roadmap Échanges) : fil éphémère d’envois et de signaux. */
import type { BudgetPeriode, BudgetRollover } from '@/features/budgets/types';
import type { CategoryType, SpendingKind } from '@/features/categories/types';
import type { TierNature } from '@/features/tiers/types';
import type { ImportMapping, ImportSourceType } from '@/features/imports/types';

export const EXCHANGE_KINDS = [
    'file',
    'tier',
    'categoryTemplate',
    'budgetTemplate',
    'importTemplate',
    'categorizationRules',
    'recurringExpense',
    'expenseShare',
    'savingsGoal',
    'tags',
    'toolResult',
    'contract',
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

/** Fiche tiers portée par un envoi, figée à l’envoi ; les champs du Coffre de l’expéditeur ne partent pas. */
export type ExchangeTier = {
    name: string;
    nature: TierNature;
    email: string | null;
    phone: string | null;
    website: string | null;
    iban: string | null;
    donationEligible: boolean;
    /** Seulement si l’expéditeur a coché « inclure la note ». */
    notes: string | null;
    /** Des champs protégés par le Coffre de l’expéditeur n’ont pas été envoyés. */
    protectedOmitted: boolean;
    /** Destinataire d’un envoi ouvert : j’ai déjà un tiers à ce nom. */
    nameTaken: boolean;
};

/** Catégorie d’un modèle de catégories, figée à l’envoi : ni nature fiscale, ni règle, ni montant. */
export type ExchangeCategoryNode = {
    name: string;
    type: CategoryType;
    color: string | null;
    icone: string | null;
    spendingKind: SpendingKind | null;
    children: ExchangeCategoryNode[];
};

/** Ligne d’un modèle de budget, figée à l’envoi. */
export type ExchangeBudgetLine = {
    name: string;
    limitAmount: number;
    currency: string;
    periode: BudgetPeriode;
    rollover: BudgetRollover;
    /** Chemin de la catégorie chez l’expéditeur (racine d’abord) ; null : budget global. */
    categoryPath: string[] | null;
    categoryType: CategoryType | null;
};

/** Modèle d’import bancaire, figé à l’envoi : lecture du fichier, sans compte ni donnée importée. */
export type ExchangeImportTemplate = {
    name: string;
    sourceType: ImportSourceType;
    /** Banque du modèle chez l’expéditeur (nom seulement). */
    bankName: string | null;
    mapping: ImportMapping;
};

/** Règle de catégorisation, figée à l’envoi : ni tiers ni nature fiscale. */
export type ExchangeCategorizationRule = {
    name: string;
    labelContains: string;
    minAmount: number | null;
    maxAmount: number | null;
    sens: string;
    /** Chemin de la catégorie cible chez l’expéditeur (racine d’abord). */
    categoryPath: string[];
    categoryType: CategoryType;
};

/** Charge récurrente (abonnement, loyer…), figée à l’envoi : ni compte ni note. */
export type ExchangeRecurringExpense = {
    name: string;
    expenseType: string;
    frequency: string;
    plannedAmount: number;
    currency: string;
    nextDueDate: string | null;
    tierName: string | null;
    categoryPath: string[] | null;
    categoryType: CategoryType | null;
};

/** Dépense à partager : accepter crée la dette (l’expéditeur créancier). */
export type ExchangeExpenseShare = {
    label: string;
    date: string;
    totalAmount: number;
    shareAmount: number;
    currency: string;
    dueDate: string | null;
};

/** Objectif d’épargne proposé. */
export type ExchangeSavingsGoal = {
    name: string;
    targetAmount: number;
    currency: string;
    targetDate: string | null;
};

/**
 * Modèle de contrat (roadmap Contrats, D8) : ni numéro, ni dates, ni note, ni documents. Le destinataire crée le sien
 * (début : aujourd’hui) et y saisit ses dates.
 */
export type ExchangeContract = {
    name: string;
    type: string;
    tierName: string | null;
    /** Durée initiale en mois entiers, ou null. */
    durationMonths: number | null;
    renewalAuto: boolean;
    renewalMonths: number | null;
    noticeValue: number | null;
    noticeUnit: 'days' | 'months';
    noticeTerm: string | null;
};

export type ExchangeTag = { name: string; color: string | null };

export const EXCHANGE_TOOLS = ['taxProvision', 'lamal', 'repayment', 'compoundInterest', 'aids', 'retirement'] as const;
export type ExchangeTool = (typeof EXCHANGE_TOOLS)[number];

export type ExchangeToolLine = { label: string; value: string };

/** Résultat d’un outil, pour information : paramètres et résultats tels que l’expéditeur les voyait. */
export type ExchangeToolResult = {
    tool: ExchangeTool;
    title: string;
    params: ExchangeToolLine[];
    results: ExchangeToolLine[];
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
    /** Envoi `tier` : la fiche portée. */
    tier?: ExchangeTier | null;
    /** Envoi `categoryTemplate` : l’arbre porté. */
    categoryTemplate?: ExchangeCategoryNode | null;
    /** Envoi `budgetTemplate` : les lignes portées. */
    budgetLines?: ExchangeBudgetLine[] | null;
    importTemplate?: ExchangeImportTemplate | null;
    categorizationRules?: ExchangeCategorizationRule[] | null;
    recurringExpense?: ExchangeRecurringExpense | null;
    expenseShare?: ExchangeExpenseShare | null;
    savingsGoal?: ExchangeSavingsGoal | null;
    tags?: ExchangeTag[] | null;
    toolResult?: ExchangeToolResult | null;
    contract?: ExchangeContract | null;
    /** Ce que l’acceptation a créé chez moi (destinataire seulement). */
    copiedRefPublicId?: string | null;
    /** Je suis le destinataire, l’envoi attend et la paire tient. */
    canAccept?: boolean;
    /** Je suis l’expéditeur et l’envoi attend encore. */
    canWithdraw?: boolean;
};

/** Envoi d’un objet. */
export type SendExchangeRequest =
    | {
          recipientUserPublicId: string;
          kind: 'file';
          filePublicId: string;
          /** Nom lisible, repris quand le nom enregistré est chiffré par le Coffre (le serveur ne peut pas le lire). */
          fileName?: string | null;
          note?: string | null;
      }
    | {
          recipientUserPublicId: string;
          kind: 'tier';
          tierPublicId: string;
          /** Joindre la note du tiers à la fiche. */
          includeNote?: boolean;
          note?: string | null;
      }
    | {
          recipientUserPublicId: string;
          kind: 'categoryTemplate';
          /** La catégorie et ses sous-catégories. */
          categoryPublicId: string;
          note?: string | null;
      }
    | {
          recipientUserPublicId: string;
          kind: 'budgetTemplate';
          /** 1 à `EXCHANGE_BUDGET_LINES_MAX` budgets. */
          budgetPublicIds: string[];
          note?: string | null;
      }
    | { recipientUserPublicId: string; kind: 'importTemplate'; importTemplatePublicId: string; note?: string | null }
    | {
          recipientUserPublicId: string;
          kind: 'categorizationRules';
          /** 1 à `EXCHANGE_RULES_MAX` règles qui posent une catégorie. */
          categorizationRulePublicIds: string[];
          note?: string | null;
      }
    | { recipientUserPublicId: string; kind: 'recurringExpense'; recurringExpensePublicId: string; note?: string | null }
    | {
          recipientUserPublicId: string;
          kind: 'expenseShare';
          transactionPublicId: string;
          shareAmount: number;
          dueDate?: string | null;
          note?: string | null;
      }
    | { recipientUserPublicId: string; kind: 'savingsGoal'; savingsGoalPublicId: string; note?: string | null }
    | { recipientUserPublicId: string; kind: 'tags'; tagPublicIds: string[]; note?: string | null }
    | { recipientUserPublicId: string; kind: 'toolResult'; toolResult: ExchangeToolResult; note?: string | null }
    | { recipientUserPublicId: string; kind: 'contract'; contractPublicId: string; note?: string | null };

/** Objets qu’on choisit dans la fenêtre d’envoi (un résultat d’outil part depuis l’outil). */
export const EXCHANGE_SEND_KINDS = [
    'file',
    'tier',
    'categoryTemplate',
    'budgetTemplate',
    'importTemplate',
    'categorizationRules',
    'recurringExpense',
    'expenseShare',
    'savingsGoal',
    'tags',
    'contract'
] as const;
export type ExchangeSendKind = (typeof EXCHANGE_SEND_KINDS)[number];

/** Tiers déjà présent chez le destinataire : `rename` crée « Nom (2) », `skip` ne crée rien. */
export type ExchangeOnDuplicate = 'rename' | 'skip';

/**
 * Revue d’une ligne de modèle de budget. Une ligne avec catégorie exige `categoryPublicId` (une des miennes) ou
 * `createFromPath` (le chemin du modèle, repris dans mon plan personnel), sauf `skip`.
 */
export type ExchangeBudgetLineChoice = {
    skip?: boolean;
    categoryPublicId?: string | null;
    createFromPath?: boolean;
    limitAmount?: number | null;
    currency?: string | null;
    startDate?: string | null;
};

/** Réponse du destinataire à l’acceptation : `onDuplicate` (tiers) ou `lines` (modèle de budget, une par ligne). */
export type ExchangeAcceptChoice = {
    onDuplicate?: ExchangeOnDuplicate;
    lines?: ExchangeBudgetLineChoice[];
    /** Charge récurrente : mon compte prévu (obligatoire). */
    accountPublicId?: string | null;
    /** Charge récurrente : première échéance (défaut : prochaine échéance de l’expéditeur). */
    startDate?: string | null;
};

/** Nombre maximal de budgets dans un modèle. */
export const EXCHANGE_BUDGET_LINES_MAX = 20;

/** Nombre maximal de règles de catégorisation par envoi. */
export const EXCHANGE_RULES_MAX = 20;

/** Nombre maximal de tags par envoi. */
export const EXCHANGE_TAGS_MAX = 50;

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
