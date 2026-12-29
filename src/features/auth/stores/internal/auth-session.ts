import { computed, ref } from 'vue';
import { authApi } from '@/features/auth/api';
import type { AuthTokens, Me } from '@/features/auth/types';
import {
    clearLegacyPendingPassword,
    clearStoredRefreshToken,
    clearStoredTokens,
    isAccessExpired,
    readAccessToken,
    readExpiresAt,
    readPendingEmail,
    readRefreshToken,
    writePendingEmail,
    writeTokens
} from '@/features/auth/session-storage';
import { useUserSettingsStore } from '@/features/user-settings';
import { useStepUpStore } from '@/features/auth/stores/step-up-store';
import { useNotificationsStore } from '@/features/notifications/stores/notifications-store';
import { stopNotificationsHub } from '@/features/notifications/hub';
import { useFriendsStore } from '@/features/friends/stores/friends-store';
import { useFamilyStore } from '@/features/family/stores/family-store';
import { useProjectionsStore } from '@/features/projections/stores/projections-store';
import { resetCalendarPreferences } from '@/features/calendar/composables/useCalendarPreferences';
import { resetFlowScope } from '@/features/dashboard/flow-scope';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { usePaymentMethodsStore } from '@/features/payment-methods/stores/payment-methods-store';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import { useTagsStore } from '@/features/tags/stores/tags-store';
import { useImportsStore } from '@/features/imports/stores/imports-store';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import { useBudgetsStore } from '@/features/budgets/stores/budgets-store';
import { useSavingsGoalsStore } from '@/features/savings-goals/stores/savings-goals-store';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import { useLegacyContactsStore } from '@/features/legacy/stores/legacy-contacts-store';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import { useRecurringSuggestionsStore } from '@/features/recurring-payments/stores/recurring-suggestions-store';
import { useFilesStore } from '@/features/files/stores/files-store';
import { useFileContentIndexStore } from '@/features/files/content-index/content-index-store';
import { useSubscriptionStore } from '@/features/subscription/stores/subscription-store';
import { useAssetsStore } from '@/features/assets/stores/assets-store';
import { useRealEstateStore } from '@/features/real-estate/stores/real-estate-store';
import { useInvestmentsStore } from '@/features/investments/stores/investments-store';
import { useInstrumentsStore } from '@/features/investments/stores/instruments-store';
import { useLiabilitiesStore } from '@/features/liabilities/stores/liabilities-store';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';
import { usePersonalLoansStore } from '@/features/personal-loans/stores/personal-loans-store';
import { useSharedDebtsStore } from '@/features/shared-debts/stores/shared-debts-store';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import { useNetWorthStore } from '@/features/net-worth/stores/net-worth-store';
import { useSidebarNavStore } from '@/layouts/full/vertical-sidebar/sidebar-nav-store';
import { isIdleSessionError } from '@/features/auth/idle-session';
import { createTokenBroadcast } from '@/features/auth/token-broadcast';
import { clearCsrfToken, rememberCsrfToken } from '@/features/auth/csrf';
import { isAuthCookieMode } from '@/utils/helpers/axios-helpers';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { clearDemoSession, isDemoSession, markDemoSession } from '@/features/demo/session';
import { demoMe } from '@/features/demo/user';

export const APP_HOME_ROUTE = '/app';
export const AUTH_ROUTE = '/auth';
export const AUTH_LOGIN_HREF = `${AUTH_ROUTE}?tab=login`;
export const AUTH_REGISTER_HREF = `${AUTH_ROUTE}?tab=register`;

/** Panne réseau ou 5xx : l'échec ne dit rien de la validité de la session. */
export function isTransientAuthError(e: unknown): boolean {
    const status =
        e && typeof e === 'object' && 'status' in e && typeof (e as { status: unknown }).status === 'number'
            ? (e as { status: number }).status
            : 0;
    return status === 0 || status >= 500;
}

/** Mot de passe post-inscription — mémoire seule (jamais sessionStorage). */
let pendingPasswordMemory: string | null = null;

/**
 * État session + tokens (refresh, bootstrap, ensure/require).
 * @returns L’état et les helpers de session.
 */
