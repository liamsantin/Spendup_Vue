import { computed } from 'vue';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { useAuthStore } from '@/features/auth';
import { useBudgetsStore } from '@/features/budgets/stores/budgets-store';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import { onboardingDoneCount, onboardingProgress } from '@/features/onboarding/progress';
import { ONBOARDING_STEPS } from '@/features/onboarding/types';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';

/** Avancement de l'accueil guidé, lu dans les données déjà chargées par les pages. */
export function useOnboarding() {
    const auth = useAuthStore();
    const accounts = useAccountsStore();
    const categories = useCategoriesStore();
    const transactions = useTransactionsStore();
    const budgets = useBudgetsStore();

    /** Faux tant que les listes ne sont pas arrivées : sans elles, tout paraîtrait à faire. */
    const ready = computed(
        () => !!auth.user && accounts.initialized && categories.initialized && transactions.initialized && budgets.initialized
    );

    const progress = computed(() =>
        onboardingProgress({
            countryId: auth.user?.countryId,
            accountCount: accounts.accounts.length,
            categoryCount: categories.items.length,
            transactionCount: transactions.items.length,
            budgetCount: budgets.items.length
        })
    );
    const doneCount = computed(() => onboardingDoneCount(progress.value));
    const complete = computed(() => doneCount.value === ONBOARDING_STEPS.length);

    /** Mêmes listes que le tableau de bord : déjà en mémoire, elles ne sont pas redemandées. */
    async function load() {
        await Promise.allSettled([
            accounts.bootstrap('Accounts'),
            categories.bootstrap(),
            transactions.bootstrap(),
            budgets.bootstrap({ isActive: true })
        ]);
    }

    return { ready, progress, doneCount, complete, load };
}
