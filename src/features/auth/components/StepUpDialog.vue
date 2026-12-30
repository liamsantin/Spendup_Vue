<script setup lang="ts">
import { computed, ref, watch, useId } from 'vue';
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import OtpDigitsInput from '@/components/auth/OtpDigitsInput.vue';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton.vue';
import InfomaniakSignInButton from '@/components/auth/InfomaniakSignInButton.vue';
import type { InfomaniakCodeProof } from '@/features/auth/types';
import { useStepUpStore } from '@/features/auth/stores/step-up-store';
import AppLabel from '@/components/shared/label/AppLabel.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const { t } = useI18n();
const fieldId = useId();
const store = useStepUpStore();
const { open, details } = storeToRefs(store);

const password = ref('');
const otp = ref('');
const recoveryCode = ref('');
const useRecovery = ref(false);
const googleIdToken = ref<string | null>(null);
const infomaniakProof = ref<InfomaniakCodeProof | null>(null);
const localError = ref<string | null>(null);

const needsPassword = computed(() => !!details.value?.requiresPassword);
const needsOtp = computed(() => !!details.value?.requiresOtp);
const needsGoogle = computed(() => !!details.value?.requiresGoogleIdToken);
const needsInfomaniak = computed(() => !!details.value?.requiresInfomaniak);
/** Compte lié à plusieurs fournisseurs : un seul suffit. */
const needsExternal = computed(() => needsGoogle.value || needsInfomaniak.value);
const externalDone = computed(() => !!googleIdToken.value || !!infomaniakProof.value);

/** Code envoyé : six chiffres de l'application, ou code de récupération de la 2FA (téléphone perdu). */
const otpProof = computed(() => (useRecovery.value ? recoveryCode.value.trim() : otp.value.replace(/\D/g, '').slice(0, 6)));
const otpFilled = computed(() => (useRecovery.value ? !!otpProof.value : otpProof.value.length === 6));

const canSubmit = computed(() => {
    if (needsPassword.value && !password.value) return false;
    if (needsOtp.value && !otpFilled.value) return false;
    if (needsExternal.value && !externalDone.value) return false;
    return needsPassword.value || needsOtp.value || needsExternal.value;
});

watch(open, (value) => {
    if (!value) return;
    password.value = '';
    otp.value = '';
    recoveryCode.value = '';
    useRecovery.value = false;
    googleIdToken.value = null;
    infomaniakProof.value = null;
    localError.value = null;
});

function toggleRecovery() {
    useRecovery.value = !useRecovery.value;
    localError.value = null;
}

function onGoogleCredential(idToken: string) {
    googleIdToken.value = idToken;
    localError.value = null;
}

/** Le code Infomaniak expire vite : envoi immédiat s'il ne manque rien d'autre. */
function onInfomaniakCode(proof: InfomaniakCodeProof) {
    infomaniakProof.value = proof;
    localError.value = null;
    if (canSubmit.value) submit();
}

function submit() {
    localError.value = null;
    if (!canSubmit.value) {
        localError.value = t('auth.stepUp.errors.incomplete');
        return;
    }
    store.confirm({
        ...(needsPassword.value ? { password: password.value } : {}),
        ...(needsOtp.value ? { otp: otpProof.value } : {}),
        ...(needsGoogle.value && googleIdToken.value ? { googleIdToken: googleIdToken.value } : {}),
        ...(needsInfomaniak.value && infomaniakProof.value ? { infomaniak: infomaniakProof.value } : {})
    });
}

function onOpenChange(value: boolean) {
    if (!value) store.cancel();
}
</script>

<template>
    <AppModalBase
        :model-value="open"
        :title="t('auth.stepUp.title')"
        :subtitle="t('auth.stepUp.subtitle')"
        :max-width="440"
        :scrollable="false"
        @update:model-value="onOpenChange"
    >
        <AppAlert v-if="localError" type="error" class="mb-3" closable @dismiss="localError = null">
            {{ localError }}
        </AppAlert>

        <div v-if="needsPassword" class="mb-4">
            <AppLabel :for="`${fieldId}-password`" class="mb-1 font-weight-medium">{{ t('auth.stepUp.fields.password') }}</AppLabel>
            <AppTextField
                :id="`${fieldId}-password`"
                v-model="password"
                type="password"
                variant="outlined"
                hide-details
                autocomplete="current-password"
                @keyup.enter="submit"
            />
        </div>

        <div v-if="needsOtp" class="mb-4">
            <template v-if="!useRecovery">
                <AppLabel :id="`${fieldId}-otp`" class="mb-2 font-weight-medium">{{ t('auth.stepUp.fields.otp') }}</AppLabel>
                <OtpDigitsInput v-model="otp" :labelledby="`${fieldId}-otp`" />
            </template>
            <template v-else>
                <AppLabel :for="`${fieldId}-recovery`" class="mb-1 font-weight-medium">{{ t('auth.stepUp.fields.recovery') }}</AppLabel>
                <AppTextField
                    :id="`${fieldId}-recovery`"
                    v-model="recoveryCode"
                    variant="outlined"
                    hide-details
                    autocomplete="one-time-code"
                    @keyup.enter="submit"
                />
            </template>
            <button type="button" class="su-btn su-btn--ghost su-btn--sm mt-3" @click="toggleRecovery">
                {{ useRecovery ? t('auth.twoStep.useOtp') : t('auth.twoStep.useRecovery') }}
            </button>
        </div>

        <div v-if="needsGoogle" class="mb-2">
            <div class="text-subtitle-1 text-medium-emphasis mb-3">{{ t('auth.stepUp.fields.google') }}</div>
            <GoogleSignInButton :label="t('auth.stepUp.googleConfirm')" @credential="onGoogleCredential" />
            <div v-if="googleIdToken" class="step-up__ready">{{ t('auth.stepUp.googleReady') }}</div>
        </div>

        <div v-if="needsInfomaniak" class="mb-2">
            <div class="text-subtitle-1 text-medium-emphasis mb-3">{{ t('auth.stepUp.fields.infomaniak') }}</div>
            <InfomaniakSignInButton :label="t('auth.stepUp.infomaniakConfirm')" show-unavailable @code="onInfomaniakCode" />
            <div v-if="infomaniakProof" class="step-up__ready">{{ t('auth.stepUp.infomaniakReady') }}</div>
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="!canSubmit" @click="submit">{{ t('auth.stepUp.confirm') }}</button>
        </template>
    </AppModalBase>
</template>

<style scoped>
/* confirmation = bleu lisible, jamais de vert */
.step-up__ready {
    margin-top: 8px;
    color: var(--blue-ink);
    font-size: 13px;
    font-weight: 700;
}
</style>
