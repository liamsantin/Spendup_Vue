import { isValidQrr, isValidScor, normalizeIban } from '@/features/ocr/parse/iban';
import { parseAccountAmount } from '@/features/accounts/format';
import type { Account } from '@/features/accounts/types';
import { sanitizeTagPublicIds, sameTagPublicIds } from '@/features/tags/format';
import { emptyToNull, isDateInFutureLocal, isValidYmd } from '@/features/recurring-payments/format';
import { canWriteRecurringOnAccount } from '@/features/recurring-payments/rights';
import {
    RECURRING_EXPENSE_FREQUENCIES,
    RECURRING_EXPENSE_NAME_MAX,
    RECURRING_EXPENSE_TYPES,
    RECURRING_INCOME_FREQUENCIES,
    RECURRING_INCOME_NAME_MAX,
    RECURRING_INCOME_TYPES,
    RECURRING_NOTES_MAX,
    RECURRING_PAYMENT_DAY_MAX,
    RECURRING_PAYMENT_DAY_MIN,
    RECURRING_PRICE_CHANGES_MAX,
    type ConfirmDueBody,
    type CreateRecurringExpensePayload,
    type CreateRecurringIncomePayload,
    type InsuranceInput,
    type RecurringExpense,
    type RecurringExpenseFrequency,
    type RecurringExpenseType,
    type RecurringIncome,
    type RecurringIncomeFrequency,
    type RecurringIncomeType,
    type RecurringKind,
    type RecurringPriceChange,
    type UpdateRecurringExpensePayload,
    type UpdateRecurringIncomePayload
} from '@/features/recurring-payments/types';

export type RecurringPayloadErrorCode =
    | 'nameRequired'
    | 'nameTooLong'
    | 'typeInvalid'
    | 'frequencyInvalid'
    | 'amountInvalid'
    | 'amountNotPositive'
    | 'startDateRequired'
    | 'startDateInvalid'
    | 'endDateInvalid'
    | 'endDateBeforeStart'
    | 'accountRequired'
    | 'accountArchived'
    | 'forbidden'
    | 'paymentDayInvalid'
    | 'notesTooLong'
    | 'insuranceAmountInvalid'
    | 'insuranceSubsidyTooHigh'
    | 'isActiveRequired'
    | 'paymentDateInvalid'
    | 'paymentDateFuture'
    | 'targetRequired'
    | 'targetSame'
    | 'referenceInvalid'
    | 'priceDateInvalid'
    | 'priceAmountInvalid'
    | 'priceDuplicate'
    | 'priceTooMany';

/** Ligne de tarif daté du formulaire : saisie telle quelle. */
export type RecurringPriceChangeRow = {
    effectiveFrom: string;
    amount: string;
};

export type RecurringTemplateFormFields = {
    kind: RecurringKind;
    name: string;
    expenseType: RecurringExpenseType;
    incomeType: RecurringIncomeType;
    expenseFrequency: RecurringExpenseFrequency;
    incomeFrequency: RecurringIncomeFrequency;
    plannedAmount: string;
    startDate: string;
    endDate: string | null;
    isActive: boolean;
    accountPublicId: string;
    paymentMethodPublicId: string;
    categoryPublicId: string;
    tierPublicId: string;
    tagPublicIds: string[];
    notes: string;
    paymentDay: string;
    /** Fiche d'assurance (charge de type `assurance`) : vide = non renseigné. */
    insuranceType: string;
    insuranceRenewalDate: string | null;
    insuranceFranchise: string;
    insuranceGrossPremium: string;
    insurancePremiumSubsidy: string;
    insurancePolicyNumber: string;
    /** Compte crédité d'un virement permanent (type `virement`). */
    targetAccountPublicId: string;
    /** Tarifs datés (charges seulement). */
    priceChanges: RecurringPriceChangeRow[];
    /** Création seulement : récurrence du foyer. */
    family: boolean;
    /** Création seulement : référence de paiement de la facture lue (QRR ou SCOR), posée sur la première échéance. */
    paymentReference: string;
};

export type ConfirmDueFormFields = {
    paymentDate: string;
    amount: string;
    paymentMethodPublicId: string;
    notes: string;
};

export type RecurringPayloadContext = {
    accounts: readonly Pick<Account, 'publicId' | 'isActive' | 'myRole'>[];
    now?: Date;
    requireWrite?: boolean;
};

export type BuildRecurringPayloadOk<T> = { ok: true; payload: T };
export type BuildRecurringPayloadFail = { ok: false; code: RecurringPayloadErrorCode; field?: string };
export type BuildRecurringPayloadResult<T> = BuildRecurringPayloadOk<T> | BuildRecurringPayloadFail;

