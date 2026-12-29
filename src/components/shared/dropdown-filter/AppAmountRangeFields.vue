<script setup lang="ts">
defineOptions({ name: 'AppAmountRangeFields' });

import { ref, watch, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import { parseAmountFilter } from '@/components/shared/dropdown-filter/amount-range';

const min = defineModel<string>('min', { default: '' });
const max = defineModel<string>('max', { default: '' });

const { t } = useI18n();

/**
 * Texte en cours de frappe : « 49. » n'est pas encore un montant, il reste affiché et le filtre ne change que quand la
 * saisie se lit (ou se vide). En quittant le champ, on revient au montant réellement filtré.
 */
function useAmountDraft(model: Ref<string>) {
    const text = ref(model.value);
    watch(model, (value) => {
        if (parseAmountFilter(value) !== parseAmountFilter(text.value)) text.value = value;
    });
    function onInput(value: string | null) {
        text.value = value ?? '';
        if (!text.value.trim() || parseAmountFilter(text.value) != null) model.value = text.value;
    }
    function onBlur() {
        text.value = model.value;
    }
    return { text, onInput, onBlur };
}

const { text: minText, onInput: onMinInput, onBlur: onMinBlur } = useAmountDraft(min);
const { text: maxText, onInput: onMaxInput, onBlur: onMaxBlur } = useAmountDraft(max);
</script>

<template>
    <div class="app-amount-range">
        <AppTextField
            :model-value="minText"
            :label="t('common.minAmount')"
            color="primary"
            variant="outlined"
            hide-details
            density="comfortable"
            inputmode="decimal"
            autocomplete="off"
            @update:model-value="onMinInput"
            @blur="onMinBlur"
        />
        <AppTextField
            :model-value="maxText"
            :label="t('common.maxAmount')"
            color="primary"
            variant="outlined"
            hide-details
            density="comfortable"
            inputmode="decimal"
            autocomplete="off"
            @update:model-value="onMaxInput"
            @blur="onMaxBlur"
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
