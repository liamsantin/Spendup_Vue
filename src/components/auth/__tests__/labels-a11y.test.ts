import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key) })
}));

import AuthPasswordField from '@/components/auth/AuthPasswordField.vue';
import OtpDigitsInput from '@/components/auth/OtpDigitsInput.vue';

const vuetify = createVuetify({ components });

describe('libellés reliés à leur champ', () => {
    it('AuthPasswordField : le <label for> pointe sur l’input', () => {
        const wrapper = mount(AuthPasswordField, {
            attachTo: document.body,
            props: { modelValue: '', label: 'Mot de passe' },
            global: { plugins: [vuetify] }
        });
        const label = wrapper.find('label.auth-field__label');
        const input = document.getElementById(label.attributes('for')!);
        expect(input?.tagName).toBe('INPUT');
        wrapper.unmount();
    });

    it('OtpDigitsInput : groupe nommé, chaque case nommée', () => {
        const wrapper = mount(OtpDigitsInput, { props: { labelledby: 'otp-label' }, global: { plugins: [vuetify] } });
        const group = wrapper.find('[role="group"]');
        expect(group.attributes('aria-labelledby')).toBe('otp-label');
        const inputs = wrapper.findAll('input');
        expect(inputs).toHaveLength(6);
        expect(inputs[0].attributes('aria-label')).toBe('common.otpDigit {"n":1,"total":6}');
    });
});