function fail(code: RecurringPayloadErrorCode, field?: string): BuildRecurringPayloadFail {
    return field ? { ok: false, code, field } : { ok: false, code };
}

export function emptyRecurringForm(kind: RecurringKind, accountPublicId = ''): RecurringTemplateFormFields {
    return {
        kind,
        name: '',
        expenseType: 'loyer',
        incomeType: 'salaire',
        expenseFrequency: 'mensuel',
        incomeFrequency: 'mensuel',
        plannedAmount: '',
        startDate: '',
        endDate: null,
        isActive: true,
        accountPublicId,
        paymentMethodPublicId: '',
        categoryPublicId: '',
        tierPublicId: '',
        tagPublicIds: [],
        notes: '',
        paymentDay: '',
        insuranceType: '',
        insuranceRenewalDate: null,
        insuranceFranchise: '',
        insuranceGrossPremium: '',
        insurancePremiumSubsidy: '',
        insurancePolicyNumber: '',
        targetAccountPublicId: '',
        priceChanges: [],
        family: false,
        paymentReference: ''
    };
}

/** Tarifs datés : dates après le début (et au plus à la fin), uniques ; montants positifs. Triés par date. */
function buildPriceChanges(
    fields: RecurringTemplateFormFields,
    startDate: string,
    endDate: string | null
): BuildRecurringPayloadResult<RecurringPriceChange[]> {
    if (fields.priceChanges.length > RECURRING_PRICE_CHANGES_MAX) return fail('priceTooMany', 'priceChanges');
    const result: RecurringPriceChange[] = [];
    for (const row of fields.priceChanges) {
        const effectiveFrom = row.effectiveFrom.trim();
        if (!isValidYmd(effectiveFrom) || effectiveFrom <= startDate || (endDate && effectiveFrom > endDate)) {
            return fail('priceDateInvalid', 'priceChanges');
        }
        const amount = parseAccountAmount(row.amount);
        if (amount == null || amount <= 0) return fail('priceAmountInvalid', 'priceChanges');
        if (result.some((item) => item.effectiveFrom === effectiveFrom)) return fail('priceDuplicate', 'priceChanges');
        result.push({ effectiveFrom, amount });
    }
    return { ok: true, payload: result.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)) };
}

/** Lignes du formulaire depuis les tarifs de l'API. */
export function priceChangeRows(changes: readonly RecurringPriceChange[] | undefined): RecurringPriceChangeRow[] {
    return (changes ?? []).map((change) => ({ effectiveFrom: change.effectiveFrom, amount: String(change.amount) }));
}

/** Ce que charges et revenus ont en commun dans le formulaire. */
function templateToForm(kind: RecurringKind, item: RecurringExpense | RecurringIncome): RecurringTemplateFormFields {
    return {
        ...emptyRecurringForm(kind, item.accountPublicId),
        name: item.name,
        plannedAmount: String(item.plannedAmount),
        startDate: item.startDate,
        endDate: item.endDate,
        isActive: item.isActive,
        paymentMethodPublicId: item.paymentMethodPublicId ?? '',
        categoryPublicId: item.categoryPublicId ?? '',
        tierPublicId: item.tierPublicId ?? '',
        notes: item.notes ?? '',
        family: item.isFamily === true
    };
}

/** Formulaire d'une charge existante. */
export function expenseToForm(item: RecurringExpense): RecurringTemplateFormFields {
    const insurance = item.insurance;
    const amountText = (value: number | null | undefined) => (value == null ? '' : String(value));
    return {
        ...templateToForm('expense', item),
        expenseType: item.expenseType as RecurringExpenseType,
        expenseFrequency: item.frequency as RecurringExpenseFrequency,
        tagPublicIds: sanitizeTagPublicIds(item.tagPublicIds),
        insuranceType: insurance?.insuranceType ?? '',
        insuranceRenewalDate: insurance?.renewalDate ?? null,
        insuranceFranchise: amountText(insurance?.franchise),
        insuranceGrossPremium: amountText(insurance?.grossPremium),
        insurancePremiumSubsidy: amountText(insurance?.premiumSubsidy),
        insurancePolicyNumber: insurance?.policyNumber ?? '',
        targetAccountPublicId: item.targetAccountPublicId ?? '',
        priceChanges: priceChangeRows(item.priceChanges)
    };
}

