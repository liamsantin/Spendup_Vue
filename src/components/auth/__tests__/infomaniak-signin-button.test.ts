import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';

const platform = vi.hoisted(() => ({ tauri: false }));

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key })
}));
vi.mock('@/utils/helpers/platform-helpers', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/utils/helpers/platform-helpers')>()),
    isTauri: () => platform.tauri
}));

import InfomaniakSignInButton from '@/components/auth/InfomaniakSignInButton.vue';
import { cancelInfomaniakOAuth } from '@/features/auth/infomaniak-oauth';

const vuetify = createVuetify({ components });

describe('InfomaniakSignInButton', () => {
    beforeEach(() => {
        platform.tauri = false;
        vi.stubEnv('VITE_INFOMANIAK_CLIENT_ID', 'client-123');
    });

    afterEach(() => {
        cancelInfomaniakOAuth();
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
    });

    it('n’ouvre rien au montage, ouvre la fenêtre au clic', async () => {
        const open = vi.spyOn(window, 'open').mockReturnValue({ location: { href: '' }, close: vi.fn() } as unknown as Window);
        const wrapper = mount(InfomaniakSignInButton, { global: { plugins: [vuetify] } });
        expect(open).not.toHaveBeenCalled();
        expect(wrapper.find('[data-testid="infomaniak-signin"]').text()).toContain('auth.infomaniak.signIn');

        await wrapper.find('[data-testid="infomaniak-signin"]').trigger('click');
        expect(open).toHaveBeenCalledOnce();
        expect(wrapper.text()).toContain('auth.infomaniak.waiting');
        wrapper.unmount();
    });

    it('fenêtre bloquée : message', async () => {
        vi.spyOn(window, 'open').mockReturnValue(null);
        const wrapper = mount(InfomaniakSignInButton, { global: { plugins: [vuetify] } });
        await wrapper.find('[data-testid="infomaniak-signin"]').trigger('click');
        await flushPromises();
        expect(wrapper.text()).toContain('auth.infomaniak.popupBlocked');
        wrapper.unmount();
    });

    it('masqué sans identifiant configuré, et dans l’app de bureau', () => {
        vi.stubEnv('VITE_INFOMANIAK_CLIENT_ID', '');
        const unconfigured = mount(InfomaniakSignInButton, { global: { plugins: [vuetify] } });
        expect(unconfigured.find('[data-testid="infomaniak-signin"]').exists()).toBe(false);
        unconfigured.unmount();

        vi.stubEnv('VITE_INFOMANIAK_CLIENT_ID', 'client-123');
        platform.tauri = true;
        const desktop = mount(InfomaniakSignInButton, { props: { showUnavailable: true }, global: { plugins: [vuetify] } });
        expect(desktop.find('[data-testid="infomaniak-signin"]').exists()).toBe(false);
        expect(desktop.text()).toContain('auth.infomaniak.unavailable');
        desktop.unmount();
    });
});
