import { afterEach, describe, expect, it } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { AxiosHeaders } from 'axios';
import { apiAcceptLanguage, createApiAxios } from '../axios-helpers';

/** Applique les intercepteurs de requête d'une instance, sans envoi. */
async function intercepted(): Promise<InternalAxiosRequestConfig> {
    const instance = createApiAxios();
    let config = { headers: new AxiosHeaders(), method: 'get', url: '/api/x' } as InternalAxiosRequestConfig;
    const handlers = (
        instance.interceptors.request as unknown as {
            handlers: { fulfilled: (c: InternalAxiosRequestConfig) => InternalAxiosRequestConfig }[];
        }
    ).handlers;
    for (const handler of handlers) config = await handler.fulfilled(config);
    return config;
}

describe('Accept-Language des appels à l’API', () => {
    afterEach(() => {
        document.documentElement.lang = '';
    });

    it('suit la langue de l’interface (<html lang>)', async () => {
        document.documentElement.lang = 'de-CH';
        expect(apiAcceptLanguage()).toBe('de-CH');
        expect((await intercepted()).headers.get('Accept-Language')).toBe('de-CH');
    });

    it('vaut fr avant le chargement de l’interface', async () => {
        document.documentElement.lang = '';
        expect((await intercepted()).headers.get('Accept-Language')).toBe('fr');
    });
});
