<script setup lang="ts">
/**
 * Shell d’invitation au partage : dialog desktop, bottom sheet mobile.
 * Le contenu vit dans `ShareInviteForm`.
 */
defineOptions({ name: 'ShareInviteModal' });

import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useBreakpoints } from '@/app/composables/useBreakpoints';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import ShareInviteForm from '@/features/accounts/components/forms/ShareInviteForm.vue';

const props = defineProps<{
    modelValue: boolean;
    accountPublicId: string;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
}>();

const { t } = useI18n();
const { smAndDown } = useBreakpoints();
const store = useAccountsStore();
const formRef = ref<{ submit: () => Promise<void> } | null>(null);

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="t('comptesPage.share.inviteTitle')"
        :subtitle="t('comptesPage.share.inviteSubtitle')"
        :height="smAndDown ? 580 : 680"
        :max-width="520"
        fixed-height
        :scrollable="false"
        :mobile-layout="smAndDown ? 'sheet' : 'dialog'"
    >
        <ShareInviteForm ref="formRef" :account-public-id="accountPublicId" :is-open="open" @close="open = false" />

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="store.acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="store.acting" @click="formRef?.submit()">
                {{ t('comptesPage.share.invite') }}
            </button>
        </template>
    </AppModalBase>
</template>
