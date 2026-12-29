import { ASSETS_PATHS } from '@/features/assets/paths';
import { BUDGETS_PATHS } from '@/features/budgets/paths';
import { CONTRACTS_PATH } from '@/features/contracts/paths';
import { IMPORTS_PATHS } from '@/features/imports/paths';
import { DEBTS_PATHS } from '@/features/liabilities/paths';
import { RECURRENCES_PATHS } from '@/features/recurring-payments/paths';
import { SAVINGS_GOALS_PATHS } from '@/features/savings-goals/paths';

/**
 * Actions de la recherche (Ctrl+K) : chacune mène à une création (`?create=1` ouvre le formulaire, voir `useCreateFromQuery`).
 * Titre et mots-clés : `header.search.actions.<id>`. Les premières sont proposées avant toute saisie.
 */
export const SEARCH_ACTIONS = [
    { id: 'transaction', path: '/app/finances/transactions?create=1' },
    { id: 'import', path: `${IMPORTS_PATHS.list}?create=1` },
    { id: 'dataImport', path: IMPORTS_PATHS.newData },
    { id: 'budget', path: `${BUDGETS_PATHS.list}?create=1` },
    { id: 'event', path: '/app/calendrier?create=1' },
    { id: 'file', path: '/app/gestion/files?upload=1' },
    { id: 'recurrence', path: `${RECURRENCES_PATHS.overview}?create=1` },
    { id: 'goal', path: `${SAVINGS_GOALS_PATHS.list}?create=1` },
    { id: 'account', path: '/app/finances/comptes?create=1' },
    { id: 'tier', path: '/app/gestion/tiers?create=1' },
    { id: 'contract', path: `${CONTRACTS_PATH}?create=1` },
    { id: 'asset', path: `${ASSETS_PATHS.list}?create=1` },
    { id: 'debt', path: `${DEBTS_PATHS.liabilities}?create=1` }
] as const;
