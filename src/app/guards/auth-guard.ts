import type { NavigationGuard } from 'vue-router';
import { useAuthStore } from '@/features/auth';
import { APP_HOME_ROUTE, AUTH_ROUTE, isTransientAuthError } from '@/features/auth/stores/internal/auth-session';
import { sanitizeReturnUrl } from '@/features/auth/safe-return-url';
import { useFriendsStore } from '@/features/friends';
import { useAccountsStore } from '@/features/accounts';
import { usePaymentMethodsStore } from '@/features/payment-methods/stores/payment-methods-store';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import { useTagsStore } from '@/features/tags/stores/tags-store';
import { useImportsStore } from '@/features/imports/stores/imports-store';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import { useBudgetsStore } from '@/features/budgets/stores/budgets-store';
import { useSavingsGoalsStore } from '@/features/savings-goals/stores/savings-goals-store';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import { useAssetsStore } from '@/features/assets/stores/assets-store';
import { useRealEstateStore } from '@/features/real-estate/stores/real-estate-store';
import { useInvestmentsStore } from '@/features/investments/stores/investments-store';
import { useInstrumentsStore } from '@/features/investments/stores/instruments-store';
import { useLiabilitiesStore } from '@/features/liabilities/stores/liabilities-store';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';
import { usePersonalLoansStore } from '@/features/personal-loans/stores/personal-loans-store';
import { useSharedDebtsStore } from '@/features/shared-debts/stores/shared-debts-store';
import { useNetWorthStore } from '@/features/net-worth/stores/net-worth-store';
import { useNotificationsStore } from '@/features/notifications';
import { useUserSettingsStore } from '@/features/user-settings';
import { isDevAppEnv } from '@/utils/helpers/env-helpers';
import { isDemoPath, isDemoSession } from '@/features/demo/session';
import { APP_TARGET } from '@/utils/helpers/app-target';

const MAINTENANCE_ROUTE = '/auth/maintenance';

export const authGuard: NavigationGuard = async (to, _from, next) => {
    const auth = useAuthStore();
    const requiresAuth = to.matched.some((record) => record.meta.requiresAuth);
    const devOnly = to.matched.some((record) => record.meta.devOnly);

    if (devOnly && !isDevAppEnv()) {
        return next('/auth/404');
    }

    // Mode cookie : restaure l’access via refresh HttpOnly avant les checks auth.
    // La démo restaure une session mémoire, sans refresh.
    await auth.bootstrapSession();

    if (isDemoSession() && (to.path === AUTH_ROUTE || to.path.startsWith(`${AUTH_ROUTE}/`))) {
        auth.exitDemo();
        return next();
    }

    if (isDemoPath(to.path) && !isDemoSession()) {
        if (auth.isAuthenticated && APP_TARGET !== 'demo') {
            return next({ path: `/app${to.path.slice('/demo'.length)}`, query: to.query, hash: to.hash, replace: true });
        }
        auth.enterDemo();
    }

    if (requiresAuth) {
        if (!auth.isAuthenticated) {
            auth.returnUrl = sanitizeReturnUrl(to.fullPath, APP_HOME_ROUTE);
            return next(AUTH_ROUTE);
        }
        if (!auth.user) {
            try {
                const me = await auth.fetchMe();
                if (!me && auth.isAuthenticated && auth.lastRefreshTransient) {
                    auth.returnUrl = sanitizeReturnUrl(to.fullPath, APP_HOME_ROUTE);
                    return next(MAINTENANCE_ROUTE);
                }
                if (!me || !auth.isAuthenticated) {
                    auth.returnUrl = sanitizeReturnUrl(to.fullPath, APP_HOME_ROUTE);
                    await auth.forceReLogin();
                    // `forceReLogin` a déjà navigué vers /auth — annuler la nav courante.
                    return next(false);
                }
            } catch (e: unknown) {
                auth.returnUrl = sanitizeReturnUrl(to.fullPath, APP_HOME_ROUTE);
                // API injoignable ou en 5xx : la session reste valide, on attend sur la page de maintenance.
                if (isTransientAuthError(e)) {
                    return next(MAINTENANCE_ROUTE);
                }
                await auth.forceReLogin();
                return next(false);
            }
        }
        try {
            await useUserSettingsStore().ensureLoaded();
        } catch {
            // Settings non bloquants : l’app reste accessible
        }
        try {
            await useNotificationsStore().onAuthenticatedSession();
        } catch {
            // Hub / badge non bloquants
        }
        useFriendsStore().onAuthenticatedSession();
        useAccountsStore().onAuthenticatedSession();
        usePaymentMethodsStore().onAuthenticatedSession();
        useTransactionsStore().onAuthenticatedSession();
        useCategoriesStore().onAuthenticatedSession();
        useTagsStore().onAuthenticatedSession();
        useImportsStore().onAuthenticatedSession();
        useTiersStore().onAuthenticatedSession();
        useRecurringPaymentsStore().onAuthenticatedSession();
        useBudgetsStore().onAuthenticatedSession();
        useSavingsGoalsStore().onAuthenticatedSession();
        useAssetsStore().onAuthenticatedSession();
        useRealEstateStore().onAuthenticatedSession();
        useInvestmentsStore().onAuthenticatedSession();
        useInstrumentsStore().onAuthenticatedSession();
        useLiabilitiesStore().onAuthenticatedSession();
        useContractsStore().onAuthenticatedSession();
        usePersonalLoansStore().onAuthenticatedSession();
        useSharedDebtsStore().onAuthenticatedSession();
        useNetWorthStore().onAuthenticatedSession();
        return next();
    }

    if (auth.isAuthenticated && (to.path === AUTH_ROUTE || to.path === `${AUTH_ROUTE}/login` || to.path === `${AUTH_ROUTE}/register`)) {
        return next(APP_HOME_ROUTE);
    }

    if (to.path === '/auth/two-step' && !auth.twoFactorToken) {
        return next(AUTH_ROUTE);
    }

    next();
};