/** Formulaire d'un revenu existant. */
export function incomeToForm(item: RecurringIncome): RecurringTemplateFormFields {
    return {
        ...templateToForm('income', item),
        incomeType: item.incomeType as RecurringIncomeType,
        incomeFrequency: item.frequency as RecurringIncomeFrequency,
        paymentDay: item.paymentDay == null ? '' : String(item.paymentDay)
    };
}

/** Montant facultatif : vide donne `null`, illisible ou négatif donne `undefined`. */
function optionalAmount(raw: string): number | null | undefined {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = parseAccountAmount(trimmed);
    if (parsed == null || parsed < 0) return undefined;
    return parsed;
}

function buildInsurance(fields: RecurringTemplateFormFields): BuildRecurringPayloadResult<InsuranceInput> {
    const franchise = optionalAmount(fields.insuranceFranchise);
    if (franchise === undefined) return fail('insuranceAmountInvalid', 'insuranceFranchise');
    const grossPremium = optionalAmount(fields.insuranceGrossPremium);
    if (grossPremium === undefined) return fail('insuranceAmountInvalid', 'insuranceGrossPremium');
    const premiumSubsidy = optionalAmount(fields.insurancePremiumSubsidy);
    if (premiumSubsidy === undefined) return fail('insuranceAmountInvalid', 'insurancePremiumSubsidy');
    if (grossPremium != null && premiumSubsidy != null && premiumSubsidy > grossPremium) {
        return fail('insuranceSubsidyTooHigh', 'insurancePremiumSubsidy');
    }
    return {
        ok: true,
        payload: {
            insuranceType: emptyToNull(fields.insuranceType),
            renewalDate: emptyToNull(fields.insuranceRenewalDate),
            franchise,
            grossPremium,
            premiumSubsidy,
            policyNumber: emptyToNull(fields.insurancePolicyNumber.trim())
        }
    };
}

function parsePaymentDay(raw: string, frequency: RecurringIncomeFrequency): BuildRecurringPayloadResult<number | null> {
    if (frequency === 'hebdomadaire') return { ok: true, payload: null };
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, payload: null };
    const n = Number(trimmed);
    if (!Number.isInteger(n) || n < RECURRING_PAYMENT_DAY_MIN || n > RECURRING_PAYMENT_DAY_MAX) {
        return fail('paymentDayInvalid', 'paymentDay');
    }
    return { ok: true, payload: n };
}

function commonTemplateFields(
    fields: RecurringTemplateFormFields,
    ctx: RecurringPayloadContext
): BuildRecurringPayloadResult<{
    name: string;
    plannedAmount: number;
    startDate: string;
    endDate: string | null;
    isActive: boolean;
    accountPublicId: string;
    paymentMethodPublicId: string | null;
    categoryPublicId: string | null;
    tierPublicId: string | null;
    notes: string | null;
}> {
    const nameMax = fields.kind === 'expense' ? RECURRING_EXPENSE_NAME_MAX : RECURRING_INCOME_NAME_MAX;
    const name = fields.name.trim();
    if (!name) return fail('nameRequired', 'name');
    if (name.length > nameMax) return fail('nameTooLong', 'name');

    const plannedAmount = parseAccountAmount(fields.plannedAmount);
    if (plannedAmount == null) return fail('amountInvalid', 'plannedAmount');
    if (plannedAmount <= 0) return fail('amountNotPositive', 'plannedAmount');

    const startDate = fields.startDate.trim();
    if (!startDate) return fail('startDateRequired', 'startDate');
    if (!isValidYmd(startDate)) return fail('startDateInvalid', 'startDate');

    const endDate = emptyToNull(fields.endDate);
    if (endDate && !isValidYmd(endDate)) return fail('endDateInvalid', 'endDate');
    if (endDate && endDate < startDate) return fail('endDateBeforeStart', 'endDate');

    if (typeof fields.isActive !== 'boolean') return fail('isActiveRequired', 'isActive');

    const accountPublicId = fields.accountPublicId.trim();
    if (!accountPublicId) return fail('accountRequired', 'accountPublicId');
    const account = ctx.accounts.find((item) => item.publicId === accountPublicId);
    if (!account) return fail('accountRequired', 'accountPublicId');
    if (ctx.requireWrite !== false && !canWriteRecurringOnAccount(account)) {
        return account.isActive ? fail('forbidden', 'accountPublicId') : fail('accountArchived', 'accountPublicId');
    }

    const notes = emptyToNull(fields.notes);
    if (notes && notes.length > RECURRING_NOTES_MAX) return fail('notesTooLong', 'notes');

    return {
        ok: true,
        payload: {
            name,
            plannedAmount,
            startDate,
            endDate,
            isActive: fields.isActive,
            accountPublicId,
            paymentMethodPublicId: emptyToNull(fields.paymentMethodPublicId),
            categoryPublicId: emptyToNull(fields.categoryPublicId),
            tierPublicId: emptyToNull(fields.tierPublicId),
            notes,
            ...(fields.family ? { family: true as const } : {})
        }
    };
}

