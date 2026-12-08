import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/features/auth/api';
import { getStepUpChallenge, STEP_UP_REQUIRED_CODE } from '@/features/auth/step-up';
import {
    buildInfomaniakAuthorizeUrl,
    cancelInfomaniakOAuth,
    INFOMANIAK_CALLBACK_PATH,
    INFOMANIAK_MESSAGE_TYPE,
    infomaniakErrorKey,
    infomaniakRedirectUri,
    isInfomaniakOAuthInProgress,
    relayInfomaniakCallback,
    requestInfomaniakCode
} from '@/features/auth/infomaniak-oauth';

type FakePopup = { location: { href: string }; close: ReturnType<typeof vi.fn> };

let popup: FakePopup | null;

/** Attend que la fenêtre ait reçu l'adresse d'autorisation (défi PKCE calculé), puis lit ses paramètres. */
async function authorizeParams(): Promise<URLSearchParams> {
    await vi.waitFor(() => expect(popup?.location.href).toContain('https://login.infomaniak.com/authorize'));
    return new URL(popup!.location.href).searchParams;
}

function sendCallback(data: Record<string, unknown>) {
    window.dispatchEvent(new MessageEvent('message', { data: { type: INFOMANIAK_MESSAGE_TYPE, ...data }, origin: window.location.origin }));
}

describe('connexion Infomaniak (fenêtre et PKCE)', () => {
    beforeEach(() => {
        popup = { location: { href: '' }, close: vi.fn() };
        vi.spyOn(window, 'open').mockImplementation(() => popup as unknown as Window);
        vi.stubEnv('VITE_INFOMANIAK_CLIENT_ID', 'client-123');
    });

    afterEach(() => {
        cancelInfomaniakOAuth();
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
    });

    it('construit la demande d’autorisation : code, PKCE S256, nonce, portées OpenID', () => {
        const url = new URL(
            buildInfomaniakAuthorizeUrl({ clientId: 'c', redirectUri: 'https://app.test/cb', state: 's', nonce: 'n', codeChallenge: 'x' })
        );
        expect(url.origin + url.pathname).toBe('https://login.infomaniak.com/authorize');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            response_type: 'code',
            client_id: 'c',
            redirect_uri: 'https://app.test/cb',
            scope: 'openid email profile',
            state: 's',
            nonce: 'n',
            code_challenge: 'x',
            code_challenge_method: 'S256'
        });
        expect(infomaniakRedirectUri()).toBe(`${window.location.origin}${INFOMANIAK_CALLBACK_PATH}`);
    });

    it('rend le code reçu pour le bon state, avec vérificateur, adresse et nonce', async () => {
        const result = requestInfomaniakCode();
        const params = await authorizeParams();
        expect(params.get('client_id')).toBe('client-123');

        sendCallback({ state: 'autre', code: 'piege', error: null });
        sendCallback({ state: params.get('state'), code: 'le-code', error: null });

        const proof = await result;
        expect(proof.code).toBe('le-code');
        expect(proof.nonce).toBe(params.get('nonce'));
        expect(proof.redirectUri).toBe(params.get('redirect_uri'));
        expect(proof.codeVerifier.length).toBeGreaterThanOrEqual(43);
        expect(isInfomaniakOAuthInProgress()).toBe(false);
    });

    it('ignore un message d’une autre origine', async () => {
        const result = requestInfomaniakCode();
        const params = await authorizeParams();
        window.dispatchEvent(
            new MessageEvent('message', {
                data: { type: INFOMANIAK_MESSAGE_TYPE, state: params.get('state'), code: 'x', error: null },
                origin: 'https://evil.test'
            })
        );
        expect(isInfomaniakOAuthInProgress()).toBe(true);
        cancelInfomaniakOAuth();
        await expect(result).rejects.toMatchObject({ code: 'INFOMANIAK_CANCELLED' });
    });

    it('refus chez Infomaniak : annulation silencieuse ; autre erreur : message', async () => {
        const denied = requestInfomaniakCode();
        sendCallback({ state: (await authorizeParams()).get('state'), code: null, error: 'access_denied' });
        const deniedError = await denied.catch((e: unknown) => e);
        expect(infomaniakErrorKey(deniedError)).toBeNull();

        popup = { location: { href: '' }, close: vi.fn() };
        const failed = requestInfomaniakCode();
        sendCallback({ state: (await authorizeParams()).get('state'), code: null, error: 'server_error' });
        expect(infomaniakErrorKey(await failed.catch((e: unknown) => e))).toBe('auth.infomaniak.failed');
    });

    it('fenêtre bloquée, ou une connexion déjà en cours : refus immédiat', async () => {
        const first = requestInfomaniakCode();
        await expect(requestInfomaniakCode()).rejects.toMatchObject({ code: 'INFOMANIAK_IN_PROGRESS' });
        cancelInfomaniakOAuth();
        await first.catch(() => undefined);

        vi.spyOn(window, 'open').mockReturnValue(null);
        const blocked = await requestInfomaniakCode().catch((e: unknown) => e);
        expect(infomaniakErrorKey(blocked)).toBe('auth.infomaniak.popupBlocked');
    });

    it('la page de retour relaie code, state et erreur à la page parente', () => {
        const opener = { postMessage: vi.fn() };
        Object.defineProperty(window, 'opener', { value: opener, configurable: true });

        const message = relayInfomaniakCallback('?code=abc&state=xyz');

        expect(message).toEqual({ type: INFOMANIAK_MESSAGE_TYPE, state: 'xyz', code: 'abc', error: null });
        expect(opener.postMessage).toHaveBeenCalledWith(message, window.location.origin);
        Object.defineProperty(window, 'opener', { value: null, configurable: true });
    });

    it('lit requiresInfomaniak dans le défi de confirmation', () => {
        const error = new ApiError('Preuve requise', 403, STEP_UP_REQUIRED_CODE, {
            requiresPassword: false,
            requiresOtp: false,
            requiresGoogleIdToken: false,
            requiresInfomaniak: true,
            acceptedMethods: ['infomaniak']
        });
        expect(getStepUpChallenge(error)?.requiresInfomaniak).toBe(true);
    });
});
