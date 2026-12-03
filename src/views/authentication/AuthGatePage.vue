<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { AUTH_ROUTE, useAuthStore } from '@/features/auth';
import AuthShell from '@/components/auth/AuthShell.vue';
import LoginForm from '@/components/auth/LoginForm.vue';
import RegisterForm from '@/components/auth/RegisterForm.vue';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton.vue';
import InfomaniakSignInButton from '@/components/auth/InfomaniakSignInButton.vue';
import { isInfomaniakConfigured } from '@/features/auth/infomaniak-oauth';
import type { InfomaniakCodeProof } from '@/features/auth/types';
import AuthLegalLink from '@/components/auth/AuthLegalLink.vue';
import AuthProcessingOverlay from '@/components/auth/AuthProcessingOverlay.vue';
import AppAlert from '@/components/shared/alert/AppAlert.vue';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const googleProcessing = ref(false);
const googleError = ref<string | null>(null);
const isRegister = ref(false);

function queryTab(): string | undefined {
    const raw = route.query.tab;
    const value = Array.isArray(raw) ? raw[0] : raw;
    return typeof value === 'string' ? value : undefined;
}

watch(
    () => queryTab(),
    (tab) => {
        if (tab === 'register') isRegister.value = true;
        else if (tab === 'login') isRegister.value = false;
        if (tab === 'login' || tab === 'register') {
            void router.replace({ path: AUTH_ROUTE });
        }
    },
    { immediate: true }
);

const title = computed(() => t(isRegister.value ? 'auth.pages.registerTitle' : 'auth.pages.loginTitle'));
const subtitle = computed(() => t(isRegister.value ? 'auth.pages.registerSubtitle' : 'auth.pages.loginSubtitle'));
const googleLabel = computed(() => t(isRegister.value ? 'auth.google.signUp' : 'auth.google.signIn'));
const infomaniakLabel = computed(() => t(isRegister.value ? 'auth.infomaniak.signUp' : 'auth.infomaniak.signIn'));
const infomaniakEnabled = isInfomaniakConfigured();
const infomaniakProcessing = ref(false);

async function onGoogleCredential(idToken: string) {
    googleError.value = null;
    googleProcessing.value = true;
    try {
        await authStore.loginWithGoogle(idToken);
    } catch (error: unknown) {
        googleError.value = error instanceof Error ? error.message : String(error);
        googleProcessing.value = false;
    }
}

async function onInfomaniakCode(proof: InfomaniakCodeProof) {
    googleError.value = null;
    infomaniakProcessing.value = true;
    try {
        await authStore.loginWithInfomaniak(proof);
    } catch (error: unknown) {
        googleError.value = error instanceof Error ? error.message : String(error);
        infomaniakProcessing.value = false;
    }
}
</script>

<template>
    <AuthShell :title="title" :subtitle="subtitle">
        <template #tabs>
            <nav class="su-tabs auth-shell__tabs" :aria-label="t('auth.pages.welcomeTitle')">
                <button
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': !isRegister }"
                    :aria-selected="!isRegister"
                    @click="isRegister = false"
                >
                    <span class="su-tab__label" :data-label="t('auth.pages.tabLogin')">{{ t('auth.pages.tabLogin') }}</span>
                </button>
                <button
                    type="button"
                    class="su-tab"
                    :class="{ 'is-active': isRegister }"
                    :aria-selected="isRegister"
                    @click="isRegister = true"
                >
                    <span class="su-tab__label" :data-label="t('auth.pages.tabRegister')">{{ t('auth.pages.tabRegister') }}</span>
                </button>
            </nav>
        </template>

        <AppAlert v-if="googleError" type="error" class="mb-4">{{ googleError }}</AppAlert>

        <GoogleSignInButton
            :class="isRegister || infomaniakEnabled ? 'mb-2' : 'mb-6'"
            :label="googleLabel"
            @credential="onGoogleCredential"
        />
        <InfomaniakSignInButton :class="isRegister ? 'mb-2' : 'mb-6'" :label="infomaniakLabel" @code="onInfomaniakCode" />
        <!-- Google ou Infomaniak créent le compte sans passer par le formulaire : consentement affiché avant le clic -->
        <i18n-t
            v-if="isRegister"
            :keypath="infomaniakEnabled ? 'auth.external.legalNotice' : 'auth.google.legalNotice'"
            tag="p"
            class="auth-google-legal"
        >
            <template #terms>
                <AuthLegalLink to="/conditions-utilisation">{{ t('auth.register.termsLink') }}</AuthLegalLink>
            </template>
            <template #privacy>
                <AuthLegalLink to="/protection-des-donnees">{{ t('auth.register.privacyLink') }}</AuthLegalLink>
            </template>
        </i18n-t>

        <div class="auth-divider">
            <span>{{ t('auth.login.or') }}</span>
        </div>

        <LoginForm v-show="!isRegister" :inert="isRegister" />
        <RegisterForm v-show="isRegister" :inert="!isRegister" />

        <template #overlay>
            <AuthProcessingOverlay
                :active="googleProcessing || infomaniakProcessing"
                :title="t('auth.google.finalizingTitle')"
                :subtitle="infomaniakProcessing ? t('auth.infomaniak.finalizingSubtitle') : t('auth.google.finalizingSubtitle')"
            />
        </template>
    </AuthShell>
</template>
