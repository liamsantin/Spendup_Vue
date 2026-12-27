/** Données déjà dans Spendup, lues en une fois : le plan les compare aux lignes du fichier. */
import { accountsApi } from '@/features/accounts/api';
import type { Currency } from '@/features/accounts/types';
import { decryptAccountFields } from '@/features/accounts/vault-fields';
import { budgetsApi } from '@/features/budgets/api';
import { categoriesApi } from '@/features/categories/api';
import { categorizationRulesApi } from '@/features/categorization-rules/api';
import type { KnownData } from '@/features/data-imports/definitions/world';
import { paymentMethodsApi } from '@/features/payment-methods/api';
import { recurringExpensesApi, recurringIncomesApi } from '@/features/recurring-payments/api';
import { todayLocalYmd } from '@/features/recurring-payments/format';
import { savingsGoalsApi } from '@/features/savings-goals/api';
import { tagsApi } from '@/features/tags/api';
import { tiersApi } from '@/features/tiers/api';
import { decryptTierFields } from '@/features/tiers/vault-fields';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { readAllPages } from '@/utils/helpers/paging';

const PAGE_SIZE = 100;

/** Un import ne touche qu'aux données personnelles : celles du foyer restent en dehors. */
function personal<Item extends { isFamily?: boolean }>(items: readonly Item[] | null | undefined): Item[] {
    return (items ?? []).filter((item) => item.isFamily !== true);
}

/** Lit toutes les pages d'une liste. */
function all<Item>(list: (query: { page: number; pageSize: number }) => Promise<{ items?: Item[] | null; totalCount?: number | null }>) {
    return readAllPages((page) => list({ page, pageSize: PAGE_SIZE }));
}

export async function loadKnownData(): Promise<KnownData> {
    const settings = useUserSettingsStore();
    const [categories, tags, accounts, tiers, methods, rules, expenses, incomes, budgets, goals] = await Promise.all([
        categoriesApi.list(),
        tagsApi.list(),
        accountsApi.list(),
        all((query) => tiersApi.list(query)),
        all((query) => paymentMethodsApi.list(query)),
        categorizationRulesApi.list(),
        all((query) => recurringExpensesApi.list(query)),
        all((query) => recurringIncomesApi.list(query)),
        budgetsApi.list(),
        savingsGoalsApi.list(),
        settings.ensureLoaded()
    ]);
    const [storedAccounts, storedTiers] = [accounts.items ?? [], personal(tiers)];
    const [readableAccounts, readableTiers] = await Promise.all([
        Promise.all(storedAccounts.map(decryptAccountFields)),
        Promise.all(storedTiers.map(decryptTierFields))
    ]);
    return {
        category: personal(categories.items),
        tag: tags.items ?? [],
        account: readableAccounts,
        tier: readableTiers,
        paymentMethod: methods,
        rule: personal(rules.items),
        recurringExpense: personal(expenses),
        recurringIncome: personal(incomes),
        budget: personal(budgets.items),
        goal: personal(goals.items),
        banks: new Map(),
        stored: new Map([...storedAccounts, ...storedTiers].map((item) => [item.publicId, item])),
        currency: (settings.settings?.defaultCurrency ?? 'CHF') as Currency,
        today: todayLocalYmd()
    };
}
