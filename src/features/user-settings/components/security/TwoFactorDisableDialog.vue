<script setup lang="ts">
import { computed, ref, watch, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/features/auth';
import { withStepUpRetry } from '@/features/auth/step-up';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import OtpDigitsInput from '@/components/auth/OtpDigitsInput.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{
    modelValue: boolean;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    disabled: [];
}>();

const auth = useAuthStore();
const { t } = useI18n();
const fieldId = useId();

const digitsCode = ref('');
const recoveryCode = ref('');
const useRecovery = ref(false);
const loading = ref(false);
const error = ref<string | null>(null);

const code = computed(() => (useRecovery.value ? recoveryCode.value.trim() : digitsCode.value));

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

watch(
    () => props.modelValue,
    (isOpen) => {
        if (isOpen) {
            digitsCode.value = '';
            recoveryCode.value = '';
            useRecovery.value = false;
            error.value = null;
            loading.value = false;
        }
    }
);

function toggleRecovery() {
    useRecovery.value = !useRecovery.value;
    error.value = null;
}

async function disable(submittedCode?: string) {
    error.value = null;
    const otp = submittedCode ?? code.value;
    if (useRecovery.value ? !otp : otp.length !== 6) {
        error.value = t(
            useRecovery.value ? 'security.disableDialog.errors.missingRecoveryCode' : 'security.disableDialog.errors.invalidCode'
        );
        return;
    }
    if (loading.value) return;
    loading.value = true;
    try {
        await withStepUpRetry((stepUp) => auth.disableTwoFactor(otp, stepUp), otp);
        open.value = false;
        emit('disabled');
    } catch (e: unknown) {
        error.value = e instanceof Error ? e.message : String(e);
    } finally {
        loading.value = false;
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="t('security.disableDialog.title')"
        :subtitle="t('security.disableDialog.subtitle')"
        :max-width="440"
        :scrollable="false"
    >
        <template v-if="!useRecovery">
            <p :id="`${fieldId}-otp`" class="two-factor-disable__label">{{ t('security.disableDialog.otpLabel') }}</p>
            <OtpDigitsInput v-model="digitsCode" :labelledby="`${fieldId}-otp`" field-class="two-factor-disable-otp" @complete="disable" />
        </template>
        <template v-else>
            <label :for="`${fieldId}-recovery`" class="two-factor-disable__label">{{ t('auth.twoStep.recoveryLabel') }}</label>
            <AppTextField
                :id="`${fieldId}-recovery`"
                v-model="recoveryCode"
                variant="outlined"
                hide-details
                autocomplete="one-time-code"
                @keyup.enter="disable()"
            />
        </template>
        <button type="button" class="su-btn su-btn--ghost su-btn--sm mt-3" :disabled="loading" @click="toggleRecovery">
            {{ useRecovery ? t('auth.twoStep.useOtp') : t('auth.twoStep.useRecovery') }}
        </button>
        <AppAlert v-if="error" type="error" class="mt-4">{{ error }}</AppAlert>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="loading" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--danger" :disabled="loading" @click="disable()">
                {{ t('security.disableDialog.confirm') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.two-factor-disable__label {
    display: block;
    margin: 0 0 8px;
    color: var(--ink);
    font-size: 13px;
}
</style>
