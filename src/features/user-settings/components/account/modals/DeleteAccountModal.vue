<script setup lang="ts">
/**
 * Modal suppression de compte — confirmation via mot de passe et/ou Google.
 */
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton.vue';
import AppLabel from '@/components/shared/label/AppLabel.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

defineProps<{
    open: boolean;
    password: string;
    googleIdToken: string | null;
    passwordExpanded: boolean;
    saving: boolean;
    error: string | null;
    showDeleteGoogle: boolean;
    showDeletePassword: boolean;
    confirmWithInfomaniak?: boolean;
    canSubmit: boolean;
}>();

const emit = defineEmits<{
    'update:open': [value: boolean];
    'update:password': [value: string];
    'update:passwordExpanded': [value: boolean];
    'update:error': [value: string | null];
    submit: [];
    googleCredential: [idToken: string];
    clearGoogleCredential: [];
}>();

const { t } = useI18n();
const fieldId = useId();
</script>

<template>
    <AppModalBase
        :model-value="open"
        :title="t('accounts.deleteModal.title')"
        :subtitle="t('accounts.deleteModal.subtitle')"
        :max-width="440"
        :scrollable="false"
        @update:model-value="emit('update:open', $event)"
    >
        <form id="account-delete-form" @submit.prevent="emit('submit')">
            <AppAlert v-if="error" type="error" class="mb-3" closable @dismiss="emit('update:error', null)">
                {{ error }}
            </AppAlert>
            <p class="text-body-1 mb-4">
                {{ t('accounts.deleteModal.body') }}
            </p>

            <p v-if="confirmWithInfomaniak && !googleIdToken" class="text-subtitle-2 text-medium-emphasis mb-4">
                {{ t('accounts.deleteModal.infomaniakHint') }}
            </p>

            <template v-if="showDeleteGoogle">
                <AppAlert v-if="googleIdToken" type="success" class="mb-3" closable @dismiss="emit('clearGoogleCredential')">
                    {{ t('accounts.deleteModal.googleVerified') }}
                </AppAlert>
                <GoogleSignInButton v-else class="mb-4" @credential="emit('googleCredential', $event)" />
            </template>

            <template v-if="showDeletePassword">
                <div v-if="showDeleteGoogle && !googleIdToken" class="d-flex align-center text-center mb-3">
                    <div class="text-subtitle-2 text-medium-emphasis w-100">{{ t('accounts.deleteModal.or') }}</div>
                </div>

                <button
                    v-if="!passwordExpanded && !googleIdToken"
                    type="button"
                    class="su-btn su-btn--ghost mb-2"
                    @click="emit('update:passwordExpanded', true)"
                >
                    {{ t('accounts.deleteModal.usePassword') }}
                </button>

                <template v-if="passwordExpanded && !googleIdToken">
                    <AppLabel :for="`${fieldId}-current-password`" class="mb-1 font-weight-medium">{{
                        t('accounts.deleteModal.fields.currentPassword')
                    }}</AppLabel>
                    <AppTextField
                        :id="`${fieldId}-current-password`"
                        :model-value="password"
                        color="primary"
                        variant="outlined"
                        type="password"
                        autocomplete="current-password"
                        density="comfortable"
                        hide-details
                        :disabled="saving"
                        @update:model-value="emit('update:password', $event)"
                    />
                </template>
            </template>
        </form>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="saving" @click="close">{{ t('common.cancel') }}</button>
            <button type="submit" form="account-delete-form" class="su-btn su-btn--danger" :disabled="saving || !canSubmit">
                {{ t('accounts.deleteModal.confirm') }}
            </button>
        </template>
    </AppModalBase>
</template>
