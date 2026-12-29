import { attachReadable } from '@/features/files/household-pieces';
import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import type { DetectInternalTransfersResult, TransactionInternalTransfer } from '@/features/transactions/internal-transfers';
import type { LinkReimbursementPayload, ReimbursementCandidate, TransactionReimbursements } from '@/features/transactions/reimbursements';
import type { SetTransactionSplitPayload, TransactionSplitResult } from '@/features/transactions/split';
import type { SetTransactionTaxNaturePayload, TransactionTaxNatureResult } from '@/features/transactions/tax-nature';
import type { ReceiptSuggestion, ReceiptSuggestionPayload } from '@/features/transactions/types';
import {
    TRANSACTION_PAGE_SIZE_DEFAULT,
    TRANSACTION_PAGE_SIZE_MAX,
    TRANSACTION_SEARCH_MAX,
    type CreateTransactionPayload,
    type ListTransactionsQuery,
    type Transaction,
    type TransactionList,
    type UpdateTransactionPayload
} from '@/features/transactions/types';

function clampPageSize(pageSize: number | undefined): number {
    const raw = pageSize ?? TRANSACTION_PAGE_SIZE_DEFAULT;
    if (!Number.isFinite(raw)) return TRANSACTION_PAGE_SIZE_DEFAULT;
    return Math.min(TRANSACTION_PAGE_SIZE_MAX, Math.max(1, Math.trunc(raw)));
}