export function buildCreateExpensePayload(
    fields: RecurringTemplateFormFields,
    ctx: RecurringPayloadContext
): BuildRecurringPayloadResult<CreateRecurringExpensePayload> {
    if (fields.kind !== 'expense') return fail('typeInvalid', 'expenseType');
    if (!RECURRING_EXPENSE_TYPES.includes(fields.expenseType)) return fail('typeInvalid', 'expenseType');
    if (!RECURRING_EXPENSE_FREQUENCIES.includes(fields.expenseFrequency)) return fail('frequencyInvalid', 'expenseFrequency');
    const common = commonTemplateFields(fields, ctx);
    if (!common.ok) return common;
    let targetAccountPublicId: string | null = null;
    if (fields.expenseType === 'virement') {
        targetAccountPublicId = fields.targetAccountPublicId.trim();
        if (!targetAccountPublicId) return fail('targetRequired', 'targetAccountPublicId');
        if (targetAccountPublicId === common.payload.accountPublicId) return fail('targetSame', 'targetAccountPublicId');
    }
    const prices = buildPriceChanges(fields, common.payload.startDate, common.payload.endDate);
    if (!prices.ok) return prices;
    const payload: CreateRecurringExpensePayload = {
        ...common.payload,
        expenseType: fields.expenseType,
        frequency: fields.expenseFrequency,
        tagPublicIds: sanitizeTagPublicIds(fields.tagPublicIds),
        targetAccountPublicId,
        priceChanges: prices.payload
    };
    if (fields.expenseType === 'assurance') {
        const insurance = buildInsurance(fields);
        if (!insurance.ok) return insurance;
        payload.insurance = insurance.payload;
    }
    const reference = (fields.paymentReference ?? '').trim();
    if (reference) {
        if (!isValidQrr(reference) && !isValidScor(reference)) return fail('referenceInvalid', 'paymentReference');
        payload.paymentReference = normalizeIban(reference);
    }
    return { ok: true, payload };
}

export function buildUpdateExpensePayload(
    fields: RecurringTemplateFormFields,
    ctx: RecurringPayloadContext
): BuildRecurringPayloadResult<UpdateRecurringExpensePayload> {
    const built = buildCreateExpensePayload({ ...fields, paymentReference: '' }, ctx);
    return built;
}

export function buildCreateIncomePayload(
    fields: RecurringTemplateFormFields,
    ctx: RecurringPayloadContext
): BuildRecurringPayloadResult<CreateRecurringIncomePayload> {
    if (fields.kind !== 'income') return fail('typeInvalid', 'incomeType');
    if (!RECURRING_INCOME_TYPES.includes(fields.incomeType)) return fail('typeInvalid', 'incomeType');
    if (!RECURRING_INCOME_FREQUENCIES.includes(fields.incomeFrequency)) return fail('frequencyInvalid', 'incomeFrequency');
    const common = commonTemplateFields(fields, ctx);
    if (!common.ok) return common;
    const paymentDay = parsePaymentDay(fields.paymentDay, fields.incomeFrequency);
    if (!paymentDay.ok) return paymentDay;
    return {
        ok: true,
        payload: {
            ...common.payload,
            incomeType: fields.incomeType,
            frequency: fields.incomeFrequency,
            paymentDay: paymentDay.payload
        }
    };
}

export function buildUpdateIncomePayload(
    fields: RecurringTemplateFormFields,
    ctx: RecurringPayloadContext
): BuildRecurringPayloadResult<UpdateRecurringIncomePayload> {
    return buildCreateIncomePayload(fields, ctx);
}

export function buildConfirmDuePayload(fields: ConfirmDueFormFields, now = new Date()): BuildRecurringPayloadResult<ConfirmDueBody> {
    const paymentDate = emptyToNull(fields.paymentDate);
    if (paymentDate) {
        if (!isValidYmd(paymentDate)) return fail('paymentDateInvalid', 'paymentDate');
        if (isDateInFutureLocal(paymentDate, now)) return fail('paymentDateFuture', 'paymentDate');
    }
    const amountRaw = fields.amount.trim();
    let amount: number | null = null;
    if (amountRaw) {
        const parsed = parseAccountAmount(amountRaw);
        if (parsed == null) return fail('amountInvalid', 'amount');
        if (parsed <= 0) return fail('amountNotPositive', 'amount');
        amount = parsed;
    }
    const notes = emptyToNull(fields.notes);
    if (notes && notes.length > RECURRING_NOTES_MAX) return fail('notesTooLong', 'notes');
    return {
        ok: true,
        payload: {
            paymentDate,
            amount,
            paymentMethodPublicId: emptyToNull(fields.paymentMethodPublicId),
            notes
        }
    };
}

