import { beforeEach, describe, expect, it, vi } from 'vitest';

const { ensureAccessToken, refreshSession, accessTokenRef, csrfToken, isAuthCookieMode, withUrl } = vi.hoisted(() => {
    const accessTokenRef = { value: null as string | null };
    return {
        accessTokenRef,
        csrfToken: { value: null as string | null },
        isAuthCookieMode: vi.fn(() => false),
        withUrl: vi.fn(),
        ensureAccessToken: vi.fn(async () => accessTokenRef.value),
        refreshSession: vi.fn(async () => false)
    };
});

vi.mock('@/features/auth', () => ({
    CSRF_HEADER_NAME: 'X-CSRF-Token',
    getCsrfToken: () => csrfToken.value,
    useAuthStore: () => ({
        isAuthenticated: true,
        ensureAccessToken,
        refreshSession,
        get accessToken() {
            return accessTokenRef.value;
        }
    })
}));

vi.mock('@/utils/helpers/axios-helpers', () => ({
    getApiBaseUrl: () => 'http://localhost:5124',
    isAuthCookieMode
}));

vi.mock('@microsoft/signalr', () => {
    class HubConnectionBuilder {
        withUrl(...args: unknown[]) {
            withUrl(...args);
            return this;
        }
        withAutomaticReconnect() {
            return this;
        }
        configureLogging() {
            return this;
        }
        build() {
            return {
                state: 'Disconnected',
                on: vi.fn(),
                off: vi.fn(),
                onreconnected: vi.fn(),
                onreconnecting: vi.fn(),
                onclose: vi.fn(),
                start: vi.fn().mockResolvedValue(undefined),
                stop: vi.fn().mockResolvedValue(undefined)
            };
        }
    }
    return {
        HubConnectionBuilder,
        HubConnectionState: {
            Disconnected: 'Disconnected',
            Connecting: 'Connecting',
            Connected: 'Connected',
            Disconnecting: 'Disconnecting',
            Reconnecting: 'Reconnecting'
        },
        LogLevel: { Information: 1, Warning: 2 }
    };
});

describe('notifications hub access token', () => {
    beforeEach(() => {
        vi.resetModules();
        accessTokenRef.value = null;
        ensureAccessToken.mockReset().mockImplementation(async () => accessTokenRef.value);
        refreshSession.mockReset().mockResolvedValue(false);
        isAuthCookieMode.mockReset().mockReturnValue(false);
        withUrl.mockReset();
    });

    it('en cookies : envoie le jeton CSRF du moment à chaque négociation, jamais de JWT', async () => {
        isAuthCookieMode.mockReturnValue(true);
        csrfToken.value = 'jeton-1';
        const { startNotificationsHub } = await import('../hub');
        await startNotificationsHub();

        const options = withUrl.mock.calls[0]![1] as {
            withCredentials: boolean;
            headers: Record<string, string>;
            accessTokenFactory?: unknown;
        };
        expect(options.withCredentials).toBe(true);
        expect(options.accessTokenFactory).toBeUndefined();
        // SignalR recopie les en-têtes à chaque négociation : le jeton renouvelé doit suivre.
        expect({ ...options.headers }).toEqual({ 'X-CSRF-Token': 'jeton-1' });
        csrfToken.value = 'jeton-2';
        expect({ ...options.headers }).toEqual({ 'X-CSRF-Token': 'jeton-2' });
    });

    it('échoue clairement sans JWT mémoire', async () => {
        const { startNotificationsHub, HUB_ACCESS_TOKEN_REQUIRED } = await import('../hub');
        await expect(startNotificationsHub()).rejects.toThrow(HUB_ACCESS_TOKEN_REQUIRED);
    });

    it('utilise le token renvoyé après refresh', async () => {
        ensureAccessToken.mockResolvedValueOnce(null);
        refreshSession.mockResolvedValueOnce(true);
        accessTokenRef.value = 'hub-jwt';
        // Après refresh, ensureAccessToken n’est plus rappelé dans factory — lit auth.accessToken
        const { startNotificationsHub } = await import('../hub');
        await expect(startNotificationsHub()).resolves.toBeUndefined();
        expect(refreshSession).toHaveBeenCalled();
    });
});
