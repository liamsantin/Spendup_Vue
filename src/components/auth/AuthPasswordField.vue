<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { EyeIcon, EyeOffIcon } from 'vue-tabler-icons';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

// Ids des champs : chaque <label> visible est relié à son champ (WCAG 1.3.1, 3.3.2).
const fieldId = useId();

defineOptions({ name: 'AuthPasswordField' });

withDefaults(
    defineProps<{
        modelValue: string;
        label: string;
        rules?: Array<(v: string) => boolean | string>;
        autocomplete?: string;
        hint?: string;
    }>(),
    {
        rules: () => [],
        autocomplete: 'current-password',
        hint: undefined
    }
);

const emit = defineEmits<{
    'update:modelValue': [value: string];
}>();

const { t } = useI18n();
const visible = ref(false);
const toggleLabel = computed(() => (visible.value ? t('auth.pages.hidePassword') : t('auth.pages.showPassword')));
</script>

<template>
    <div class="auth-field">
        <label :for="`${fieldId}-field`" class="auth-field__label">{{ label }}</label>
        <AppTextField
            :id="`${fieldId}-field`"
            :model-value="modelValue"
            :rules="rules"
            :type="visible ? 'text' : 'password'"
            :autocomplete="autocomplete"
            hide-details="auto"
            class="auth-field__control"
            @update:model-value="emit('update:modelValue', String($event ?? ''))"
        >
            <template #append-inner>
                <button
                    type="button"
                    class="auth-field__toggle"
                    :aria-label="toggleLabel"
                    :title="toggleLabel"
                    @mousedown.prevent
                    @click="visible = !visible"
                >
                    <EyeOffIcon v-if="visible" :size="18" stroke-width="1.7" />
                    <EyeIcon v-else :size="18" stroke-width="1.7" />
                </button>
            </template>
        </AppTextField>
        <p v-if="hint" class="auth-field__hint">{{ hint }}</p>
    </div>
</template>
