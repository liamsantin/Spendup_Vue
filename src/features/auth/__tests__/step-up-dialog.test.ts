import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createTestPinia } from '@/test/pinia';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));

import StepUpDialog from '@/features/auth/components/StepUpDialog.vue';
import { useStepUpStore } from '@/features/auth/stores/step-up-store';

const stubs = {
    AppModalBase: { template: '<div><slot /><slot name="footer" :close="() => {}" /></div>' },
    AppAlert: true,
    AppLabel: true,
    GoogleSignInButton: true,
    InfomaniakSignInButton: true,
    AppTextField: {
        props: ['modelValue'],
        emits: ['update:modelValue'],
        template: '<input class="password" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
    },
    OtpDigitsInput: {
        props: ['modelValue'],
        emits: ['update:modelValue'],
        template: '<input class="otp" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
    }
};

describe('StepUpDialog', () => {
    it('mot de passe et code exigés ensemble : les deux sont affichés, obligatoires et envoyés', async () => {
        const pinia = createTestPinia();
        const wrapper = mount(StepUpDialog, { global: { plugins: [pinia], stubs } });
        const proof = useStepUpStore().prompt({
            requiresPassword: true,
            requiresOtp: true,
            requiresGoogleIdToken: false,
            acceptedMethods: ['password', 'otp']
        });
        await nextTick();
        const confirm = wrapper.find('.su-btn--ink');
        await wrapper.find('.password').setValue('Secret123');
        expect(confirm.attributes('disabled')).toBeDefined();
        await wrapper.find('.otp').setValue('123456');
        expect(confirm.attributes('disabled')).toBeUndefined();
        await confirm.trigger('click');
        await expect(proof).resolves.toEqual({ password: 'Secret123', otp: '123456' });
    });
});
