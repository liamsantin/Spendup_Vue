import type { Budget } from '@/features/budgets/types';
import { findCategoryInTree } from '@/features/categories/format';
import type { Category } from '@/features/categories/types';
import { transactionToFormFields, type TransactionFormFields } from '@/features/transactions/payload';
import { canWriteTransaction } from '@/features/transactions/rights';
import { isInternalTransferLeg } from '@/features/transactions/internal-transfers';
import type { Transaction } from '@/features/transactions/types';
import type { Account } from '@/features/accounts/types';

/** Catégorie du budget + enfants. `null` = enveloppe globale (toutes les dépenses). */
export function budgetLinkedCategoryIds(budget: Pick<Budget, 'categoryPublicId'>, categories: readonly Category[]): Set<string> | null {
    const id = budget.categoryPublicId?.trim();
    if (!id) return null;
    const ids = new Set<string>([id]);
    const node = findCategoryInTree(categories, id);
    for (const child of node?.children ?? []) ids.add(child.publicId);
    return ids;
}

export function isTransactionInBudgetWindow(
    transaction: Pick<Transaction, 'operationDate'>,
    budget: Pick<Budget, 'periodStart' | 'periodEnd'>
): boolean {
    return transaction.operationDate >= budget.periodStart && transaction.operationDate <= budget.periodEnd;
}

/**
 * Dépense comptée dans l'enveloppe, comme côté API : une jambe de virement interne n'est pas une dépense ; une dépense
 * ventilée y compte dès qu'une de ses parts est dans les catégories du budget.
 */
export function isTransactionCountedInBudget(
    transaction: Pick<Transaction, 'type' | 'operationDate' | 'categoryPublicId' | 'currency' | 'internalTransferPublicId' | 'splits'>,
    budget: Pick<Budget, 'periodStart' | 'periodEnd' | 'currency' | 'categoryPublicId'>,
    linkedCategoryIds: Set<string> | null
): boolean {
    if (transaction.type !== 'depense') return false;
    if (isInternalTransferLeg(transaction)) return false;
    if (transaction.currency !== budget.currency) return false;
    if (!isTransactionInBudgetWindow(transaction, budget)) return false;
    if (!linkedCategoryIds) return true;
    if (transaction.splits?.length) return transaction.splits.some((part) => linkedCategoryIds.has(part.categoryPublicId));
    return !!transaction.categoryPublicId && linkedCategoryIds.has(transaction.categoryPublicId);
}

export function isTransactionLinkableToBudget(
    transaction: Transaction,
    budget: Pick<Budget, 'periodStart' | 'periodEnd' | 'currency' | 'categoryPublicId'>,
    linkedCategoryIds: Set<string> | null,
    accounts: readonly Pick<Account, 'publicId' | 'myRole' | 'isActive'>[]
): boolean {
    if (!budget.categoryPublicId) return false;
    if (transaction.amount == null) return false;
    if (!canWriteTransaction(transaction, accounts)) return false;
    if (isTransactionCountedInBudget(transaction, budget, linkedCategoryIds)) return false;
    if (transaction.type !== 'depense') return false;
    if (isInternalTransferLeg(transaction)) return false;
    if (transaction.currency !== budget.currency) return false;
    return isTransactionInBudgetWindow(transaction, budget);
}

/** Dépense déjà dans l’enveloppe, que l’on peut retirer en vidant sa catégorie (pas une dépense ventilée : ses autres parts seraient perdues). */
export function isTransactionUnlinkableFromBudget(
    transaction: Transaction,
    budget: Pick<Budget, 'periodStart' | 'periodEnd' | 'currency' | 'categoryPublicId'>,
    linkedCategoryIds: Set<string> | null,
    accounts: readonly Pick<Account, 'publicId' | 'myRole' | 'isActive'>[]
): boolean {
    if (!budget.categoryPublicId) return false;
    if (transaction.amount == null) return false;
    if (!canWriteTransaction(transaction, accounts)) return false;
    if (transaction.splits?.length) return false;
    return isTransactionCountedInBudget(transaction, budget, linkedCategoryIds);
}

export function transactionFormFieldsWithCategory(transaction: Transaction, categoryPublicId: string): TransactionFormFields | null {
    const fields = transactionToFormFields(transaction);
    if (!fields) return null;
    fields.categoryPublicId = categoryPublicId;
    return fields;
}
