<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useAuthStore } from '@/features/auth';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import OtpDigitsInput from '@/components/auth/OtpDigitsInput.vue';
import AuthPasswordField from '@/components/auth/AuthPasswordField.vue';

// Ids des champs : chaque libellé visible est relié à son champ (WCAG 1.3.1, 3.3.2).
const fieldId = useId();

const route = useRoute();
const auth = useAuthStore();
const { t } = useI18n();

const email = ref('');
const code = ref('');
/** Mot de passe saisi ici seulement quand l’inscription n’a pas laissé le sien en mémoire (page rechargée, lien du courriel). */
const password = ref('');
const loading = ref(false);
const resending = ref(false);
const error = ref<string | null>(null);
const success = ref<string | null>(null);
/** Confirm API OK mais login auto en échec — retry login sans renvoyer l’OTP. */
const canRetryLogin = ref(false);

const hasEmail = computed(() => !!email.value);
const needsPassword = computed(() => !auth.pendingPassword);

onMounted(() => {
    const q = route.query.email;
    if (typeof q === 'string' && q.trim()) {
        email.value = q.trim();
        return;
    }
    if (auth.pendingEmail) {
        email.value = auth.pendingEmail;
    }
});

async function confirm(submittedCode?: string) {
    if (!email.value) {
        error.value = t('auth.confirmEmail.errors.missingEmail');
        return;
    }
    const otp = submittedCode ?? code.value;
    if (otp.length !== 6) {
        error.value = t('auth.confirmEmail.errors.otp');
        return;
    }
    if (needsPassword.value && !password.value) {
        error.value = t('auth.confirmEmail.errors.passwordRequired');
        return;
    }
    if (loading.value) return;
    error.value = null;
    success.value = null;
    canRetryLogin.value = false;
    loading.value = true;
    try {
        await auth.confirmEmail(email.value, otp, password.value || undefined);
    } catch (e: unknown) {
        error.value = e instanceof Error ? e.message : String(e);
        // E-mail déjà confirmé côté API (l’action a alors vidé l’e-mail en attente) : proposer un retry login.
        // Un code ou un mot de passe refusé garde l’e-mail en attente : on reste sur la saisie.
        canRetryLogin.value = !auth.pendingEmail && !!auth.pendingPassword;
    } finally {
        loading.value = false;
    }
}

async function retryLogin() {
    if (!email.value || !auth.pendingPassword) return;
    error.value = null;
    success.value = null;
    loading.value = true;
    try {
        await auth.retryPendingLogin(email.value);
        canRetryLogin.value = false;
    } catch (e: unknown) {
        error.value = e instanceof Error ? e.message : String(e);
        canRetryLogin.value = !!auth.pendingPassword;
    } finally {
        loading.value = false;
    }
}

async function resend() {
    if (!email.value) {
        error.value = t('auth.confirmEmail.errors.missingEmail');
        return;
    }
    error.value = null;
    success.value = null;
    resending.value = true;
    try {
        await auth.resendVerification(email.value);
        success.value = t('auth.confirmEmail.resendSuccess');
    } catch (e: unknown) {
        error.value = e instanceof Error ? e.message : String(e);
    } finally {
        resending.value = false;
    }
}
</script>

<template>
    <div class="auth-form">
        <template v-if="hasEmail">
            <p class="auth-field__hint mb-4">{{ t('auth.confirmEmail.sentTo', { email }) }}</p>
            <p :id="`${fieldId}-otp`" class="auth-field__label">{{ t('auth.confirmEmail.otpLabel') }}</p>
            <OtpDigitsInput
                :labelledby="`${fieldId}-otp`"
                v-model="code"
                field-class="confirm-email-otp"
                :disabled="canRetryLogin"
                @complete="confirm"
            />
            <AuthPasswordField
                v-if="needsPassword && !canRetryLogin"
                v-model="password"
                :label="t('auth.confirmEmail.passwordLabel')"
                :hint="t('auth.confirmEmail.passwordHint')"
                autocomplete="current-password"
            />
            <button v-if="!canRetryLogin" type="button" class="su-btn su-btn--ghost auth-submit" :disabled="resending" @click="resend">
                <span v-if="resending" class="su-spin" aria-hidden="true" />
                {{ t('auth.confirmEmail.resend') }}
            </button>
            <button v-if="!canRetryLogin" type="button" class="su-btn su-btn--ink auth-submit" :disabled="loading" @click="confirm()">
                <span v-if="loading" class="su-spin" aria-hidden="true" />
                {{ t('auth.confirmEmail.submit') }}
            </button>
            <button v-else type="button" class="su-btn su-btn--ink auth-submit" :disabled="loading" @click="retryLogin">
                <span v-if="loading" class="su-spin" aria-hidden="true" />
                {{ t('auth.confirmEmail.retryLogin') }}
            </button>
        </template>
        <template v-else>
            <AppAlert type="warning" class="mb-3">{{ t('auth.confirmEmail.missingEmail') }}</AppAlert>
            <RouterLink to="/auth?tab=register" class="su-btn su-btn--ink auth-submit">
                {{ t('auth.confirmEmail.backToRegister') }}
            </RouterLink>
        </template>
        <AppAlert v-if="success" type="success" class="mt-3">{{ success }}</AppAlert>
        <AppAlert v-if="error" type="error" class="mt-3">{{ error }}</AppAlert>
    </div>
</template>
