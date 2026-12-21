<script setup lang="ts">
/**
 * Ajouter ou modifier une ligne : libellé, entrée / sortie, montant, ponctuelle ou récurrente (cadence, « tous les N mois »),
 * première date, fin facultative. Aperçu calculé sur l'appareil (`engine.ts`) : « 6 occurrences dans la projection,
 * total 30 600.00 CHF ».
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppRadioButton from '@/components/shared/radio/AppRadioButton.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { formatAccountBalance } from '@/features/accounts/format';
import { lineDates, toCents } from '@/features/projections/engine';
import { lineFieldsToPayload, lineToFields, projectionLineIssue, type ProjectionLineFields } from '@/features/projections/format';
import { useProjectionsStore } from '@/features/projections/stores/projections-store';
import { PROJECTION_LABEL_MAX, PROJECTION_RECURRENCES, type ProjectionDetail, type ProjectionLine } from '@/features/projections/types';
import { getErrorMessage } from '@/utils/errors/app-error';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{ modelValue: boolean; projection: ProjectionDetail | null; line?: ProjectionLine | null }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { t, locale } = useI18n();
const store = useProjectionsStore();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

function emptyFields(): ProjectionLineFields {
    return {
        label: '',
        amountText: '',
        isInflow: false,
        firstDate: props.projection?.startDate ?? '',
        recurrence: 'mensuel',
        intervalText: '2',
        endDate: null,
        isEnabled: true
    };
}

const fields = ref<ProjectionLineFields>(emptyFields());
const error = ref<string | null>(null);
const isEdit = computed(() => !!props.line);

watch(
    () => props.modelValue,
    (isOpen) => {
        if (!isOpen) return;
        fields.value = props.line ? lineToFields(props.line) : emptyFields();
        error.value = null;
    }
);

const directionItems = computed(() => [
    { title: t('projections.line.outflow'), value: false },
    { title: t('projections.line.inflow'), value: true }
]);
const recurrenceItems = computed(() => PROJECTION_RECURRENCES.map((value) => ({ title: t(`projections.recurrence.${value}`), value })));

const endDateModel = computed({
    get: () => fields.value.endDate,
    set: (value: string | null) => (fields.value.endDate = value || null)
});

const issue = computed(() => projectionLineIssue(fields.value));

/** Aperçu : occurrences de la ligne dans l'horizon de la projection. */
const preview = computed(() => {
    const p = props.projection;
    if (!p || issue.value) return null;
    const payload = lineFieldsToPayload(fields.value);
    const dates = lineDates({ id: null, ...payload }, p.startDate, p.endDate);
    const total = (dates.length * toCents(payload.amount)) / 100;
    return { count: dates.length, total };
});

const money = (value: number) => (props.projection ? formatAccountBalance(value, props.projection.currency, locale.value) : String(value));

async function submit() {
    const p = props.projection;
    if (!p) return;
    error.value = null;
    if (issue.value) {
        error.value = t(`projections.lineIssue.${issue.value}`);
        return;
    }
    const body = lineFieldsToPayload(fields.value);
    try {
        if (props.line) await store.updateLine(p.publicId, props.line.publicId, body);
        else await store.addLine(p.publicId, body);
        open.value = false;
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="isEdit ? t('projections.line.editTitle') : t('projections.line.addTitle')"
        :max-width="560"
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="error" type="error" class="mb-3" closable @dismiss="error = null">{{ error }}</AppAlert>

        <div class="pj-form">
            <div class="su-field">
                <label for="pj-line-label" class="su-field__label">{{ t('projections.line.label') }}</label>
                <AppTextField
                    id="pj-line-label"
                    v-model="fields.label"
                    variant="outlined"
                    color="primary"
                    hide-details
                    autofocus
                    :maxlength="PROJECTION_LABEL_MAX"
                    :placeholder="t('projections.line.labelPlaceholder')"
                />
            </div>

            <AppRadioButton v-model="fields.isInflow" :items="directionItems" inline :aria-label="t('projections.line.direction')" />

            <div class="pj-form__row">
                <div class="su-field">
                    <label for="pj-line-amount" class="su-field__label">{{ t('projections.line.amount') }}</label>
                    <AppTextField
                        id="pj-line-amount"
                        v-model="fields.amountText"
                        inputmode="decimal"
                        variant="outlined"
                        color="primary"
                        hide-details
                        :suffix="projection?.currency"
                    />
                </div>
                <div class="su-field">
                    <label for="pj-line-recurrence" class="su-field__label">{{ t('projections.line.recurrence') }}</label>
                    <AppSelect id="pj-line-recurrence" v-model="fields.recurrence" :items="recurrenceItems" hide-details />
                </div>
            </div>

            <div v-if="fields.recurrence === 'moisPersonnalise'" class="su-field pj-form__narrow">
                <label for="pj-line-interval" class="su-field__label">{{ t('projections.line.interval') }}</label>
                <AppTextField
                    id="pj-line-interval"
                    v-model="fields.intervalText"
                    inputmode="numeric"
                    variant="outlined"
                    color="primary"
                    hide-details
                    :suffix="t('projections.horizon.unit')"
                />
            </div>

            <div class="pj-form__row">
                <div class="su-field">
                    <span class="su-field__label">{{
                        fields.recurrence === 'aucun' ? t('projections.line.date') : t('projections.line.firstDate')
                    }}</span>
                    <AppDatePicker v-model="fields.firstDate" :clearable="false" :aria-label="t('projections.line.firstDate')" />
                </div>
                <div v-if="fields.recurrence !== 'aucun'" class="su-field">
                    <span class="su-field__label">{{ t('projections.line.endDate') }}</span>
                    <AppDatePicker
                        v-model="endDateModel"
                        :min="fields.firstDate || undefined"
                        :placeholder="t('projections.line.noEnd')"
                        :aria-label="t('projections.line.endDate')"
                    />
                </div>
            </div>

            <p class="pj-form__preview" aria-live="polite">
                <template v-if="preview && preview.count > 0">
                    {{ t('projections.line.preview', { n: preview.count, total: money(preview.total) }, preview.count) }}
                </template>
                <template v-else-if="preview">{{ t('projections.line.previewNone') }}</template>
                <template v-else>{{ t('projections.line.previewWaiting') }}</template>
            </p>
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="store.acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="store.acting" @click="submit">
                {{ isEdit ? t('common.save') : t('projections.line.add') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.pj-form {
    display: grid;
    gap: 16px;
}

.pj-form__row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
}

.pj-form__narrow {
    max-width: 12rem;
}

.pj-form__preview {
    margin: 0;
    padding: 10px 12px;
    border: 1px solid var(--line);
    color: var(--ink);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
}

@media (max-width: 600px) {
    .pj-form__row {
        grid-template-columns: minmax(0, 1fr);
    }
}
</style>