export const transactionsApi = {
    list(query: ListTransactionsQuery = {}) {
        const page = Math.max(1, Math.trunc(query.page ?? 1));
        const params = new URLSearchParams({
            page: String(page),
            pageSize: String(clampPageSize(query.pageSize))
        });
        const accountPublicId = query.accountPublicId?.trim();
        if (accountPublicId) params.set('accountPublicId', accountPublicId);
        const categoryPublicId = query.categoryPublicId?.trim();
        if (categoryPublicId) params.set('categoryPublicId', categoryPublicId);
        const tagPublicId = query.tagPublicId?.trim();
        if (tagPublicId) params.set('tagPublicId', tagPublicId);
        const tierPublicId = query.tierPublicId?.trim();
        if (tierPublicId) params.set('tierPublicId', tierPublicId);
        const recurringExpensePublicId = query.recurringExpensePublicId?.trim();
        if (recurringExpensePublicId) params.set('recurringExpensePublicId', recurringExpensePublicId);
        const recurringIncomePublicId = query.recurringIncomePublicId?.trim();
        if (recurringIncomePublicId) params.set('recurringIncomePublicId', recurringIncomePublicId);
        const assetPublicId = query.assetPublicId?.trim();
        if (assetPublicId) params.set('assetPublicId', assetPublicId);
        if (query.type) params.set('type', query.type);
        const from = query.from?.trim();
        if (from) params.set('from', from);
        const to = query.to?.trim();
        if (to) params.set('to', to);
        const search = query.search?.trim().slice(0, TRANSACTION_SEARCH_MAX);
        if (search) params.set('search', search);
        if (query.minAmount != null && Number.isFinite(query.minAmount)) params.set('minAmount', String(query.minAmount));
        if (query.maxAmount != null && Number.isFinite(query.maxAmount)) params.set('maxAmount', String(query.maxAmount));
        const paymentMethodPublicId = query.paymentMethodPublicId?.trim();
        if (paymentMethodPublicId) params.set('paymentMethodPublicId', paymentMethodPublicId);
        const budgetPublicId = query.budgetPublicId?.trim();
        if (budgetPublicId) {
            params.set('budgetPublicId', budgetPublicId);
            if (query.budgetScope === 'out') params.set('budgetScope', 'out');
        }
        const savingsGoalPublicId = query.savingsGoalPublicId?.trim();
        if (savingsGoalPublicId) params.set('savingsGoalPublicId', savingsGoalPublicId);
        if (query.sort && query.sort !== 'dateDesc') params.set('sort', query.sort);
        return fetchWrapper.get(`/api/transactions?${params}`) as Promise<TransactionList>;
    },

    get(publicId: string) {
        return fetchWrapper.get(`/api/transactions/${encodeURIComponent(publicId)}`) as Promise<Transaction>;
    },

    create(body: CreateTransactionPayload) {
        return attachReadable(() => fetchWrapper.post('/api/transactions', body) as Promise<Transaction>);
    },

    update(publicId: string, body: UpdateTransactionPayload) {
        return fetchWrapper.put(`/api/transactions/${encodeURIComponent(publicId)}`, body) as Promise<Transaction>;
    },

    /** `unlockPeriod` confirme la suppression dans une période verrouillée. */
    remove(publicId: string, unlockPeriod = false, undoId?: string) {
        return fetchWrapper.delete(
            `/api/transactions/${encodeURIComponent(publicId)}${unlockPeriod ? '?unlockPeriod=true' : ''}`,
            undefined,
            { undoId }
        ) as Promise<void>;
    },

    /** Confirme, écarte ou réinitialise la nature fiscale (module Impôts). */
    setTaxNature(txPublicId: string, body: SetTransactionTaxNaturePayload) {
        return fetchWrapper.put(
            `/api/transactions/${encodeURIComponent(txPublicId)}/tax-nature`,
            body
        ) as Promise<TransactionTaxNatureResult>;
    },

    /** Ventile une dépense sur plusieurs catégories (remplace la ventilation du lecteur). */
    setSplit(txPublicId: string, body: SetTransactionSplitPayload) {
        return fetchWrapper.put(`/api/transactions/${encodeURIComponent(txPublicId)}/split`, body) as Promise<TransactionSplitResult>;
    },

    /** Retire la ventilation du lecteur ; la transaction garde la catégorie de la plus grosse part. */
    clearSplit(txPublicId: string, undoId?: string) {
        return fetchWrapper.delete(`/api/transactions/${encodeURIComponent(txPublicId)}/split`, undefined, {
            undoId
        }) as Promise<TransactionSplitResult>;
    },

    reimbursements(txPublicId: string) {
        return fetchWrapper.get(`/api/transactions/${encodeURIComponent(txPublicId)}/reimbursements`) as Promise<TransactionReimbursements>;
    },

    reimbursementCandidates(txPublicId: string) {
        return fetchWrapper.get(`/api/transactions/${encodeURIComponent(txPublicId)}/reimbursement-candidates`) as Promise<{
            items: ReimbursementCandidate[];
        }>;
    },

    linkReimbursement(txPublicId: string, body: LinkReimbursementPayload) {
        return fetchWrapper.post(
            `/api/transactions/${encodeURIComponent(txPublicId)}/reimbursements`,
            body
        ) as Promise<TransactionReimbursements>;
    },

    unlinkReimbursement(txPublicId: string, invoicePublicId: string) {
        return fetchWrapper.delete(
            `/api/transactions/${encodeURIComponent(txPublicId)}/reimbursements/${encodeURIComponent(invoicePublicId)}`
        ) as Promise<TransactionReimbursements>;
    },

    internalTransfer(txPublicId: string) {
        return fetchWrapper.get(
            `/api/transactions/${encodeURIComponent(txPublicId)}/internal-transfer`
        ) as Promise<TransactionInternalTransfer>;
    },

    linkInternalTransfer(txPublicId: string, counterpartPublicId: string) {
        return fetchWrapper.post(`/api/transactions/${encodeURIComponent(txPublicId)}/internal-transfer`, {
            counterpartPublicId
        }) as Promise<TransactionInternalTransfer>;
    },

    unlinkInternalTransfer(txPublicId: string) {
        return fetchWrapper.delete(
            `/api/transactions/${encodeURIComponent(txPublicId)}/internal-transfer`
        ) as Promise<TransactionInternalTransfer>;
    },

    /** Tier et catégorie proposés pour le commerçant lu sur un ticket (alias, règles, historique). */
    receiptSuggestion(body: ReceiptSuggestionPayload) {
        return fetchWrapper.post('/api/transactions/receipt-suggestion', body) as Promise<ReceiptSuggestion>;
    },

    detectInternalTransfers() {
        return fetchWrapper.post('/api/transactions/internal-transfers/detect', {}) as Promise<DetectInternalTransfersResult>;
    },

    attachFile(txPublicId: string, filePublicId: string) {
        return attachReadable(
            () => fetchWrapper.post(`/api/transactions/${encodeURIComponent(txPublicId)}/files`, { filePublicId }) as Promise<Transaction>
        );
    },

    detachFile(txPublicId: string, filePublicId: string) {
        return fetchWrapper.delete(
            `/api/transactions/${encodeURIComponent(txPublicId)}/files/${encodeURIComponent(filePublicId)}`
        ) as Promise<void>;
    }
};
