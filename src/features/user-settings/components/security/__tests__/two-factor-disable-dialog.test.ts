import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';

const { disableTwoFactor } = vi.hoisted(() => ({ disableTwoFactor: vi.fn() }));

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));
vi.mock('@/features/auth', () => ({ useAuthStore: () => ({ disableTwoFactor }) }));

import OtpDigitsInput from '@/components/auth/OtpDigitsInput.vue';
import { ApiError } from '@/features/auth/api';
import { useStepUpStore } from '@/features/auth/stores/step-up-store';
import TwoFactorDisableDialog from '@/features/user-settings/components/security/TwoFactorDisableDialog.vue';

const RECOVERY_CODE = 'a1b2-c3d4e5';

const stubs = {
    AppModalBase: { template: '<div><slot /><slot name="footer" :close="() => {}" /></div>' },
    AppAlert: { template: '<div class="alert"><slot /></div>' },
    OtpDigitsInput: {
        props: ['modelValue'],
        emits: ['update:modelValue', 'complete'],
        template: '<input class="otp" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
    },
    AppTextField: {
        props: ['modelValue'],
        emits: ['update:modelValue'],
        template: '<input class="recovery" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
    }
};

/** Refus de l'API : preuve d'identité à fournir en plus. */
function stepUpRequired(requiresOtp: boolean) {
    return new ApiError('Preuve requise.', 403, 'STEP_UP_REQUIRED', {
        requiresPassword: true,
        requiresOtp,
        requiresGoogleIdToken: false,
        acceptedMethods: ['password']
    });
}

async function openDialog() {
    const wrapper = mount(TwoFactorDisableDialog, {
        props: { modelValue: false },
        global: { plugins: [createTestPinia()], stubs }
    });
    await wrapper.setProps({ modelValue: true });
    return {
        wrapper,
        toggle: () => wrapper.find('.su-btn--sm').trigger('click'),
        confirm: async () => {
            await wrapper.find('.su-btn--danger').trigger('click');
            await flushPromises();
        }
    };
}

describe('TwoFactorDisableDialog', () => {
    beforeEach(() => {
        disableTwoFactor.mockReset().mockResolvedValue(undefined);
    });

    it('code à 6 chiffres : la 2FA est coupée dès la dernière case', async () => {
        const { wrapper } = await openDialog();
        wrapper.getComponent(OtpDigitsInput).vm.$emit('complete', '123456');
        await flushPromises();
        expect(disableTwoFactor).toHaveBeenCalledExactlyOnceWith('123456', undefined);
        expect(wrapper.emitted('update:modelValue')).toEqual([[false]]);
        expect(wrapper.emitted('disabled')).toHaveLength(1);
    });

    it('code de récupération : envoyé tel quel, sans les espaces autour', async () => {
        const { wrapper, toggle, confirm } = await openDialog();
        expect(wrapper.find('.recovery').exists()).toBe(false);
        await toggle();
        expect(wrapper.find('.otp').exists()).toBe(false);
        await wrapper.find('.recovery').setValue(` ${RECOVERY_CODE} `);
        await confirm();
        expect(disableTwoFactor).toHaveBeenCalledExactlyOnceWith(RECOVERY_CODE, undefined);
        expect(wrapper.emitted('disabled')).toHaveLength(1);
    });

    it('champ de récupération : libellé relié et envoi avec Entrée', async () => {
        const { wrapper, toggle } = await openDialog();
        await toggle();
        const field = wrapper.find('.recovery');
        expect(wrapper.find('label').attributes('for')).toBe(field.attributes('id'));
        await field.setValue(RECOVERY_CODE);
        await field.trigger('keyup.enter');
        await flushPromises();
        expect(disableTwoFactor).toHaveBeenCalledOnce();
    });

    it('code vide ou incomplet : message adapté, rien n’est envoyé', async () => {
        const { wrapper, toggle, confirm } = await openDialog();
        await wrapper.find('.otp').setValue('123');
        await confirm();
        expect(wrapper.find('.alert').text()).toBe('security.disableDialog.errors.invalidCode');
        await toggle();
        expect(wrapper.find('.alert').exists()).toBe(false);
        await wrapper.find('.recovery').setValue('   ');
        await confirm();
        expect(wrapper.find('.alert').text()).toBe('security.disableDialog.errors.missingRecoveryCode');
        expect(disableTwoFactor).not.toHaveBeenCalled();
    });

    it('code de récupération refusé par l’API : message affiché, la modale reste ouverte', async () => {
        disableTwoFactor.mockRejectedValue(new ApiError('Code de vérification invalide.', 401));
        const { wrapper, toggle, confirm } = await openDialog();
        await toggle();
        await wrapper.find('.recovery').setValue('0000-000000');
        await confirm();
        expect(wrapper.find('.alert').text()).toBe('Code de vérification invalide.');
        expect(wrapper.emitted('disabled')).toBeUndefined();
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it.each([false, true])(
        'confirmation d’identité (code redemandé : %s) : le code de récupération sert aussi de preuve',
        async (requiresOtp) => {
            disableTwoFactor.mockRejectedValueOnce(stepUpRequired(requiresOtp));
            const { wrapper, toggle, confirm } = await openDialog();
            await toggle();
            await wrapper.find('.recovery').setValue(RECOVERY_CODE);
            await confirm();
            const stepUp = useStepUpStore();
            expect(stepUp.details).toMatchObject({ requiresPassword: true, requiresOtp: false });
            stepUp.confirm({ password: 'Secret123' });
            await flushPromises();
            expect(disableTwoFactor).toHaveBeenLastCalledWith(RECOVERY_CODE, {
                password: 'Secret123',
                ...(requiresOtp ? { otp: RECOVERY_CODE } : {})
            });
            expect(wrapper.emitted('disabled')).toHaveLength(1);
        }
    );

    it('réouverture : retour au code à 6 chiffres, saisies effacées', async () => {
        const { wrapper, toggle } = await openDialog();
        await toggle();
        await wrapper.find('.recovery').setValue(RECOVERY_CODE);
        await wrapper.setProps({ modelValue: false });
        await wrapper.setProps({ modelValue: true });
        expect(wrapper.find<HTMLInputElement>('.otp').element.value).toBe('');
        await toggle();
        expect(wrapper.find<HTMLInputElement>('.recovery').element.value).toBe('');
    });
});