export function createAuthSession() {
    clearLegacyPendingPassword();

    const cookieMode = isAuthCookieMode();
    if (cookieMode) {
        clearStoredRefreshToken();
        // Access mémoire seule : purger un éventuel access legacy en sessionStorage.
        clearStoredTokens();
    }

    const accessToken = ref<string | null>(cookieMode ? null : readAccessToken());
    const refreshToken = ref<string | null>(cookieMode ? null : readRefreshToken());
    const expiresAt = ref<string | null>(cookieMode ? null : readExpiresAt());
    const twoFactorToken = ref<string | null>(null);
    /** E-mail en attente de confirmation après inscription. */
    const pendingEmail = ref<string | null>(readPendingEmail());
    /** Mot de passe temporaire pour login auto après confirm-email (mémoire seule). */
    const pendingPassword = ref<string | null>(pendingPasswordMemory);
    const user = ref<Me | null>(null);
    const returnUrl = ref<string | null>(null);
    /**
     * Compte qui était connecté quand `returnUrl` a été conservé par un re-login forcé (inactivité, 401).
     * `null` = lien demandé sans session (guard) : valable pour le compte qui se connecte.
     */
    const returnUrlOwner = ref<string | null>(null);

    /** Mutex partagé store ↔ fetchWrapper — un seul refresh à la fois. */
    let refreshInFlight: Promise<boolean> | null = null;
    /** Bootstrap cookie : un seul essai refresh silencieux au chargement. */
    let bootstrapInFlight: Promise<void> | null = null;
    let bootstrapDone = false;
    /**
     * Cookie-mode : session établie (cookies HttpOnly posés), même si l’access
     * n’est plus renvoyé dans le JSON (`ReturnAccessTokenInBody=false`).
     */
    const cookieSessionActive = ref(false);

    /** Notice idle en attente si le refresh a échoué pour inactivité (lue par `forceReLogin`). */
    const pendingIdleLogoutNotice = { value: false };
    /**
     * Dernier refresh en échec « transient » (réseau / 5xx) : la session locale est gardée, le
     * bootstrap peut retenter et les appelants ne doivent pas forcer une reconnexion.
     */
    const lastRefreshTransient = ref(false);
    /** Change à chaque `clearSession` : un refresh parti avant ne doit plus rien écrire. */
    let sessionEpoch = 0;

    /**
     * Mode Bearer : un onglet dupliqué partage la chaîne de refresh. Celui qui rafraîchit annonce ses nouveaux
     * jetons, l'autre les adopte au lieu de présenter un jeton déjà roté (V1.5).
     */
    const tokenBroadcast = cookieMode
        ? null
        : createTokenBroadcast((tokens) => {
              if (!refreshToken.value || !tokens.refreshToken || tokens.refreshToken === refreshToken.value) return;
              setTokens(tokens);
          });

    /** Cookie-mode : cookies HttpOnly ; Bearer : access/refresh en mémoire + sessionStorage. */
    const isAuthenticated = computed(() => (cookieMode ? cookieSessionActive.value : !!accessToken.value || !!refreshToken.value));

    const displayName = computed(() => {
        if (!user.value) return '';
        const parts = [user.value.firstName, user.value.name].filter(Boolean);
        if (parts.length) return parts.join(' ');
        return user.value.username || user.value.email || '';
    });

    const hasVerifiedEmail = computed(() => !!user.value?.email && user.value.emailVerified);

    /**
     * Persiste l’e-mail en attente de confirmation.
     * @param email E-mail, ou `null` pour effacer.
     */
    function setPendingEmail(email: string | null) {
        pendingEmail.value = email;
        writePendingEmail(email);
    }

    /**
     * Stocke le mot de passe temporaire (mémoire seule).
     * @param password Mot de passe, ou `null` pour effacer.
     */
    function setPendingPassword(password: string | null) {
        pendingPasswordMemory = password;
        pendingPassword.value = password;
    }

    /** Efface e-mail et mot de passe post-inscription. */
    function clearPendingRegistration() {
        setPendingEmail(null);
        setPendingPassword(null);
    }

    /**
     * Applique les tokens reçus (cookie-mode ou Bearer sessionStorage).
     * @param tokens Jetons d’authentification.
     */
    function setTokens(tokens: AuthTokens) {
        const access = tokens.accessToken?.trim() ? tokens.accessToken.trim() : null;
        accessToken.value = access;
        expiresAt.value = tokens.expiresAt || null;
        if (cookieMode) {
            rememberCsrfToken(tokens.csrfToken);
            refreshToken.value = null;
            cookieSessionActive.value = true;
            writeTokens(access ?? '', null, tokens.expiresAt || null, {
                persistRefresh: false,
                persistAccess: false
            });
        } else {
            refreshToken.value = tokens.refreshToken ?? null;
            writeTokens(tokens.accessToken, tokens.refreshToken ?? null, tokens.expiresAt || null, {
                persistRefresh: true,
                persistAccess: true
            });
        }
    }

    /** Vide la session locale et reset les stores liés. */
    function clearSession() {
        sessionEpoch += 1;
        refreshInFlight = null;
        lastRefreshTransient.value = false;
        accessToken.value = null;
        refreshToken.value = null;
        expiresAt.value = null;
        twoFactorToken.value = null;
        cookieSessionActive.value = false;
        clearPendingRegistration();
        user.value = null;
        clearStoredTokens();
        clearCsrfToken();
        bootstrapDone = false;
        bootstrapInFlight = null;
        const wasDemo = isDemoSession();
        clearDemoSession();
        // La base démo n'existe que si la démo a servi : on ne charge le moteur que dans ce cas.
        if (wasDemo) void import('@/features/demo/db').then((m) => m.resetDemoDb());
        useStepUpStore().reset();
        useUserSettingsStore().reset();
        useNotificationsStore().reset();
        useFriendsStore().reset();
        useAccountsStore().reset();
        usePaymentMethodsStore().reset();
        useTransactionsStore().reset();
        useCategoriesStore().reset();
        useTagsStore().reset();
        useImportsStore().reset();
        useTiersStore().reset();
        useRecurringPaymentsStore().reset();
        useRecurringSuggestionsStore().reset();
        useBudgetsStore().reset();
        useSavingsGoalsStore().reset();
        // dossier pour les proches : contenu déchiffré et clé du dossier oubliés avec la session
        useLegacyStore().reset();
        useLegacyContactsStore().reset();
        useFilesStore().reset();
        // texte des documents gardé pour la recherche : effacé à la déconnexion, comme la clé du Coffre (lot 4, D2)
        void useFileContentIndexStore().clear();
        useSubscriptionStore().reset();
        useAssetsStore().reset();
        useRealEstateStore().reset();
        useInvestmentsStore().reset();
        useInstrumentsStore().reset();
        useLiabilitiesStore().reset();
        useContractsStore().reset();
        usePersonalLoansStore().reset();
        useSharedDebtsStore().reset();
        useExchangesStore().reset();
        useNetWorthStore().reset();
        useProjectionsStore().reset();
        useFamilyStore().reset();
        resetFlowScope();
        resetCalendarPreferences();
        useSidebarNavStore().reset();
        useVaultStore().lock();
    }

    /**
     * Rafraîchit la session (mutex partagé).
     * @returns `true` si le refresh a réussi.
     */
    async function refreshSession(): Promise<boolean> {
        if (!cookieMode && !refreshToken.value) return false;
        if (refreshInFlight) return refreshInFlight;

        const epoch = sessionEpoch;
        // Porteur : le `finally` compare l'identité de ce refresh sans TS2454.
        const holder = { promise: undefined as Promise<boolean> | undefined };
        holder.promise = (async () => {
            try {
                const tokens = await authApi.refresh(cookieMode ? null : refreshToken.value);
                // Déconnexion (ou timer d'inactivité) pendant le refresh : ne pas ressusciter la session.
                if (epoch !== sessionEpoch) return false;
                lastRefreshTransient.value = false;
                setTokens(tokens);
                tokenBroadcast?.publish(tokens);
                return true;
            } catch (e: unknown) {
                if (epoch !== sessionEpoch) return false;
                if (isIdleSessionError(e)) {
                    pendingIdleLogoutNotice.value = true;
                }
                lastRefreshTransient.value = isTransientAuthError(e);
                if (!lastRefreshTransient.value) {
                    clearSession();
                }
                return false;
            } finally {
                if (refreshInFlight === holder.promise) refreshInFlight = null;
            }
        })();
        refreshInFlight = holder.promise;

        return holder.promise;
    }

    /**
     * Mode cookie : tente un refresh silencieux (cookie HttpOnly) si pas d’access utilisable.
     * À appeler depuis le guard avant de décider login /app.
     */
    /** Session locale « Sacha », sans jeton persistant et sans appel réseau. */
    function enterDemo() {
        // Passage d'une session réelle à la démo : la connexion SignalR ouverte se reconnecterait avec le jeton
        // « demo » (négociation en 401). On la coupe avant de changer de jeton.
        if (!isDemoSession()) void stopNotificationsHub();
        markDemoSession();
        accessToken.value = 'demo';
        refreshToken.value = null;
        expiresAt.value = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString();
        cookieSessionActive.value = true;
        user.value = demoMe();
        bootstrapDone = true;
    }

    /** Quitte la démo et oublie les données locales. */
    function exitDemo() {
        clearDemoSession();
        clearSession();
    }

    async function bootstrapSession(): Promise<void> {
        if (isDemoSession()) {
            enterDemo();
            return;
        }
        if (!cookieMode) return;
        // Challenge 2FA en cours : ne pas restaurer une ancienne session via refresh cookie.
        if (twoFactorToken.value) return;
        if (bootstrapDone) return;
        if (bootstrapInFlight) return bootstrapInFlight;

        bootstrapInFlight = (async () => {
            try {
                const hasUsableAccess = !!accessToken.value && !isAccessExpired(expiresAt.value);
                if (hasUsableAccess) {
                    cookieSessionActive.value = true;
                    bootstrapDone = true;
                    return;
                }
                if (cookieSessionActive.value && expiresAt.value && !isAccessExpired(expiresAt.value)) {
                    bootstrapDone = true;
                    return;
                }
                await refreshSession();
                // Échec réseau / 5xx : laisser retenter au prochain passage du guard.
                // Échec auth (401) ou succès : ne plus retenter jusqu’au prochain clearSession.
                if (!lastRefreshTransient.value) {
                    bootstrapDone = true;
                }
            } finally {
                bootstrapInFlight = null;
            }
        })();

        return bootstrapInFlight;
    }

    /**
     * Garantit un access token utilisable (refresh si besoin).
     * @returns Le token, ou `null` si non authentifié.
     */
    async function ensureAccessToken(): Promise<string | null> {
        if (isDemoSession()) {
            enterDemo();
            return accessToken.value;
        }
        if (cookieMode) {
            const expired = !!expiresAt.value && isAccessExpired(expiresAt.value);
            const needsRefresh = !cookieSessionActive.value || expired;
            if (needsRefresh) {
                const ok = await refreshSession();
                return ok ? accessToken.value : null;
            }
            return accessToken.value;
        }

        const hasUsableAccess = !!accessToken.value && !isAccessExpired(expiresAt.value);
        if (hasUsableAccess) return accessToken.value;

        if (!refreshToken.value) {
            if (accessToken.value && isAccessExpired(expiresAt.value)) {
                clearSession();
            }
            return null;
        }

        const ok = await refreshSession();
        return ok ? accessToken.value : null;
    }

    /**
     * Garantit une session utilisable.
     * Cookie-mode : peut renvoyer `null` (auth via cookie HttpOnly, pas de Bearer).
     */
    async function requireAccessToken(): Promise<string | null> {
        if (cookieMode) {
            await ensureAccessToken();
            if (!cookieSessionActive.value) {
                throw new Error('Non authentifié.');
            }
            return accessToken.value;
        }
        const token = await ensureAccessToken();
        if (!token) {
            throw new Error('Non authentifié.');
        }
        return token;
    }

    return {
        cookieMode,
        accessToken,
        refreshToken,
        expiresAt,
        twoFactorToken,
        pendingEmail,
        pendingPassword,
        user,
        returnUrl,
        returnUrlOwner,
        cookieSessionActive,
        pendingIdleLogoutNotice,
        lastRefreshTransient,
        isAuthenticated,
        displayName,
        hasVerifiedEmail,
        setPendingEmail,
        setPendingPassword,
        clearPendingRegistration,
        setTokens,
        clearSession,
        enterDemo,
        exitDemo,
        refreshSession,
        bootstrapSession,
        ensureAccessToken,
        requireAccessToken
    };
}

export type AuthSessionState = ReturnType<typeof createAuthSession>;
