<script setup lang="ts">
/** Nom d'un modèle d'import de données : à l'enregistrement, ou pour le renommer. */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import { DATA_TEMPLATE_NAME_MAX } from '@/features/data-imports/api';
import { getErrorMessage } from '@/utils/errors/app-error';

const props = defineProps<{
    modelValue: boolean;
    title: string;
    initialName: string;
    save: (name: string) => Promise<void>;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { t } = useI18n();

const name = ref('');
const saving = ref(false);
const error = ref<string | null>(null);

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

watch(open, (value) => {
    if (!value) return;
    name.value = props.initialName.slice(0, DATA_TEMPLATE_NAME_MAX);
    error.value = null;
});

async function submit() {
    const chosen = name.value.trim();
    if (!chosen || saving.value) return;
    saving.value = true;
    error.value = null;
    try {
        await props.save(chosen);
        open.value = false;
    } catch (reason: unknown) {
        error.value = getErrorMessage(reason);
    } finally {
        saving.value = false;
    }
}
</script>

<template>
    <AppModalBase v-model="open" :title="title" :subtitle="t('dataImport.templates.nameHint')" :max-width="520" :scrollable="false">
        <AppAlert v-if="error" type="error" class="mb-4" closable @dismiss="error = null">{{ error }}</AppAlert>
        <AppTextField
            v-model="name"
            :label="t('importsPage.templateForm.fields.name')"
            variant="outlined"
            hide-details
            :maxlength="DATA_TEMPLATE_NAME_MAX"
            autofocus
            @keydown.enter="submit"
        />
        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="saving" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="!name.trim() || saving" @click="submit">
                <span v-if="saving" class="su-spin" />
                {{ t('common.save') }}
            </button>
        </template>
    </AppModalBase>
</template>
