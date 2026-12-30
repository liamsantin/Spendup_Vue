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

const PASSWORD_AND_OTP = { requiresPassword: true, requiresOtp: true, requiresGoogleIdToken: false, acceptedMethods: ['password', 'otp'] };

async function openWithOtp() {
    const wrapper = mount(StepUpDialog, { global: { plugins: [createTestPinia()], stubs } });
    const proof = useStepUpStore().prompt(PASSWORD_AND_OTP);
    await nextTick();
    return { wrapper, proof };
}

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

    it('téléphone perdu : le code de récupération remplace les six chiffres et part tel quel', async () => {
        const { wrapper, proof } = await openWithOtp();
        const confirm = wrapper.find('.su-btn--ink');
        await wrapper.find('[type="password"]').setValue('Secret123');
        await wrapper.find('.su-btn--sm').trigger('click');
        expect(wrapper.find('.otp').exists()).toBe(false);
        const recovery = wrapper.find('[autocomplete="one-time-code"]');
        await recovery.setValue('   ');
        expect(confirm.attributes('disabled')).toBeDefined();
        await recovery.setValue(' a1b2-c3d4e5 ');
        expect(confirm.attributes('disabled')).toBeUndefined();
        await recovery.trigger('keyup.enter');
        await expect(proof).resolves.toEqual({ password: 'Secret123', otp: 'a1b2-c3d4e5' });
    });

    it('code de récupération : retour possible aux six chiffres, et saisie effacée à la demande suivante', async () => {
        const { wrapper, proof } = await openWithOtp();
        const toggle = () => wrapper.find('.su-btn--sm').trigger('click');
        await toggle();
        await wrapper.find('[autocomplete="one-time-code"]').setValue('a1b2-c3d4e5');
        await toggle();
        await wrapper.find('[type="password"]').setValue('Secret123');
        expect(wrapper.find('.su-btn--ink').attributes('disabled')).toBeDefined();
        await toggle();
        useStepUpStore().cancel();
        await expect(proof).resolves.toBeNull();

        void useStepUpStore().prompt(PASSWORD_AND_OTP);
        await nextTick();
        expect(wrapper.find('.otp').exists()).toBe(true);
        await toggle();
        expect(wrapper.find<HTMLInputElement>('[autocomplete="one-time-code"]').element.value).toBe('');
        useStepUpStore().cancel();
    });

    it('sans code demandé, le choix n’est pas proposé', async () => {
        const wrapper = mount(StepUpDialog, { global: { plugins: [createTestPinia()], stubs } });
        void useStepUpStore().prompt({ ...PASSWORD_AND_OTP, requiresOtp: false });
        await nextTick();
        expect(wrapper.find('[type="password"]').exists()).toBe(true);
        expect(wrapper.find('.su-btn--sm').exists()).toBe(false);
        useStepUpStore().cancel();
    });
});
