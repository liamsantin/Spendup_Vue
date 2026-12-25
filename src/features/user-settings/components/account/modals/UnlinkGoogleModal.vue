<script setup lang="ts">
/**
 * Modal détachement d'un fournisseur externe (Google par défaut, ou Infomaniak) — exige le mot de passe local avant
 * confirmation.
 */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppLabel from '@/components/shared/label/AppLabel.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = withDefaults(
    defineProps<{
        open: boolean;
        password: string;
        saving: boolean;
        error: string | null;
        provider?: 'google' | 'infomaniak';
    }>(),
    { provider: 'google' }
);

const emit = defineEmits<{
    'update:open': [value: boolean];
    'update:password': [value: string];
    'update:error': [value: string | null];
    submit: [];
}>();

const { t } = useI18n();
const fieldId = useId();
/** Préfixe des textes : `accounts.unlinkGoogleModal` ou `accounts.unlinkInfomaniakModal`. */
const keys = computed(() => (props.provider === 'infomaniak' ? 'accounts.unlinkInfomaniakModal' : 'accounts.unlinkGoogleModal'));
const formId = computed(() => `account-unlink-${props.provider}-form`);
</script>

<template>
    <AppModalBase
        :model-value="open"
        :title="t(`${keys}.title`)"
        :subtitle="t(`${keys}.subtitle`)"
        :max-width="440"
        :scrollable="false"
        @update:model-value="emit('update:open', $event)"
    >
        <form :id="formId" @submit.prevent="emit('submit')">
            <AppAlert v-if="error" type="error" class="mb-3" closable @dismiss="emit('update:error', null)">
                {{ error }}
            </AppAlert>
            <AppLabel :for="`${fieldId}-current-password`" class="mb-1 font-weight-medium">{{
                t(`${keys}.fields.currentPassword`)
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
        </form>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="saving" @click="close">{{ t('common.cancel') }}</button>
            <button type="submit" :form="formId" class="su-btn su-btn--danger" :disabled="saving || !password">
                {{ t(`${keys}.confirm`) }}
            </button>
        </template>
    </AppModalBase>
</template>
