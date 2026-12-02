import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key })
}));
vi.mock('@/utils/helpers/platform-helpers', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/utils/helpers/platform-helpers')>()),
    isTauri: () => false
}));

import GoogleSignInButton from '@/components/auth/GoogleSignInButton.vue';

const vuetify = createVuetify({ components });

/** Roadmap Conformité, P5 : aucun appel à accounts.google.com avant le clic du visiteur. */
describe('GoogleSignInButton (web)', () => {
    beforeEach(() => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client-id');
        document.getElementById('google-gis')?.remove();
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        document.getElementById('google-gis')?.remove();
    });

    it('ne charge pas le script Google au montage', () => {
        const wrapper = mount(GoogleSignInButton, { global: { plugins: [vuetify] } });
        expect(document.getElementById('google-gis')).toBeNull();
        expect(wrapper.find('button.auth-submit').text()).toContain('auth.google.signIn');
        wrapper.unmount();
    });

    it('charge le script Google au clic seulement', async () => {
        const wrapper = mount(GoogleSignInButton, { global: { plugins: [vuetify] } });
        await wrapper.find('button.auth-submit').trigger('click');
        await flushPromises();
        const script = document.getElementById('google-gis') as HTMLScriptElement | null;
        expect(script?.src).toBe('https://accounts.google.com/gsi/client');
        wrapper.unmount();
    });
});
