import {
    RULE_LABEL_MAX,
    RULE_LABEL_MIN_ALNUM,
    RULE_NAME_MAX,
    RULE_PRIORITY_MAX,
    RULE_SENS,
    type CategorizationRule,
    type CategorizationRulePayload,
    type CategorizationRuleSens
} from '@/features/categorization-rules/types';

export type RuleFormFields = {
    name: string;
    labelContains: string;
    minAmount: string;
    maxAmount: string;
    sens: CategorizationRuleSens;
    categoryPublicId: string;
    /** Vide : aucun tier (valeur du sélecteur de tiers). */
    tierPublicId: string;
    taxNature: string;
    priority: string;
    isActive: boolean;
    /** Règle du foyer. Choisie à la création, éteinte par défaut ; en édition, celle de la règle. */
    family: boolean;
};

export type RulePayloadErrorCode =
    | 'nameRequired'
    | 'nameTooLong'
    | 'labelRequired'
    | 'labelTooLong'
    | 'amountInvalid'
    | 'amountOrder'
    | 'actionRequired'
    | 'priorityInvalid';

export type RuleFormField = 'name' | 'labelContains' | 'minAmount' | 'maxAmount' | 'priority';

export type BuildRulePayloadResult =
    | { ok: true; payload: CategorizationRulePayload }
    | { ok: false; code: RulePayloadErrorCode; field?: RuleFormField };

/** Transaction à partir de laquelle on crée une règle (« ranger toutes celles-ci pareil »). */
export type RuleSeed = {
    label: string;
    type: string;
    categoryPublicId: string | null;
    tierPublicId: string | null;
    /** Transaction d'un compte commun. */
    family?: boolean;
};

export function emptyRuleFormFields(): RuleFormFields {
    return {
        name: '',
        labelContains: '',
        minAmount: '',
        maxAmount: '',
        sens: 'tous',
        categoryPublicId: '',
        tierPublicId: '',
        taxNature: '',
        priority: '0',
        isActive: true,
        family: false
    };
}

export function ruleToFormFields(rule: CategorizationRule): RuleFormFields {
    return {
        name: rule.name,
        labelContains: rule.labelContains,
        minAmount: rule.minAmount === null ? '' : String(rule.minAmount),
        maxAmount: rule.maxAmount === null ? '' : String(rule.maxAmount),
        sens: rule.sens,
        categoryPublicId: rule.categoryPublicId ?? '',
        tierPublicId: rule.tierPublicId ?? '',
        taxNature: rule.taxNature ?? '',
        priority: String(rule.priority),
        isActive: rule.isActive,
        family: rule.isFamily === true
    };
}

/** Chiffres de carte, références et dates rendent un libellé bancaire unique : on garde les mots. */
const NOISE = /\b(?:\d[\d.,:/-]*|x{2,}\d*|carte|card|twint|paiement|achat|debit|credit)\b/giu;

/**
 * Texte proposé pour reconnaître les transactions qui ressemblent à ce libellé : le premier mot significatif (ou les
 * deux premiers s’il est court), sans chiffres ni mentions bancaires génériques. Vide si rien d’utilisable ne reste.
 */
export function suggestLabelPattern(label: string): string {
    const words = label
        .replace(NOISE, ' ')
        .split(/[^\p{L}\p{N}'’&-]+/u)
        .map((word) => word.trim())
        .filter((word) => /[\p{L}]{2,}/u.test(word));
    if (!words.length) return '';
    // Un premier mot assez long (MIGROS, Pharmacie) suffit ; sinon le premier couple (SBB CFF, Don Croix-Rouge).
    return (words[0].length >= 4 ? words[0] : words.slice(0, 2).join(' ')).slice(0, RULE_LABEL_MAX);
}

/** Pré-remplit une règle depuis une transaction : texte du libellé, sens du type, catégorie et tier actuels. */
export function ruleFormFromSeed(seed: RuleSeed): RuleFormFields {
    const pattern = suggestLabelPattern(seed.label);
    return {
        ...emptyRuleFormFields(),
        name: pattern.slice(0, RULE_NAME_MAX),
        labelContains: pattern,
        sens: seed.type === 'depense' ? 'debit' : seed.type === 'revenu' ? 'credit' : 'tous',
        categoryPublicId: seed.categoryPublicId ?? '',
        tierPublicId: seed.tierPublicId ?? '',
        family: seed.family === true
    };
}

const ALPHANUMERIC = /[\p{L}\p{N}]/gu;

function parseAmount(raw: string): number | null | undefined {
    const value = raw
        .trim()
        .replace(/[\s'’]/g, '')
        .replace(',', '.');
    if (!value) return null;
    if (!/^\d+(\.\d{1,2})?$/.test(value)) return undefined;
    return Number(value);
}

/** Contrôles locaux ; l’API reste l’arbitre (catégorie, tier, cohérence sens / catégorie / nature). */
export function buildRulePayload(fields: RuleFormFields, options: { create?: boolean } = {}): BuildRulePayloadResult {
    const name = fields.name.trim();
    if (!name) return { ok: false, code: 'nameRequired', field: 'name' };
    if (name.length > RULE_NAME_MAX) return { ok: false, code: 'nameTooLong', field: 'name' };

    const labelContains = fields.labelContains.trim();
    if ((labelContains.match(ALPHANUMERIC) ?? []).length < RULE_LABEL_MIN_ALNUM) {
        return { ok: false, code: 'labelRequired', field: 'labelContains' };
    }
    if (labelContains.length > RULE_LABEL_MAX) return { ok: false, code: 'labelTooLong', field: 'labelContains' };

    const minAmount = parseAmount(fields.minAmount);
    if (minAmount === undefined) return { ok: false, code: 'amountInvalid', field: 'minAmount' };
    const maxAmount = parseAmount(fields.maxAmount);
    if (maxAmount === undefined) return { ok: false, code: 'amountInvalid', field: 'maxAmount' };
    if (minAmount !== null && maxAmount !== null && minAmount > maxAmount) {
        return { ok: false, code: 'amountOrder', field: 'minAmount' };
    }

    const rawPriority = fields.priority.trim();
    const priority = rawPriority === '' ? 0 : Number(rawPriority);
    if (!Number.isInteger(priority) || priority < 0 || priority > RULE_PRIORITY_MAX) {
        return { ok: false, code: 'priorityInvalid', field: 'priority' };
    }

    const categoryPublicId = fields.categoryPublicId || null;
    const tierPublicId = fields.tierPublicId || null;
    const taxNature = fields.taxNature || null;
    if (!categoryPublicId && !tierPublicId && !taxNature) return { ok: false, code: 'actionRequired' };

    return {
        ok: true,
        payload: {
            name,
            labelContains,
            minAmount,
            maxAmount,
            sens: RULE_SENS.includes(fields.sens) ? fields.sens : 'tous',
            categoryPublicId,
            tierPublicId,
            taxNature,
            priority,
            isActive: fields.isActive,
            ...(options.create && fields.family ? { family: true } : {})
        }
    };
}

/** Recherche dans la liste : nom ou texte reconnu, casse et accents ignorés. */
export function matchesRuleSearch(rule: CategorizationRule, needle: string): boolean {
    const fold = (value: string) =>
        value
            .normalize('NFD')
            .replace(/\p{Diacritic}/gu, '')
            .toLowerCase();
    const wanted = fold(needle.trim());
    if (!wanted) return true;
    return fold(rule.name).includes(wanted) || fold(rule.labelContains).includes(wanted);
}
