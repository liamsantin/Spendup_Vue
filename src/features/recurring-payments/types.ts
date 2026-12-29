export type RecurringKind = 'expense' | 'income';

export type RecurringExpenseType =
    | 'leasing'
    | 'assurance'
    | 'credit'
    | 'abonnement'
    | 'loyer'
    | 'impot'
    | 'service'
    | 'entretien'
    | 'other'
    /** Virement permanent vers un autre compte (épargne, 3a) : l'échéance crée un virement (lot 3c). */
    | 'virement';

/** Tarif daté (lot 3c) : à partir de `effectiveFrom`, chaque échéance vaut `amount` ; avant le premier, `plannedAmount`. */
export type RecurringPriceChange = {
    effectiveFrom: string;
    amount: number;
};

export const RECURRING_PRICE_CHANGES_MAX = 24;

export type RecurringExpenseFrequency = 'quotidien' | 'hebdomadaire' | 'mensuel' | 'trimestriel' | 'semestriel' | 'annuel';

export type RecurringIncomeType =
    | 'salaire'
    | 'prime'
    | 'treiziemeSalaire'
    | 'freelance'
    | 'loyerEncaisse'
    | 'dividende'
    | 'interet'
    | 'rente'
    | 'pension'
    | 'allocation'
    | 'remboursement'
    | 'other';

export type RecurringIncomeFrequency = 'hebdomadaire' | 'mensuel' | 'trimestriel' | 'semestriel' | 'annuel';

export type RecurringExpenseDueStatus = 'prevue' | 'payee' | 'enRetard' | 'canceled';
export type RecurringIncomeDueStatus = 'prevu' | 'encaisse' | 'partiel' | 'annule' | 'retard';
export type RecurringDueStatus = RecurringExpenseDueStatus | RecurringIncomeDueStatus;

export type RecurringDue = {
    publicId: string;
    scheduledAt: string;
    plannedAmount: number;
    actualAmount: number | null;
    status: string;
    transactionPublicId: string | null;
    notes: string | null;
    /** Référence de paiement de la facture (QRR ou SCOR, compacte), ou absente. */
    paymentReference?: string | null;
};

/** Ligne de la vue Échéances : une échéance et le modèle qui la porte. */
export type RecurringUpcomingRow = {
    kind: RecurringKind;
    templatePublicId: string;
    templateName: string;
    accountPublicId: string;
    currency: string;
    due: RecurringDue;
};

export type RecurringDueList = {
    items: RecurringDue[];
    page: number;
    pageSize: number;
    totalCount: number;
};

export type RecurringFile = {
    publicId: string;
    nameOriginal: string;
    sizeBytes: number;
    mimeType: string;
};

export type RecurringExpense = {
    publicId: string;
    name: string;
    expenseType: RecurringExpenseType | string;
    frequency: RecurringExpenseFrequency | string;
    plannedAmount: number;
    currency: string;
    startDate: string;
    endDate: string | null;
    nextDueDate: string | null;
    isActive: boolean;
    accountPublicId: string;
    paymentMethodPublicId: string | null;
    categoryPublicId: string | null;
    tierPublicId: string | null;
    /**
     * Tags **de l’utilisateur courant**, triés par nom. Jamais `null` (tableau vide).
     * Copiés sur la TX à la confirmation d’échéance.
     */
    tagPublicIds: string[];
    notes: string | null;
    createdAt: string;
    updatedAt: string | null;
    upcomingDues: RecurringDue[];
    files: RecurringFile[];
    /** Fiche d'assurance (charge de type `assurance`) ; `null` ou absente sinon. */
    insurance?: InsuranceDetails | null;
    /** Compte crédité d'un virement permanent (type `virement`), sinon `null`. */
    targetAccountPublicId?: string | null;
    /** Tarifs datés, triés par date. */
    priceChanges?: RecurringPriceChange[];
    /** Coût sur douze mois au tarif de la prochaine échéance (lot 3e). */
    annualAmount?: number;
    /** Échéances en retard d'affilée (« non vu depuis N échéances »), 0 pour un virement permanent. */
    missedDues?: number;
    /** Montant réglé de la dernière échéance payée, ou `null`. */
    lastPaidAmount?: number | null;
    /** Vrai si cette dernière échéance a été réglée plus cher que prévu. */
    priceIncreased?: boolean;
    /** Charge du foyer : même lecture pour chaque membre. */
    isFamily?: boolean;
};

/** À partir de combien d'échéances manquées d'affilée une charge est signalée (lot 3e). */
export const RECURRING_MISSED_DUES_ALERT = 2;

/** Types d'assurance : seuls maladie, vie et accident sont déductibles (nature fiscale déduite par l'API). */
export const INSURANCE_TYPES = [
    'healthBasic',
    'healthSupplementary',
    'life',
    'accident',
    'householdLiability',
    'vehicle',
    'legalProtection',
    'other'
] as const;

