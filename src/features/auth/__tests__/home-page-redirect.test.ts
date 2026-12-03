import { ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ push: vi.fn(), home: vi.fn(), verify2fa: vi.fn() }));

vi.mock('@/router', () => ({ router: { push: mocks.push } }));
vi.mock('@/features/auth/api', () => ({ authApi: { verify2fa: mocks.verify2fa } }));
vi.mock('@/features/vault/stores/vault-store', () => ({
    useVaultStore: () => ({ unlockWithPassword: vi.fn(), startBackgroundMigration: vi.fn() })
}));
vi.mock('@/features/user-settings/home-page', () => ({ resolveHomePagePath: mocks.home }));

import { createAuthActions } from '@/features/auth/stores/internal/auth-actions';

function setup(returnTo: string | null, owner: string | null = null) {
    const session = {
        cookieMode: true,
        twoFactorToken: ref<string | null>('challenge'),
        returnUrl: ref(returnTo),
        returnUrlOwner: ref(owner),
        user: ref({ userPublicId: 'ME' }),
        setTokens: vi.fn()
    };
    return createAuthActions(session as never, { fetchMe: vi.fn(), goToLogin: vi.fn(), forceReLogin: vi.fn() });
}

describe('redirection après connexion (`homePage`)', () => {
    beforeEach(() => {
        mocks.verify2fa.mockResolvedValue({ accessToken: 'a', refreshToken: 'r' });
        mocks.home.mockResolvedValue('/app/calendrier');
    });

    it('sans lien de retour : la page d’accueil des réglages', async () => {
        await setup(null).verifyTwoFactor('123456');
        expect(mocks.push).toHaveBeenCalledWith('/app/calendrier');
    });

    it('avec un lien de retour du même compte : il l’emporte', async () => {
        await setup('/app/finances/comptes', 'ME').verifyTwoFactor('123456');
        expect(mocks.push).toHaveBeenCalledWith('/app/finances/comptes');
    });

    it('lien d’un autre compte : ignoré', async () => {
        await setup('/app/finances/comptes', 'AUTRE').verifyTwoFactor('123456');
        expect(mocks.push).toHaveBeenCalledWith('/app/calendrier');
    });
});
