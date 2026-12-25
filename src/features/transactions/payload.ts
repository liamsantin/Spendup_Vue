import { parseAccountAmount } from '@/features/accounts/format';
import type { Account } from '@/features/accounts/types';
import { sanitizeTagPublicIds, sameTagPublicIds } from '@/features/tags/format';
import {
    emptyToNull,
    isOperationDateInFuture,
    isOperationDateInFutureUtc,
    isValidYmd,
    sourceAccountPublicId,
    targetAccountPublicId
} from '@/features/transactions/format';
import { canWriteTransactions, canWriteTransfer } from '@/features/transactions/rights';
import {
    TRANSACTION_LABEL_MAX,
    TRANSACTION_TYPES,
    type CreateTransactionPayload,
    type Transaction,
    type TransactionExchangePayload,
    type TransactionType,
    type UpdateTransactionPayload
} from '@/features/transactions/types';

export type TransactionPayloadErrorCode =
    | 'typeInvalid'
    | 'accountRequired'
    | 'labelRequired'
    | 'labelTooLong'
    | 'amountInvalid'
    | 'amountNotPositive'
    | 'operationDateRequired'
    | 'operationDateInvalid'
    | 'operationDateFuture'
    | 'valueDateInvalid'
    | 'valueDateBeforeOperation'
    | 'counterpartyRequired'
    | 'counterpartyNotAllowed'
    | 'counterpartySame'
    | 'accountArchived'
    | 'receivedRequired'
    | 'receivedInvalid'
    | 'receivedNotPositive'
    | 'feeInvalid'
    | 'feeTooHigh'
    | 'forbidden'
    | 'savingsGoalInvalid'
    | 'savingsGoalNoAccount'
    | 'savingsGoalCurrencyMismatch'
    | 'savingsGoalAccountMismatch';

export type TransactionFormFields = {
    type: TransactionType;
    accountPublicId: string;
    counterpartyAccountPublicId: string;
    label: string;
    amount: string;
    /** Montant reçu, seulement pour un transfert entre devises. */
    counterpartyAmount?: string;
    /** Frais de change compris dans `amount`, seulement pour un transfert entre devises. Vide = aucun. */
    feeAmount?: string;
    operationDate: string;
    valueDate: string | null;
    paymentMethodPublicId: string;
    categoryPublicId: string;
    tierPublicId: string;
    /** Template de récurrence lié (charge si `depense`, revenu si `revenu`). */
    recurrencePublicId: string;
    /** Objectif d’épargne lié. Vide = détaché. */
    savingsGoalPublicId: string;
    /** Actif du patrimoine. Vide = détaché. La devise peut différer de celle de la transaction. */
    assetPublicId: string;
    tagPublicIds: string[];
};

export type SavingsGoalLinkHint = {
    publicId: string;
    accountPublicId: string | null;
    currency: string;
};

export type TransactionPayloadContext = {
    accounts: readonly Pick<Account, 'publicId' | 'currency' | 'isActive' | 'myRole'>[];
    now?: Date;
    /**
     * Fuseau de l'utilisateur pour juger une date « dans le futur », comme l'API. `null` = fuseau du navigateur ;
     * absent = calendrier UTC (ancien comportement, gardé pour les appels qui ne connaissent pas l'utilisateur).
     */
    timeZone?: string | null;
    /** Objectifs connus — validation client du lien. Absents = le serveur tranche. */
    savingsGoals?: readonly SavingsGoalLinkHint[];
};

export type BuildTransactionPayloadOk<T> = { ok: true; payload: T };
export type BuildTransactionPayloadFail = { ok: false; code: TransactionPayloadErrorCode; field?: string };
export type BuildTransactionPayloadResult<T> = BuildTransactionPayloadOk<T> | BuildTransactionPayloadFail;

function fail(code: TransactionPayloadErrorCode, field?: string): BuildTransactionPayloadFail {
    return field ? { ok: false, code, field } : { ok: false, code };
}

export function normalizeLabel(raw: string | null | undefined): string {
    return (raw ?? '').trim();
}

