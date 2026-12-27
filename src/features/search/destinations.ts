import { accountDetailPath } from '@/features/accounts/paths';
import { budgetDetailPath } from '@/features/budgets/paths';
import { contractDetailPath } from '@/features/contracts/paths';
import { recurrenceDetailPath } from '@/features/recurring-payments/paths';
import { savingsGoalDetailPath } from '@/features/savings-goals/paths';
import type { SearchItem, SearchType } from '@/features/search/types';

const TRANSACTIONS_PATH = '/app/finances/transactions';

/** Page ouverte par un résultat. Une catégorie ou un tag, sans fiche, mène à ses transactions. */
export function searchItemPath(type: SearchType, item: Pick<SearchItem, 'publicId' | 'kind'>): string {
    const id = encodeURIComponent(item.publicId);
    switch (type) {
        case 'accounts':
            return accountDetailPath(item.publicId);
        case 'transactions':
            return `${TRANSACTIONS_PATH}?transaction=${id}`;
        case 'tiers':
            return `/app/gestion/tiers/${id}`;
        case 'categories':
            return `${TRANSACTIONS_PATH}?category=${id}`;
        case 'tags':
            return `${TRANSACTIONS_PATH}?tag=${id}`;
        case 'budgets':
            return budgetDetailPath(item.publicId);
        case 'goals':
            return savingsGoalDetailPath(item.publicId);
        case 'recurring':
            return recurrenceDetailPath(item.kind === 'income' ? 'income' : 'expense', item.publicId);
        case 'contracts':
            return contractDetailPath(item.publicId);
        case 'events':
            return `/app/calendrier?event=${id}`;
        case 'files':
            return `/app/gestion/files/${id}`;
    }
}

/** Liste des transactions filtrée par la même recherche. */
export function searchTransactionsPath(query: string): string {
    return `${TRANSACTIONS_PATH}?q=${encodeURIComponent(query)}`;
}
