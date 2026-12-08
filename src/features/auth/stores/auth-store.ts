import { defineStore } from 'pinia';
import {
    APP_HOME_ROUTE,
    AUTH_ROUTE,
    AUTH_LOGIN_HREF,
    AUTH_REGISTER_HREF,
    createAuthSession,
    createAuthLogout,
    createAuthProfile,
    createAuthActions
} from '@/features/auth/stores/internal';

export { APP_HOME_ROUTE, AUTH_ROUTE, AUTH_LOGIN_HREF, AUTH_REGISTER_HREF };

/**
 * Façade Pinia du store auth : session, logout, profil et actions (login / 2FA / devices).
 */
export const useAuthStore = defineStore('auth', () => {
    const session = createAuthSession();
    const logout = createAuthLogout(session);
    const profile = createAuthProfile(session, {
        forceReLogin: logout.forceReLogin
    });
    const actions = createAuthActions(session, {
        fetchMe: profile.fetchMe,
        goToLogin: logout.goToLogin,
        forceReLogin: logout.forceReLogin
    });

    return {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        expiresAt: session.expiresAt,
        twoFactorToken: session.twoFactorToken,
        pendingEmail: session.pendingEmail,
        pendingPassword: session.pendingPassword,
        user: session.user,
        returnUrl: session.returnUrl,
        isAuthenticated: session.isAuthenticated,
        displayName: session.displayName,
        hasVerifiedEmail: session.hasVerifiedEmail,
        setPendingEmail: session.setPendingEmail,
        setPendingPassword: session.setPendingPassword,
        clearPendingRegistration: session.clearPendingRegistration,
        setTokens: session.setTokens,
        clearSession: session.clearSession,
        enterDemo: session.enterDemo,
        exitDemo: session.exitDemo,
        applySession: actions.applySession,
        navigateAfterLogin: actions.navigateAfterLogin,
        login: actions.login,
        loginWithGoogle: actions.loginWithGoogle,
        loginWithInfomaniak: actions.loginWithInfomaniak,
        register: actions.register,
        confirmEmail: actions.confirmEmail,
        retryPendingLogin: actions.retryPendingLogin,
        resendVerification: actions.resendVerification,
        forgotPassword: actions.forgotPassword,
        resetPassword: actions.resetPassword,
        confirmEmailChange: actions.confirmEmailChange,
        verifyTwoFactor: actions.verifyTwoFactor,
        setupTwoFactor: actions.setupTwoFactor,
        enableTwoFactor: actions.enableTwoFactor,
        disableTwoFactor: actions.disableTwoFactor,
        getSupportCodeStatus: actions.getSupportCodeStatus,
        generateSupportCode: actions.generateSupportCode,
        getAccessLog: actions.getAccessLog,
        getTransparency: actions.getTransparency,
        listDevices: actions.listDevices,
        revokeDevice: actions.revokeDevice,
        setDeviceTrust: actions.setDeviceTrust,
        revokeAllDevices: actions.revokeAllDevices,
        refreshSession: session.refreshSession,
        lastRefreshTransient: session.lastRefreshTransient,
        bootstrapSession: session.bootstrapSession,
        fetchMe: profile.fetchMe,
        updateProfile: profile.updateProfile,
        setCatalogAvatar: profile.setCatalogAvatar,
        uploadAvatar: profile.uploadAvatar,
        deleteAvatar: profile.deleteAvatar,
        fetchAvatarBlob: profile.fetchAvatarBlob,
        setUsername: profile.setUsername,
        changeEmail: profile.changeEmail,
        changePassword: profile.changePassword,
        unlinkGoogle: profile.unlinkGoogle,
        unlinkInfomaniak: profile.unlinkInfomaniak,
        deleteAccount: profile.deleteAccount,
        exportAccount: profile.exportAccount,
        ensureAccessToken: session.ensureAccessToken,
        requireAccessToken: session.requireAccessToken,
        logout: logout.logout,
        consumeLoginNotice: logout.consumeLoginNotice,
        goToLogin: logout.goToLogin,
        forceReLogin: logout.forceReLogin
    };
});
