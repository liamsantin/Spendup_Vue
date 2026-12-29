import type { ElementType } from '@/features/data-imports/types';
import { useNotificationsStore } from '@/features/notifications';
import { usePaymentMethodsStore } from '@/features/payment-methods/stores/payment-methods-store';

export interface ElementChange {
    type: ElementType;
    publicId: string;
    deleted?: boolean;
}

/**
 * Remet à jour les listes déjà ouvertes après un import de données ou son annulation. Un magasin recharge sa liste au
 * premier changement reçu : un seul suffit par type, sauf pour les suppressions, que chacun retire de sa mémoire.
 */
export function refreshLists(
    changes: readonly ElementChange[],
    options: { accountsWithTransactions?: readonly (string | null)[] } = {}
): void {
    const { dispatchLocal, dispatchLocalAccountChanged } = useNotificationsStore();
    for (const accountPublicId of new Set(options.accountsWithTransactions)) {
        if (accountPublicId) dispatchLocalAccountChanged({ change: 'transactionsImported', accountPublicId });
    }
    const announced = new Set<ElementType>();
    for (const { type, publicId, deleted } of changes) {
        if (announced.has(type) && !deleted) continue;
        announced.add(type);
        switch (type) {
            case 'category':
                dispatchLocal.category({ change: deleted ? 'categoryDeleted' : 'categoryUpdated', categoryPublicId: publicId });
                break;
            case 'tag':
                dispatchLocal.tag({ change: deleted ? 'tagDeleted' : 'tagUpdated', tagPublicId: publicId });
                break;
            case 'tier':
                dispatchLocal.tier({ change: deleted ? 'tierDeleted' : 'tierUpdated', tierPublicId: publicId });
                break;
            case 'recurringExpense':
                dispatchLocal.recurringExpense({
                    change: deleted ? 'recurringExpenseDeleted' : 'recurringExpenseUpdated',
                    recurringExpensePublicId: publicId
                });
                break;
            case 'recurringIncome':
                dispatchLocal.recurringIncome({
                    change: deleted ? 'recurringIncomeDeleted' : 'recurringIncomeUpdated',
                    recurringIncomePublicId: publicId
                });
                break;
            case 'budget':
                dispatchLocal.budget({ change: deleted ? 'budgetDeleted' : 'budgetUpdated', budgetPublicId: publicId });
                break;
            case 'goal':
                dispatchLocal.savingsGoal({ change: deleted ? 'savingsGoalDeleted' : 'savingsGoalUpdated', savingsGoalPublicId: publicId });
                break;
            case 'account':
                dispatchLocalAccountChanged({ change: 'updated', accountPublicId: publicId });
                break;
            case 'paymentMethod': {
                const methods = usePaymentMethodsStore();
                if (methods.initialized) void methods.loadList({ force: true }).catch(() => undefined);
                break;
            }
            default:
                // Les règles sont relues à chaque ouverture de leur page.
                break;
        }
    }
}