/** publicId du template lié selon le type de TX (vide si transfert / absent). */
export function recurrencePublicIdFromTransaction(
    transaction: Pick<Transaction, 'type' | 'recurringExpensePublicId' | 'recurringIncomePublicId'>
): string {
    if (transaction.type === 'depense') return transaction.recurringExpensePublicId?.trim() || '';
    if (transaction.type === 'revenu') return transaction.recurringIncomePublicId?.trim() || '';
    return '';
}

type CommonFields =
    | BuildTransactionPayloadFail
    | {
          ok: true;
          label: string;
          amount: number;
          operationDate: string;
          valueDate: string | null;
          paymentMethodPublicId: string | null;
          categoryPublicId: string | null;
          tierPublicId: string | null;
          recurrencePublicId: string | null;
      };

function commonFields(fields: TransactionFormFields, now?: Date, timeZone?: string | null): CommonFields {
    const label = normalizeLabel(fields.label);
    if (!label) return fail('labelRequired', 'label');
    if (label.length > TRANSACTION_LABEL_MAX) return fail('labelTooLong', 'label');

    const amount = parseAccountAmount(fields.amount);
    if (amount == null) return fail('amountInvalid', 'amount');
    if (amount <= 0) return fail('amountNotPositive', 'amount');

    const operationDate = emptyToNull(fields.operationDate);
    if (!operationDate) return fail('operationDateRequired', 'operationDate');
    if (!isValidYmd(operationDate)) return fail('operationDateInvalid', 'operationDate');
    const inFuture =
        timeZone === undefined ? isOperationDateInFutureUtc(operationDate, now) : isOperationDateInFuture(operationDate, timeZone, now);
    if (inFuture) return fail('operationDateFuture', 'operationDate');

    const valueDate = emptyToNull(fields.valueDate);
    if (valueDate) {
        if (!isValidYmd(valueDate)) return fail('valueDateInvalid', 'valueDate');
        if (valueDate < operationDate) return fail('valueDateBeforeOperation', 'valueDate');
    }

    const recurrencePublicId = fields.type === 'transfert' ? null : emptyToNull(fields.recurrencePublicId);

    return {
        ok: true,
        label,
        amount,
        operationDate,
        valueDate,
        paymentMethodPublicId: emptyToNull(fields.paymentMethodPublicId),
        categoryPublicId: emptyToNull(fields.categoryPublicId),
        tierPublicId: emptyToNull(fields.tierPublicId),
        recurrencePublicId
    };
}

function resolveAccount(
    accounts: TransactionPayloadContext['accounts'],
    publicId: string
): Pick<Account, 'publicId' | 'currency' | 'isActive' | 'myRole'> | undefined {
    return accounts.find((a) => a.publicId === publicId);
}

/**
 * Transfert entre deux comptes de devises différentes. Si l'un des comptes n'est plus visible, un montant reçu déjà
 * enregistré en tient lieu.
 */
export function isExchangeTransfer(fields: TransactionFormFields, accounts: TransactionPayloadContext['accounts']): boolean {
    if (fields.type !== 'transfert') return false;
    const source = resolveAccount(accounts, fields.accountPublicId.trim());
    const target = resolveAccount(accounts, fields.counterpartyAccountPublicId.trim());
    if (source && target) return source.currency !== target.currency;
    return !!fields.counterpartyAmount?.trim();
}

/** Montant reçu (obligatoire) et frais (0 par défaut) d'un transfert entre devises ; vide pour tout le reste. */
function exchangeFields(
    fields: TransactionFormFields,
    accounts: TransactionPayloadContext['accounts'],
    amount: number
): BuildTransactionPayloadResult<TransactionExchangePayload> {
    if (!isExchangeTransfer(fields, accounts)) return { ok: true, payload: {} };
    const receivedText = fields.counterpartyAmount?.trim() ?? '';
    if (!receivedText) return fail('receivedRequired', 'counterpartyAmount');
    const counterpartyAmount = parseAccountAmount(receivedText);
    if (counterpartyAmount == null) return fail('receivedInvalid', 'counterpartyAmount');
    if (counterpartyAmount <= 0) return fail('receivedNotPositive', 'counterpartyAmount');
    const feeText = fields.feeAmount?.trim() ?? '';
    const feeAmount = feeText ? parseAccountAmount(feeText) : 0;
    if (feeAmount == null || feeAmount < 0) return fail('feeInvalid', 'feeAmount');
    if (feeAmount >= amount) return fail('feeTooHigh', 'feeAmount');
    return { ok: true, payload: { counterpartyAmount, feeAmount } };
}

