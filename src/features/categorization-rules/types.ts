/**
 * Règles de catégorisation (`/api/categorization-rules`) : quand le libellé contient un texte (casse, accents et
 * ponctuation ignorés), la règle pose une catégorie, un tier et une nature fiscale. Appliquées à l’import, et sur
 * demande aux transactions existantes. La règle de plus haute priorité l’emporte, puis le texte le plus long.
 */
export type CategorizationRuleSens = 'debit' | 'credit' | 'tous';

export type CategorizationRule = {
    publicId: string;
    name: string;
    labelContains: string;
    /** Bornes sur le montant absolu, incluses. */
    minAmount: number | null;
    maxAmount: number | null;
    sens: CategorizationRuleSens;
    categoryPublicId: string | null;
    tierPublicId: string | null;
    taxNature: string | null;
    /** 0..1000. */
    priority: number;
    isActive: boolean;
    /** Règle du foyer. Absent ou faux : plan personnel. */
    isFamily?: boolean;
    createdAt: string;
    updatedAt: string;
};

/** Dans l’ordre où les règles sont essayées. */
export type CategorizationRuleList = {
    items: CategorizationRule[];
    totalCount: number;
};

/** État complet (PUT) ; la création accepte le même corps. */
export type CategorizationRulePayload = {
    name: string;
    labelContains: string;
    minAmount: number | null;
    maxAmount: number | null;
    sens: CategorizationRuleSens;
    categoryPublicId: string | null;
    tierPublicId: string | null;
    taxNature: string | null;
    priority: number;
    isActive: boolean;
    /** `true` : règle du foyer, réservée à un responsable. */
    family?: boolean;
};

/** Sans `rulePublicId` : toutes les règles actives. `dryRun` compte sans écrire. */
export type ApplyCategorizationRulesPayload = {
    rulePublicId?: string | null;
    dryRun: boolean;
    overwrite: boolean;
};

export type CategorizationRuleSample = {
    transactionPublicId: string;
    operationDate: string;
    label: string;
    amount: number;
    type: string;
    rulePublicId: string;
};

export type ApplyCategorizationRulesResult = {
    /** Transactions reconnues par une règle. */
    matched: number;
    /** Transactions modifiées (ou à modifier en simulation). */
    updated: number;
    dryRun: boolean;
    /** Les 20 plus récentes des transactions modifiées. */
    samples: CategorizationRuleSample[];
};

export const RULE_NAME_MAX = 150;
export const RULE_LABEL_MAX = 255;
export const RULE_LABEL_MIN_ALNUM = 2;
export const RULE_PRIORITY_MAX = 1000;
export const RULE_SENS: readonly CategorizationRuleSens[] = ['tous', 'debit', 'credit'];