export type InsuranceType = (typeof INSURANCE_TYPES)[number];

/** Types dont les primes sont déductibles (miroir de `InsuranceNatures` côté API). */
export const DEDUCTIBLE_INSURANCE_TYPES: readonly InsuranceType[] = ['healthBasic', 'healthSupplementary', 'life', 'accident'];

/** Nature fiscale déduite du type d'assurance (miroir de `InsuranceNatures` côté API) ; `null` : non déductible. */
export function insuranceTaxNature(type: string | null | undefined): string | null {
    if (type === 'healthBasic' || type === 'healthSupplementary') return 'healthInsurancePremium';
    if (type === 'life' || type === 'accident') return 'lifeInsurancePremium';
    return null;
}

/** Montants par période de la charge. `premiumSubsidy` (réduction de primes) est une information. */
export type InsuranceInput = {
    insuranceType: string | null;
    renewalDate: string | null;
    franchise: number | null;
    grossPremium: number | null;
    premiumSubsidy: number | null;
    /** Numéro de police : une information, rien n'en est déduit. */
    policyNumber?: string | null;
};

export type InsuranceDetails = InsuranceInput & {
    /** Nature fiscale déduite du type ; `null` : non déductible. */
    taxNature?: string | null;
};

export type RecurringIncome = {
    publicId: string;
    name: string;
    incomeType: RecurringIncomeType | string;
    frequency: RecurringIncomeFrequency | string;
    plannedAmount: number;
    currency: string;
    startDate: string;
    endDate: string | null;
    nextDueDate: string | null;
    isActive: boolean;
    accountPublicId: string;
    paymentMethodPublicId: string | null;
    categoryPublicId: string | null;
    tierPublicId: string | null;
    notes: string | null;
    paymentDay: number | null;
    createdAt: string;
    updatedAt: string | null;
    upcomingDues: RecurringDue[];
    isFamily?: boolean;
};

export type RecurringTemplate = RecurringExpense | RecurringIncome;

export type RecurringTemplateList<T> = {
    items: T[];
    page: number;
    pageSize: number;
    totalCount: number;
};

export type ListRecurringTemplatesQuery = {
    isActive?: boolean;
    accountPublicId?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
};

export type ListRecurringDuesQuery = {
    /** `desc` : la plus récente d'abord (défaut de l'API : la plus ancienne). */
    order?: 'asc' | 'desc';
    status?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
};

export type CreateRecurringExpensePayload = {
    name: string;
    expenseType: RecurringExpenseType;
    frequency: RecurringExpenseFrequency;
    plannedAmount: number;
    startDate: string;
    endDate: string | null;
    isActive: boolean;
    accountPublicId: string;
    paymentMethodPublicId: string | null;
    categoryPublicId: string | null;
    tierPublicId: string | null;
    notes: string | null;
    /** Max 10. PUT : toujours envoyé (`[]` détache). */
    tagPublicIds: string[];
    /** Fiche d'assurance, envoyée seulement pour une charge de type `assurance`. */
    insurance?: InsuranceInput;
    /** Compte crédité, seulement pour un virement permanent. */
    targetAccountPublicId: string | null;
    /** Tarifs datés : la liste remplace l'existante (vide = aucun). */
    priceChanges: RecurringPriceChange[];
    /** Création d'une récurrence du foyer. Absent ou faux : personnelle. */
    family?: boolean;
    /** Création seulement : référence de paiement (QRR ou SCOR) posée sur la première échéance. */
    paymentReference?: string;
};

export type UpdateRecurringExpensePayload = CreateRecurringExpensePayload;

export type CreateRecurringIncomePayload = {
    name: string;
    incomeType: RecurringIncomeType;
    frequency: RecurringIncomeFrequency;
    plannedAmount: number;
    startDate: string;
    endDate: string | null;
    isActive: boolean;
    accountPublicId: string;
    paymentMethodPublicId: string | null;
    categoryPublicId: string | null;
    tierPublicId: string | null;
    notes: string | null;
    paymentDay: number | null;
    /** Création d'un revenu du foyer. Absent ou faux : personnel. */
    family?: boolean;
};

export type UpdateRecurringIncomePayload = CreateRecurringIncomePayload;

export type ConfirmDueBody = {
    paymentDate?: string | null;
    amount?: number | null;
    paymentMethodPublicId?: string | null;
    notes?: string | null;
    /** Confirme un paiement daté dans une période pointée et verrouillée (retire le verrou). */
    unlockPeriod?: boolean;
};

/** Lie une TX manuelle ou importée existante à une échéance ouverte (1 TX ↔ 1 due). */
export type LinkDueBody = {
    transactionPublicId: string;
};

export type AttachRecurringFilePayload = {
    filePublicId: string;
};

/** Suggestion de récurrence : `propose` à traiter, `accepte` (modèle créé), `ignore` (refusée). */
export type RecurringSuggestionStatus = 'propose' | 'accepte' | 'ignore';

