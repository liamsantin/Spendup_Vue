import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import type { RouteLocationNormalized } from 'vue-router';

vi.mock('@/utils/helpers/env-helpers', () => ({
    isDevAppEnv: () => false
}));

vi.mock('@/utils/helpers/axios-helpers', async () => {
    const actual = await vi.importActual<typeof import('@/utils/helpers/axios-helpers')>('@/utils/helpers/axios-helpers');
    return {
        ...actual,
        isAuthCookieMode: () => false
    };
});

vi.mock('@/features/notifications', () => ({
    useNotificationsStore: () => ({
        onAuthenticatedSession: vi.fn().mockResolvedValue(undefined),
        reset: vi.fn()
    })
}));

vi.mock('@/features/friends', () => ({
    useFriendsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/accounts', () => ({
    useAccountsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/payment-methods/stores/payment-methods-store', () => ({
    usePaymentMethodsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/transactions/stores/transactions-store', () => ({
    useTransactionsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/categories/stores/categories-store', () => ({
    useCategoriesStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/tags/stores/tags-store', () => ({
    useTagsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/imports/stores/imports-store', () => ({
    useImportsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/tiers/stores/tiers-store', () => ({
    useTiersStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/recurring-payments/stores/recurring-payments-store', () => ({
    useRecurringPaymentsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/recurring-payments/stores/recurring-suggestions-store', () => ({
    useRecurringSuggestionsStore: () => ({
        reset: vi.fn()
    })
}));

vi.mock('@/features/budgets/stores/budgets-store', () => ({
    useBudgetsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/savings-goals/stores/savings-goals-store', () => ({
    useSavingsGoalsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/assets/stores/assets-store', () => ({
    useAssetsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/real-estate/stores/real-estate-store', () => ({
    useRealEstateStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/investments/stores/investments-store', () => ({
    useInvestmentsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/investments/stores/instruments-store', () => ({
    useInstrumentsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/liabilities/stores/liabilities-store', () => ({
    useLiabilitiesStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/contracts/stores/contracts-store', () => ({
    useContractsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/personal-loans/stores/personal-loans-store', () => ({
    usePersonalLoansStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/shared-debts/stores/shared-debts-store', () => ({
    useSharedDebtsStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/net-worth/stores/net-worth-store', () => ({
    useNetWorthStore: () => ({
        onAuthenticatedSession: vi.fn()
    })
}));

vi.mock('@/features/user-settings', () => ({
    useUserSettingsStore: () => ({
        ensureLoaded: vi.fn().mockResolvedValue(undefined),
        reset: vi.fn()
    })
}));

import { authGuard } from '@/app/guards/auth-guard';
import { useAuthStore } from '@/features/auth/stores/auth-store';

function route(path: string, requiresAuth = true): RouteLocationNormalized {
    return {
        path,
        fullPath: path,
        name: undefined,
        hash: '',
        query: {},
        params: {},
        matched: requiresAuth
            ? [{ meta: { requiresAuth: true }, path, name: undefined, components: {}, children: [], props: {}, redirect: undefined }]
            : [],
        meta: requiresAuth ? { requiresAuth: true } : {},
        redirectedFrom: undefined
    } as unknown as RouteLocationNormalized;
}

describe('authGuard', () => {
    beforeEach(() => {
        createTestPinia();
    });

    it('redirige vers login si non authentifié', async () => {
        const auth = useAuthStore();
        const next = vi.fn();
        await authGuard(route('/app/comptes'), route('/'), next);
        expect(next).toHaveBeenCalledWith('/auth');
        expect(auth.returnUrl).toBe('/app/comptes');
    });

    it('redirige vers login si fetchMe renvoie null', async () => {
        const auth = useAuthStore();
        auth.refreshToken = 'refresh-1';
        auth.bootstrapSession = vi.fn().mockResolvedValue(undefined);
        auth.fetchMe = vi.fn().mockResolvedValue(null);
        auth.forceReLogin = vi.fn().mockResolvedValue(undefined);

        const next = vi.fn();
        await authGuard(route('/app/settings'), route('/'), next);

        expect(auth.fetchMe).toHaveBeenCalled();
        expect(auth.forceReLogin).toHaveBeenCalled();
        expect(auth.returnUrl).toBe('/app/settings');
        expect(next).toHaveBeenCalledWith(false);
    });

    it('laisse passer si user déjà chargé', async () => {
        const auth = useAuthStore();
        auth.refreshToken = 'refresh-1';
        auth.bootstrapSession = vi.fn().mockResolvedValue(undefined);
        auth.user = {
            userPublicId: 'ABC1234',
            email: 'a@b.c',
            username: 'alice',
            firstName: null,
            name: null,
            emailVerified: true,
            twoFactorEnabled: false,
            pendingEmail: null,
            phone: null,
            birthDate: null,
            street: null,
            streetNumber: null,
            countryId: null,
            profilePicture: null
        };
        auth.fetchMe = vi.fn();

        const next = vi.fn();
        await authGuard(route('/app'), route('/'), next);

        expect(auth.fetchMe).not.toHaveBeenCalled();
        expect(next).toHaveBeenCalledWith();
    });

    it('ne détruit pas la session si /me est injoignable : page de maintenance', async () => {
        const auth = useAuthStore();
        auth.refreshToken = 'refresh-1';
        auth.bootstrapSession = vi.fn().mockResolvedValue(undefined);
        auth.fetchMe = vi.fn().mockRejectedValue(Object.assign(new Error('Bad Gateway'), { status: 502 }));
        auth.forceReLogin = vi.fn().mockResolvedValue(undefined);

        const next = vi.fn();
        await authGuard(route('/app/settings'), route('/'), next);

        expect(auth.forceReLogin).not.toHaveBeenCalled();
        expect(auth.returnUrl).toBe('/app/settings');
        expect(next).toHaveBeenCalledWith('/auth/maintenance');
    });
});
