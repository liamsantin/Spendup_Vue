<script setup lang="ts">
/**
 * Modal création / changement de mot de passe (champ actuel optionnel selon le compte).
 */
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppLabel from '@/components/shared/label/AppLabel.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

defineProps<{
    open: boolean;
    requiresCurrentPassword: boolean;
    /** Compte Google avec phrase de Coffre : la phrase est demandée pour ré-emballer la clé avec le mot de passe. */
    requiresVaultPhrase?: boolean;
    vaultPhrase?: string;
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
    saving: boolean;
    error: string | null;
}>();

const emit = defineEmits<{
    'update:open': [value: boolean];
    'update:currentPassword': [value: string];
    'update:vaultPhrase': [value: string];
    'update:newPassword': [value: string];
    'update:confirmPassword': [value: string];
    'update:error': [value: string | null];
    submit: [];
}>();

const { t } = useI18n();
</script>

<template>
    <AppModalBase
        :model-value="open"
        :title="requiresCurrentPassword ? t('accounts.passwordModal.changeTitle') : t('accounts.passwordModal.setTitle')"
        :subtitle="t('accounts.passwordModal.subtitle')"
        :max-width="440"
        :scrollable="false"
        @update:model-value="emit('update:open', $event)"
    >
        <form id="account-password-form" @submit.prevent="emit('submit')">
            <AppAlert v-if="error" type="error" class="mb-3" closable @dismiss="emit('update:error', null)">
                {{ error }}
            </AppAlert>
            <template v-if="requiresCurrentPassword">
                <AppLabel class="mb-1 font-weight-medium">{{ t('accounts.passwordModal.fields.currentPassword') }}</AppLabel>
                <AppTextField
                    :model-value="currentPassword"
                    color="primary"
                    variant="outlined"
                    type="password"
                    autocomplete="current-password"
                    density="comfortable"
                    hide-details
                    class="mb-2"
                    @update:model-value="emit('update:currentPassword', $event)"
                />
            </template>
            <template v-if="requiresVaultPhrase">
                <AppLabel class="mb-1 font-weight-medium">{{ t('accounts.passwordModal.fields.vaultPhrase') }}</AppLabel>
                <AppTextField
                    :model-value="vaultPhrase ?? ''"
                    color="primary"
                    variant="outlined"
                    type="password"
                    autocomplete="off"
                    density="comfortable"
                    :hint="t('accounts.passwordModal.vaultPhraseHint')"
                    persistent-hint
                    class="mb-2"
                    data-test="password-vault-phrase"
                    @update:model-value="emit('update:vaultPhrase', $event)"
                />
            </template>
            <AppLabel class="mb-1 font-weight-medium">{{ t('accounts.passwordModal.fields.newPassword') }}</AppLabel>
            <AppTextField
                :model-value="newPassword"
                color="primary"
                variant="outlined"
                type="password"
                autocomplete="new-password"
                density="comfortable"
                hide-details
                class="mb-2"
                @update:model-value="emit('update:newPassword', $event)"
            />
            <AppLabel class="mb-1 font-weight-medium">{{ t('accounts.passwordModal.fields.confirmPassword') }}</AppLabel>
            <AppTextField
                :model-value="confirmPassword"
                color="primary"
                variant="outlined"
                type="password"
                autocomplete="new-password"
                density="comfortable"
                hide-details
                @update:model-value="emit('update:confirmPassword', $event)"
            />
        </form>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="saving" @click="close">{{ t('common.cancel') }}</button>
            <button type="submit" form="account-password-form" class="su-btn su-btn--ink" :disabled="saving">{{ t('common.save') }}</button>
        </template>
    </AppModalBase>
</template>