function sameAmount(raw: string, current: number | null | undefined): boolean {
    const parsed = optionalAmount(raw);
    return (parsed === undefined ? raw.trim() : parsed) === (current ?? null);
}

function insuranceSheetChanged(current: InsuranceInput | null, fields: RecurringTemplateFormFields): boolean {
    return (
        emptyToNull(fields.insuranceType) !== (current?.insuranceType ?? null) ||
        emptyToNull(fields.insuranceRenewalDate) !== (current?.renewalDate ?? null) ||
        !sameAmount(fields.insuranceFranchise, current?.franchise) ||
        !sameAmount(fields.insuranceGrossPremium, current?.grossPremium) ||
        !sameAmount(fields.insurancePremiumSubsidy, current?.premiumSubsidy) ||
        emptyToNull(fields.insurancePolicyNumber.trim()) !== (current?.policyNumber ?? null)
    );
}

export function isExpenseFormDirty(
    current: {
        name: string;
        expenseType: string;
        frequency: string;
        plannedAmount: number;
        startDate: string;
        endDate: string | null;
        isActive: boolean;
        accountPublicId: string;
        paymentMethodPublicId: string | null;
        categoryPublicId: string | null;
        tierPublicId: string | null;
        tagPublicIds?: string[] | null;
        notes: string | null;
        insurance?: InsuranceInput | null;
        targetAccountPublicId?: string | null;
        priceChanges?: RecurringPriceChange[];
    },
    fields: RecurringTemplateFormFields
): boolean {
    const amount = parseAccountAmount(fields.plannedAmount);
    if (fields.expenseType === 'assurance' && insuranceSheetChanged(current.insurance ?? null, fields)) return true;
    if (fields.expenseType === 'virement' && fields.targetAccountPublicId !== (current.targetAccountPublicId ?? '')) return true;
    const prices = priceChangeRows(current.priceChanges);
    if (
        prices.length !== fields.priceChanges.length ||
        fields.priceChanges.some(
            (row, index) =>
                row.effectiveFrom !== prices[index]?.effectiveFrom ||
                parseAccountAmount(row.amount) !== current.priceChanges?.[index]?.amount
        )
    ) {
        return true;
    }
    return (
        fields.name.trim() !== current.name ||
        fields.expenseType !== current.expenseType ||
        fields.expenseFrequency !== current.frequency ||
        amount !== current.plannedAmount ||
        fields.startDate !== current.startDate ||
        emptyToNull(fields.endDate) !== current.endDate ||
        fields.isActive !== current.isActive ||
        fields.accountPublicId !== current.accountPublicId ||
        emptyToNull(fields.paymentMethodPublicId) !== current.paymentMethodPublicId ||
        emptyToNull(fields.categoryPublicId) !== current.categoryPublicId ||
        emptyToNull(fields.tierPublicId) !== current.tierPublicId ||
        !sameTagPublicIds(fields.tagPublicIds, current.tagPublicIds) ||
        emptyToNull(fields.notes) !== current.notes
    );
}

export function isIncomeFormDirty(
    current: {
        name: string;
        incomeType: string;
        frequency: string;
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
    },
    fields: RecurringTemplateFormFields
): boolean {
    const amount = parseAccountAmount(fields.plannedAmount);
    const day = fields.paymentDay.trim();
    const currentDay = current.paymentDay == null ? '' : String(current.paymentDay);
    return (
        fields.name.trim() !== current.name ||
        fields.incomeType !== current.incomeType ||
        fields.incomeFrequency !== current.frequency ||
        amount !== current.plannedAmount ||
        fields.startDate !== current.startDate ||
        emptyToNull(fields.endDate) !== current.endDate ||
        fields.isActive !== current.isActive ||
        fields.accountPublicId !== current.accountPublicId ||
        emptyToNull(fields.paymentMethodPublicId) !== current.paymentMethodPublicId ||
        emptyToNull(fields.categoryPublicId) !== current.categoryPublicId ||
        emptyToNull(fields.tierPublicId) !== current.tierPublicId ||
        emptyToNull(fields.notes) !== current.notes ||
        day !== currentDay
    );
}