function recurrencePayloadFields(
    type: TransactionType,
    recurrencePublicId: string | null
): Pick<UpdateTransactionPayload, 'recurringExpensePublicId' | 'recurringIncomePublicId'> {
    if (type === 'depense') {
        return { recurringExpensePublicId: recurrencePublicId, recurringIncomePublicId: null };
    }
    if (type === 'revenu') {
        return { recurringExpensePublicId: null, recurringIncomePublicId: recurrencePublicId };
    }
    return { recurringExpensePublicId: null, recurringIncomePublicId: null };
}

function involvedFormAccountIds(fields: TransactionFormFields): string[] {
    const ids = [fields.accountPublicId.trim()].filter(Boolean);
    const counterparty = emptyToNull(fields.counterpartyAccountPublicId);
    if (fields.type === 'transfert' && counterparty && !ids.includes(counterparty)) ids.push(counterparty);
    return ids;
}

function savingsGoalLinkError(fields: TransactionFormFields, context: TransactionPayloadContext): BuildTransactionPayloadFail | null {
    const id = emptyToNull(fields.savingsGoalPublicId);
    if (!id) return null;
    const goals = context.savingsGoals;
    if (!goals) return null;
    const goal = goals.find((item) => item.publicId === id);
    if (!goal) return fail('savingsGoalInvalid', 'savingsGoalPublicId');
    if (!goal.accountPublicId) return fail('savingsGoalNoAccount', 'savingsGoalPublicId');
    if (!involvedFormAccountIds(fields).includes(goal.accountPublicId)) {
        return fail('savingsGoalAccountMismatch', 'savingsGoalPublicId');
    }
    // le mouvement compté est celui du compte de l'objectif : dans un transfert entre devises, la source peut différer
    const linked = resolveAccount(context.accounts, goal.accountPublicId);
    if (linked && linked.currency !== goal.currency) {
        return fail('savingsGoalCurrencyMismatch', 'savingsGoalPublicId');
    }
    return null;
}

