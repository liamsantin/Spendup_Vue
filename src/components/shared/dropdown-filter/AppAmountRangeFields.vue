<script setup lang="ts">
defineOptions({ name: 'AppAmountRangeFields' });

import { useI18n } from 'vue-i18n';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const min = defineModel<string>('min', { default: '' });
const max = defineModel<string>('max', { default: '' });

const { t } = useI18n();
</script>

<template>
    <div class="app-amount-range">
        <AppTextField
            v-model="min"
            :label="t('common.minAmount')"
            color="primary"
            variant="outlined"
            hide-details
            density="comfortable"
            inputmode="decimal"
            autocomplete="off"
        />
        <AppTextField
            v-model="max"
            :label="t('common.maxAmount')"
            color="primary"
            variant="outlined"
            hide-details
            density="comfortable"
            inputmode="decimal"
            autocomplete="off"
        />
    </div>
</template>

<style scoped>
.app-amount-range {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 12px;
}

@media (max-width: 767px) {
    .app-amount-range {
        grid-template-columns: 1fr;
    }
}
</style>