/** Fréquence détectée (même vocabulaire que les revenus récurrents). */
export type RecurringSuggestionFrequency = 'hebdomadaire' | 'mensuel' | 'trimestriel' | 'semestriel' | 'annuel';

/** Série régulière détectée dans l’historique d’un compte, pas encore suivie par une récurrence. */
export type RecurringSuggestion = {
    publicId: string;
    /** `null` si le compte a été supprimé. */
    accountPublicId: string | null;
    type: 'depense' | 'revenu';
    /** Libellé banque de la série. */
    label: string;
    suggestedName: string;
    frequency: RecurringSuggestionFrequency | string;
    /** Positif : le sens est porté par `type`. Médian des 3 dernières occurrences. */
    amount: number;
    currency: string;
    occurrenceCount: number;
    firstOccurrence: string;
    lastOccurrence: string;
    nextExpectedDate: string;
    /** 0 à 0.99. */
    confidence: number;
    status: RecurringSuggestionStatus;
    categoryPublicId: string | null;
    tierPublicId: string | null;
    tierName: string | null;
    paymentMethodPublicId: string | null;
    /** Import qui a créé ou rafraîchi la suggestion. */
    sourceImportPublicId: string | null;
    recurringExpensePublicId: string | null;
    recurringIncomePublicId: string | null;
    transactionPublicIds: string[];
    createdAt: string;
    updatedAt: string | null;
};

/** Confiance décroissante. Non paginée. */
export type RecurringSuggestionList = {
    items: RecurringSuggestion[];
    totalCount: number;
};

/** `status` absent = `propose`. */
export type ListRecurringSuggestionsQuery = {
    accountPublicId?: string | null;
    status?: RecurringSuggestionStatus | null;
    importPublicId?: string | null;
};

/** Tout est optionnel : absent = valeur détectée ; `null` explicite = aucun (catégorie / tier / moyen). */
export type AcceptRecurringSuggestionPayload = {
    name?: string;
    type?: RecurringExpenseType | RecurringIncomeType;
    frequency?: RecurringExpenseFrequency | RecurringIncomeFrequency;
    plannedAmount?: number;
    startDate?: string;
    categoryPublicId?: string | null;
    tierPublicId?: string | null;
    paymentMethodPublicId?: string | null;
};

/** Un seul des deux modèles est renseigné, selon le sens de la suggestion. */
export type AcceptRecurringSuggestionResult = {
    suggestion: RecurringSuggestion;
    recurringExpense: RecurringExpense | null;
    recurringIncome: RecurringIncome | null;
};

export const RECURRING_EXPENSE_TYPES: RecurringExpenseType[] = [
    'leasing',
    'assurance',
    'credit',
    'abonnement',
    'loyer',
    'impot',
    'service',
    'entretien',
    'virement',
    'other'
];

export const RECURRING_EXPENSE_FREQUENCIES: RecurringExpenseFrequency[] = [
    'quotidien',
    'hebdomadaire',
    'mensuel',
    'trimestriel',
    'semestriel',
    'annuel'
];

export const RECURRING_INCOME_TYPES: RecurringIncomeType[] = [
    'salaire',
    'prime',
    'treiziemeSalaire',
    'freelance',
    'loyerEncaisse',
    'dividende',
    'interet',
    'rente',
    'pension',
    'allocation',
    'remboursement',
    'other'
];

export const RECURRING_INCOME_FREQUENCIES: RecurringIncomeFrequency[] = ['hebdomadaire', 'mensuel', 'trimestriel', 'semestriel', 'annuel'];

export const RECURRING_SUGGESTION_FREQUENCIES: RecurringSuggestionFrequency[] = [
    'hebdomadaire',
    'mensuel',
    'trimestriel',
    'semestriel',
    'annuel'
];

export const RECURRING_EXPENSE_OPEN_DUE_STATUSES: RecurringExpenseDueStatus[] = ['prevue', 'enRetard'];
export const RECURRING_INCOME_OPEN_DUE_STATUSES: RecurringIncomeDueStatus[] = ['prevu', 'retard'];
/** Statuts d'une échéance réglée : le compte de la récurrence est alors figé. */
export const RECURRING_SETTLED_DUE_STATUSES: Record<RecurringKind, readonly string[]> = {
    expense: ['payee'],
    income: ['encaisse', 'partiel']
};

export const RECURRING_EXPENSE_NAME_MAX = 200;
export const RECURRING_INCOME_NAME_MAX = 255;
export const RECURRING_NOTES_MAX = 2000;
export const RECURRING_PAGE_SIZE_DEFAULT = 50;
export const RECURRING_PAGE_SIZE_MAX = 200;
export const RECURRING_FILES_MAX = 5;
export const RECURRING_PAYMENT_DAY_MIN = 1;
export const RECURRING_PAYMENT_DAY_MAX = 28;