export function buildCreateTransactionPayload(
    fields: TransactionFormFields,
    context: TransactionPayloadContext = { accounts: [] }
): BuildTransactionPayloadResult<CreateTransactionPayload> {
    if (!TRANSACTION_TYPES.includes(fields.type)) {
        return fail('typeInvalid', 'type');
    }

    const accountPublicId = fields.accountPublicId.trim();
    if (!accountPublicId) return fail('accountRequired', 'accountPublicId');

    const common = commonFields(fields, context.now, context.timeZone);
    if (!common.ok) return common;

    const source = resolveAccount(context.accounts, accountPublicId);
    if (source && !canWriteTransactions(source)) {
        return fail(source.isActive ? 'forbidden' : 'accountArchived', 'accountPublicId');
    }

    const counterpartyId = emptyToNull(fields.counterpartyAccountPublicId);

    if (fields.type === 'transfert') {
        if (!counterpartyId) return fail('counterpartyRequired', 'counterpartyAccountPublicId');
        if (counterpartyId === accountPublicId) return fail('counterpartySame', 'counterpartyAccountPublicId');
        const target = resolveAccount(context.accounts, counterpartyId);
        if (source && target && !canWriteTransfer(source, target)) {
            return fail(!source.isActive || !target.isActive ? 'accountArchived' : 'forbidden', 'counterpartyAccountPublicId');
        }
    } else if (counterpartyId) {
        return fail('counterpartyNotAllowed', 'counterpartyAccountPublicId');
    }

    const exchange = exchangeFields(fields, context.accounts, common.amount);
    if (!exchange.ok) return exchange;

    const payload: CreateTransactionPayload = {
        type: fields.type,
        accountPublicId,
        label: common.label,
        amount: common.amount,
        operationDate: common.operationDate,
        ...exchange.payload
    };
    if (fields.type === 'transfert') {
        payload.counterpartyAccountPublicId = counterpartyId;
    }
    if (common.valueDate) payload.valueDate = common.valueDate;
    if (common.paymentMethodPublicId) payload.paymentMethodPublicId = common.paymentMethodPublicId;
    if (common.categoryPublicId) payload.categoryPublicId = common.categoryPublicId;
    if (common.tierPublicId) payload.tierPublicId = common.tierPublicId;
    const recurrence = recurrencePayloadFields(fields.type, common.recurrencePublicId);
    if (recurrence.recurringExpensePublicId) payload.recurringExpensePublicId = recurrence.recurringExpensePublicId;
    if (recurrence.recurringIncomePublicId) payload.recurringIncomePublicId = recurrence.recurringIncomePublicId;
    const goalError = savingsGoalLinkError(fields, context);
    if (goalError) return goalError;
    const savingsGoalPublicId = emptyToNull(fields.savingsGoalPublicId);
    if (savingsGoalPublicId) payload.savingsGoalPublicId = savingsGoalPublicId;
    const assetPublicId = emptyToNull(fields.assetPublicId);
    if (assetPublicId) payload.assetPublicId = assetPublicId;
    const tagPublicIds = sanitizeTagPublicIds(fields.tagPublicIds);
    if (tagPublicIds.length) payload.tagPublicIds = tagPublicIds;

    return { ok: true, payload };
}

export function buildUpdateTransactionPayload(
    fields: TransactionFormFields,
    context: TransactionPayloadContext = { accounts: [] }
): BuildTransactionPayloadResult<UpdateTransactionPayload> {
    const common = commonFields(fields, context.now, context.timeZone);
    if (!common.ok) return common;

    const accountPublicId = fields.accountPublicId.trim();
    const source = accountPublicId ? resolveAccount(context.accounts, accountPublicId) : undefined;
    if (source && !canWriteTransactions(source)) {
        return fail(source.isActive ? 'forbidden' : 'accountArchived', 'accountPublicId');
    }
    if (fields.type === 'transfert') {
        const counterpartyId = emptyToNull(fields.counterpartyAccountPublicId);
        const target = counterpartyId ? resolveAccount(context.accounts, counterpartyId) : undefined;
        if (source && target && !canWriteTransfer(source, target)) {
            return fail(!source.isActive || !target.isActive ? 'accountArchived' : 'forbidden');
        }
    }

    const goalError = savingsGoalLinkError(fields, context);
    if (goalError) return goalError;

    const exchange = exchangeFields(fields, context.accounts, common.amount);
    if (!exchange.ok) return exchange;

    const recurrence = recurrencePayloadFields(fields.type, common.recurrencePublicId);
    const payload: UpdateTransactionPayload = {
        label: common.label,
        amount: common.amount,
        operationDate: common.operationDate,
        valueDate: common.valueDate,
        paymentMethodPublicId: common.paymentMethodPublicId,
        categoryPublicId: common.categoryPublicId,
        tierPublicId: common.tierPublicId,
        recurringExpensePublicId: recurrence.recurringExpensePublicId,
        recurringIncomePublicId: recurrence.recurringIncomePublicId,
        savingsGoalPublicId: emptyToNull(fields.savingsGoalPublicId),
        assetPublicId: emptyToNull(fields.assetPublicId),
        tagPublicIds: sanitizeTagPublicIds(fields.tagPublicIds),
        ...exchange.payload
    };
    return { ok: true, payload };
}

