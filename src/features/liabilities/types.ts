/**
 * Passifs — contrat API `/api/liabilities` (voir `docs/features/liabilities/contract.md`).
 * Un passif = une dette envers un prêteur (tier) : crédit, hypothèque, leasing, dette personnelle, carte de crédit…
 * Le statut est dérivé du restant (`rembourse` à zéro), sauf `annule` posé explicitement et qui colle.
 */

export type LiabilityType = 'credit' | 'hypotheque' | 'leasing' | 'dettePersonnelle' | 'carteCredit' | 'other';

export type LiabilityStatus = 'active' | 'rembourse' | 'annule';

export type LiabilityCurrency = 'CHF' | 'EUR' | 'USD' | 'GBP';

export type Liability = {
    publicId: string;
    name: string;
    type: LiabilityType;
    /** Tier prêteur (rôle `banque` ou `preteur` posé par l’API). */
    lenderTierPublicId: string | null;
    lenderTierName: string | null;
    /** Actif possédé financé par ce passif (hypothèque → bien, leasing → véhicule). */
    assetPublicId: string | null;
    initialAmount: number;
    remainingAmount: number;
    /** `initialAmount` − `remainingAmount`. */
    repaidAmount: number;
    /** 0–100, calculé par l’API. */
    percentRepaid: number;
    currency: LiabilityCurrency;
    /** Taux annuel en pourcent, 0–100. */
    interestRate: number | null;
    /** Date civile `yyyy-MM-dd`. */
    startDate: string | null;
    plannedEndDate: string | null;
    status: LiabilityStatus;
    createdAt: string;
    updatedAt: string | null;
    /** Leasing : valeur résiduelle en fin de contrat. */
    residualValue: number | null;
    /**
     * Part de chaque échéance payée qui réduit le capital. `null` : toute l'échéance le réduit ;
     * `0` : aucune (intérêts seuls).
     */
    amortizationPerDue: number | null;
    /**
     * Charge récurrente qui rembourse ce passif (sa mensualité). Chaque échéance payée après la dernière
     * mise à jour du restant le diminue : `remainingAmount` est déjà calculé par l’API.
     */
    recurringExpensePublicId: string | null;
    recurringExpenseName: string | null;
    /** Passif du foyer. Absent : personnel. */
    isFamily?: boolean;
};

export type LiabilitiesListResult = {
    items: Liability[];
    totalCount: number;
};

export type ListLiabilitiesQuery = {
    type?: LiabilityType;
    status?: LiabilityStatus;
};

export type CreateLiabilityPayload = {
    name: string;
    type: LiabilityType;
    initialAmount: number;
    /** `null` = égal au montant initial. */
    remainingAmount: number | null;
    /** `null` = devise des paramètres. */
    currency: LiabilityCurrency | null;
    interestRate: number | null;
    startDate: string | null;
    plannedEndDate: string | null;
    lenderTierPublicId: string | null;
    assetPublicId: string | null;
    residualValue: number | null;
    recurringExpensePublicId: string | null;
    amortizationPerDue: number | null;
    family?: boolean;
};

export type UpdateLiabilityPayload = {
    name: string;
    type: LiabilityType;
    initialAmount: number;
    remainingAmount: number;
    /** Figée à la création : renvoyer la devise stockée. */
    currency: LiabilityCurrency;
    interestRate: number | null;
    startDate: string | null;
    plannedEndDate: string | null;
    lenderTierPublicId: string | null;
    assetPublicId: string | null;
    residualValue: number | null;
    recurringExpensePublicId: string | null;
    amortizationPerDue: number | null;
    /** `'annule'` colle ensuite ; `null` = le serveur dérive le statut du restant. */
    status: 'annule' | null;
};

export type SetRemainingAmountPayload = {
    remainingAmount: number;
};

export const LIABILITY_TYPES: LiabilityType[] = ['credit', 'hypotheque', 'leasing', 'dettePersonnelle', 'carteCredit', 'other'];

export const LIABILITY_STATUSES: LiabilityStatus[] = ['active', 'rembourse', 'annule'];

export const LIABILITY_CURRENCIES: LiabilityCurrency[] = ['CHF', 'EUR', 'USD', 'GBP'];

export const LIABILITY_NAME_MAX = 150;

export const LIABILITY_NOT_FOUND_MESSAGE = 'Passif introuvable.';
