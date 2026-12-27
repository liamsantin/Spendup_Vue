<script setup lang="ts">
/** Corrige une ligne du fichier : ses textes, relus aussitôt comme s'ils venaient du fichier. */
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import { fieldsOf, type AnyField } from '@/features/data-imports/definitions';
import { typeName } from '@/features/data-imports/format';
import type { PlanLine } from '@/features/data-imports/plan';
import { useDataImportDraftStore } from '@/features/data-imports/stores/data-import-draft-store';
import { labelOf } from '@/features/data-imports/types';
import { readChoice } from '@/features/data-imports/values';

const props = defineProps<{ line: PlanLine | null }>();
const emit = defineEmits<{ close: [] }>();

const { t, locale } = useI18n();
const draft = useDataImportDraftStore();

const texts = reactive<Record<string, string>>({});
const saving = ref(false);

const open = computed({
    get: () => props.line !== null,
    set: (value: boolean) => {
        if (!value) emit('close');
    }
});

const fields = computed(() => (props.line ? fieldsOf(props.line.type) : []));

watch(
    () => props.line?.id,
    () => {
        for (const key of Object.keys(texts)) delete texts[key];
        for (const field of fields.value) texts[field.key] = initialText(field);
    },
    { immediate: true }
);

/** Une valeur de liste reconnue est montrée dans la langue de l'écran. */
function initialText(field: AnyField): string {
    const text = props.line?.texts[field.key] ?? '';
    if (!field.choices || field.kind === 'choices' || !text) return text;
    const value = readChoice(field.choices, text);
    const choice = field.choices.find((candidate) => candidate.value === value);
    return choice ? labelOf(choice.labels, locale.value) : text;
}

function choiceItems(field: AnyField): { title: string; value: string }[] {
    const labels = (field.choices ?? []).map((choice) => labelOf(choice.labels, locale.value));
    const current = texts[field.key];
    return [
        { title: t('common.emptyValue'), value: '' },
        ...(current && !labels.includes(current) ? [{ title: current, value: current }] : []),
        ...labels.map((label) => ({ title: label, value: label }))
    ];
}

function errorOf(field: AnyField): string | undefined {
    if (texts[field.key] !== initialText(field)) return undefined;
    const issue = props.line?.issues.find((item) => item.field === field.key && item.level === 'error');
    return issue ? t(issue.message.key, issue.message.params ?? {}) : undefined;
}

async function save() {
    const { line } = props;
    if (!line) return;
    const changed = fields.value.filter((field) => texts[field.key] !== initialText(field));
    saving.value = true;
    try {
        if (changed.length) await draft.correct(line.id, Object.fromEntries(changed.map((field) => [field.key, texts[field.key].trim()])));
        emit('close');
    } finally {
        saving.value = false;
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="t('dataImport.review.edit')"
        :subtitle="line ? `${typeName(line.type, locale)} · ${t('dataImport.review.row', { row: line.source?.row ?? 0 })}` : ''"
        :max-width="640"
    >
        <div class="data-import-edit">
            <template v-for="field in fields" :key="field.key">
                <AppSelect
                    v-if="field.choices && field.kind !== 'choices'"
                    v-model="texts[field.key]"
                    :items="choiceItems(field)"
                    :label="`${labelOf(field.labels, locale)}${field.required ? ' *' : ''}`"
                    :error-messages="errorOf(field)"
                    hide-details="auto"
                    float-label
                />
                <AppTextField
                    v-else
                    v-model="texts[field.key]"
                    :label="`${labelOf(field.labels, locale)}${field.required ? ' *' : ''}`"
                    :error-messages="errorOf(field)"
                    hide-details="auto"
                    variant="outlined"
                />
            </template>
        </div>
        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="saving" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="saving" @click="save">
                <span v-if="saving" class="su-spin" />
                {{ t('common.apply') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.data-import-edit {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
    gap: 16px;
}
</style>