export function isTransactionFormDirty(
    transaction: Pick<TransactionFormDirtySource, keyof TransactionFormDirtySource>,
    fields: TransactionFormFields
): boolean {
    if (normalizeLabel(fields.label) !== normalizeLabel(transaction.label)) return true;
    const formAmount = parseAccountAmount(fields.amount);
    if (formAmount == null || transaction.amount == null || formAmount !== Number(transaction.amount.toFixed(2))) return true;
    if (transaction.exchange) {
        if (parseAccountAmount(fields.counterpartyAmount) !== transaction.exchange.counterpartyAmount) return true;
        // des frais illisibles comptent comme un changement : c'est l'enregistrement qui les refuse
        const feeText = fields.feeAmount?.trim() ?? '';
        if ((feeText ? parseAccountAmount(feeText) : 0) !== (transaction.exchange.feeAmount ?? 0)) return true;
    }
    if (emptyToNull(fields.operationDate) !== emptyToNull(transaction.operationDate)) return true;
    if (emptyToNull(fields.valueDate) !== emptyToNull(transaction.valueDate)) return true;
    if (emptyToNull(fields.paymentMethodPublicId) !== emptyToNull(transaction.paymentMethodPublicId)) return true;
    if (emptyToNull(fields.categoryPublicId) !== emptyToNull(transaction.categoryPublicId)) return true;
    if (emptyToNull(fields.tierPublicId) !== emptyToNull(transaction.tierPublicId ?? null)) return true;
    if (emptyToNull(fields.recurrencePublicId) !== emptyToNull(recurrencePublicIdFromTransaction(transaction))) return true;
    if (emptyToNull(fields.savingsGoalPublicId) !== emptyToNull(transaction.savingsGoalPublicId ?? null)) return true;
    if (emptyToNull(fields.assetPublicId) !== emptyToNull(transaction.assetPublicId ?? null)) return true;
    if (!sameTagPublicIds(fields.tagPublicIds, transaction.tagPublicIds)) return true;
    return false;
}

/** Montant reçu et frais en texte de saisie ; vides hors transfert entre devises (aucuns frais = champ vide). */
export function exchangeToFormFields(transaction: Pick<Transaction, 'exchange'>): { counterpartyAmount: string; feeAmount: string } {
    const { counterpartyAmount, feeAmount } = transaction.exchange ?? {};
    return { counterpartyAmount: counterpartyAmount?.toFixed(2) ?? '', feeAmount: feeAmount ? feeAmount.toFixed(2) : '' };
}

export function transactionToFormFields(transaction: Transaction): TransactionFormFields | null {
    if (transaction.amount == null || !transaction.movements.length) return null;
    return {
        type: transaction.type,
        // vide : transfert réduit à sa jambe créditée. La modification n'envoie pas le compte.
        accountPublicId: sourceAccountPublicId(transaction) ?? '',
        counterpartyAccountPublicId: targetAccountPublicId(transaction) ?? '',
        label: transaction.label,
        amount: transaction.amount.toFixed(2),
        ...exchangeToFormFields(transaction),
        operationDate: transaction.operationDate,
        valueDate: transaction.valueDate,
        paymentMethodPublicId: transaction.paymentMethodPublicId ?? '',
        categoryPublicId: transaction.categoryPublicId ?? '',
        tierPublicId: transaction.tierPublicId ?? '',
        recurrencePublicId: recurrencePublicIdFromTransaction(transaction),
        savingsGoalPublicId: transaction.savingsGoalPublicId ?? '',
        assetPublicId: transaction.assetPublicId ?? '',
        tagPublicIds: sanitizeTagPublicIds(transaction.tagPublicIds)
    };
}

type TransactionFormDirtySource = {
    type: TransactionType;
    label: string;
    amount: number | null;
    exchange?: Transaction['exchange'];
    operationDate: string;
    valueDate: string | null;
    paymentMethodPublicId: string | null;
    categoryPublicId: string | null;
    tierPublicId?: string | null;
    recurringExpensePublicId: string | null;
    recurringIncomePublicId: string | null;
    savingsGoalPublicId?: string | null;
    assetPublicId?: string | null;
    tagPublicIds?: string[] | null;
};
