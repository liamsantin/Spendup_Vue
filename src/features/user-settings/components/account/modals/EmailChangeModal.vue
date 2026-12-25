<script setup lang="ts">
/**
 * Modal changement d’e-mail — mot de passe et/ou Google selon les props du parent.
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
    currentEmail: string | null;
    emailDraft: string;
    emailCurrentPassword: string;
    saving: boolean;
    error: string | null;
    showEmailPassword: boolean;
    showEmailGoogle: boolean;
    showEmailInfomaniakHint?: boolean;
    canSubmit: boolean;
}>();

const emit = defineEmits<{
    'update:open': [value: boolean];
    'update:emailDraft': [value: string];
    'update:emailCurrentPassword': [value: string];
    'update:error': [value: string | null];
    submit: [];
    googleCredential: [idToken: string];
}>();

const { t } = useI18n();
const fieldId = useId();
</script>

<template>
    <AppModalBase
        :model-value="open"
        :title="currentEmail ? t('accounts.emailModal.changeTitle') : t('accounts.emailModal.addTitle')"
        :subtitle="t('accounts.emailModal.subtitle')"
        :max-width="440"
        :scrollable="false"
        @update:model-value="emit('update:open', $event)"
    >
        <form id="account-email-form" @submit.prevent="emit('submit')">
            <AppAlert v-if="error" type="error" class="mb-3" closable @dismiss="emit('update:error', null)">
                {{ error }}
            </AppAlert>
            <AppLabel :for="`${fieldId}-email`" class="mb-1 font-weight-medium">{{
                currentEmail ? t('accounts.emailModal.fields.newEmail') : t('accounts.emailModal.fields.email')
            }}</AppLabel>
            <AppTextField
                :id="`${fieldId}-email`"
                :model-value="emailDraft"
                color="primary"
                variant="outlined"
                type="email"
                autocomplete="email"
                density="comfortable"
                hide-details
                class="mb-2"
                :disabled="saving"
                @update:model-value="emit('update:emailDraft', $event)"
            />
            <template v-if="showEmailPassword">
                <AppLabel :for="`${fieldId}-current-password`" class="mb-1 font-weight-medium">{{
                    t('accounts.emailModal.fields.currentPassword')
                }}</AppLabel>
                <AppTextField
                    :id="`${fieldId}-current-password`"
                    :model-value="emailCurrentPassword"
                    color="primary"
                    variant="outlined"
                    type="password"
                    autocomplete="current-password"
                    density="comfortable"
                    hide-details
                    :disabled="saving"
                    @update:model-value="emit('update:emailCurrentPassword', $event)"
                />
            </template>
            <template v-else-if="showEmailGoogle">
                <p class="text-subtitle-2 text-medium-emphasis mb-3">{{ t('accounts.emailModal.googleHint') }}</p>
                <GoogleSignInButton @credential="emit('googleCredential', $event)" />
            </template>
            <p v-else-if="showEmailInfomaniakHint" class="text-subtitle-2 text-medium-emphasis mb-3">
                {{ t('accounts.emailModal.infomaniakHint') }}
            </p>
        </form>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="saving" @click="close">{{ t('common.cancel') }}</button>
            <button
                v-if="showEmailPassword"
                type="submit"
                form="account-email-form"
                class="su-btn su-btn--ink"
                :disabled="saving || !canSubmit"
            >
                {{ t('accounts.emailModal.continue') }}
            </button>
        </template>
    </AppModalBase>
</template>
