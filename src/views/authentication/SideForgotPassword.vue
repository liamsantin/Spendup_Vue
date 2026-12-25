<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import AuthShell from '@/components/auth/AuthShell.vue';
import ResetForm from '@/components/auth/ResetForm.vue';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm.vue';
import { clearPasswordResetTokenFromUrl, readPasswordResetToken } from '@/features/auth/password-reset-token';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

/**
 * Jeton du lien reçu par e-mail. La page le garde, car il quitte l'adresse dès qu'il est lu. Relu à chaque navigation
 * (forgot ↔ reset partagent ce composant) et oublié au changement de page.
 */
const linkToken = ref<string | null>(null);
/** L'e-mail donne aussi le code en clair, pour le coller ici : application de bureau, lien ouvert sur un autre appareil. */
const typingCode = ref(false);
const resetting = computed(() => !!linkToken.value || typingCode.value);
watch(
    () => [route.path, route.fullPath],
    ([path], previous) => {
        const token = readPasswordResetToken(route);
        if (token || path !== previous?.[0]) {
            linkToken.value = token;
            typingCode.value = false;
        }
        if (token) clearPasswordResetTokenFromUrl(router, route);
    },
    { immediate: true }
);

const title = computed(() => t(resetting.value ? 'auth.resetPassword.title' : 'auth.forgotPassword.title'));
const subtitle = computed(() => t(resetting.value ? 'auth.resetPassword.subtitle' : 'auth.forgotPassword.subtitle'));
</script>

<template>
    <AuthShell :title="title" :subtitle="subtitle">
        <ResetPasswordForm v-if="resetting" :key="linkToken ?? ''" :link-token="linkToken" />
        <template v-else>
            <ResetForm />
            <p class="auth-field__hint mt-5">
                <button type="button" class="auth-shell__link" @click="typingCode = true">{{ t('auth.forgotPassword.haveCode') }}</button>
            </p>
        </template>
        <template #footer>
            <RouterLink to="/auth" class="su-btn su-btn--ghost auth-submit">
                {{ t('auth.forgotPassword.backToLogin') }}
            </RouterLink>
        </template>
    </AuthShell>
</template>
