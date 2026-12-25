import { describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@/utils/helpers/axios-helpers', () => ({
    authAxios: { request },
    shouldSendBearerAuth: () => true
}));

import { authApi } from '@/features/auth/api';

describe('authApi : référence pour le support', () => {
    it('suit le message d’une erreur du serveur, à la connexion aussi', async () => {
        request.mockResolvedValue({
            status: 500,
            data: { success: false, message: 'Une erreur interne est survenue.', result: null, requestId: 'K7QX2M9ABC' },
            statusText: 'Internal Server Error'
        });
        await expect(authApi.me('jeton')).rejects.toMatchObject({
            name: 'ApiError',
            status: 500,
            message: 'Une erreur interne est survenue. Référence pour le support : K7QX2M9ABC'
        });
    });

    it('ne change pas une erreur attendue', async () => {
        request.mockResolvedValue({
            status: 401,
            data: { success: false, message: 'Identifiants invalides.', result: null, requestId: 'K7QX2M9ABC' },
            statusText: 'Unauthorized'
        });
        await expect(authApi.me('jeton')).rejects.toMatchObject({ message: 'Identifiants invalides.' });
    });
});
