<script setup lang="ts">
/**
 * Modifier une projection : nom, note, horizon, date de départ et solde (0 ou saisi). La devise reste figée. Quand le
 * solde vient des comptes, la date suit la capture : elle n'est pas modifiable, et le solde reste tel quel sauf si
 * l'on choisit 0 ou un montant saisi.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppRadioButton from '@/components/shared/radio/AppRadioButton.vue';
import {
    amountToText,
    formatProjectionDate,
    horizonOf,
    parseProjectionAmount,
    previewEndDate,
    projectionFormIssue
} from '@/features/projections/format';
import { useProjectionsStore } from '@/features/projections/stores/projections-store';
import {
    PROJECTION_AMOUNT_MAX,
    PROJECTION_DESCRIPTION_MAX,
    PROJECTION_HORIZON_PRESETS,
    PROJECTION_NAME_MAX,
    type ProjectionDetail,
    type ProjectionStartBalanceRequest
} from '@/features/projections/types';
import { getErrorMessage } from '@/utils/errors/app-error';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{ modelValue: boolean; projection: ProjectionDetail | null }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { t, locale } = useI18n();
const store = useProjectionsStore();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

type BalanceChoice = 'keep' | 'zero' | 'manual';

const name = ref('');
const description = ref('');
const horizonText = ref('');
const startDate = ref('');
const balance = ref<BalanceChoice>('zero');
const amountText = ref('');
const error = ref<string | null>(null);

const fromAccounts = computed(() => props.projection?.startBalance.source === 'accounts');

watch(
    () => props.modelValue,
    (isOpen) => {
        const p = props.projection;
        if (!isOpen || !p) return;
        name.value = p.name;
        description.value = p.description ?? '';
        horizonText.value = String(p.horizonMonths);
        startDate.value = p.startDate;
        balance.value = p.startBalance.source === 'accounts' ? 'keep' : p.startBalance.source;
        amountText.value = p.startBalance.source === 'manual' ? amountToText(p.startBalance.amount) : '';
        error.value = null;
    }
);

const balanceItems = computed(() => [
    ...(fromAccounts.value ? [{ title: t('projections.edit.keepAccounts'), value: 'keep' }] : []),
    { title: t('projections.source.choice.zero'), value: 'zero' },
    { title: t('projections.source.choice.manual'), value: 'manual' }
]);

/** Repasser à 0 ou à un montant libère la date de départ. */
const dateLocked = computed(() => fromAccounts.value && balance.value === 'keep');
const endPreview = computed(() => previewEndDate(startDate.value, horizonText.value));

async function submit() {
    const p = props.projection;
    if (!p) return;
    error.value = null;
    const issue = projectionFormIssue({ name: name.value, horizonText: horizonText.value, startDate: startDate.value });
    if (issue) {
        error.value = t(`projections.issue.${issue}`);
        return;
    }
    let startBalance: ProjectionStartBalanceRequest | null = null;
    if (balance.value === 'zero') startBalance = { source: 'zero' };
    else if (balance.value === 'manual') {
        const amount = parseProjectionAmount(amountText.value);
        if (amount === null || Number.isNaN(amount) || Math.abs(amount) > PROJECTION_AMOUNT_MAX) {
            error.value = t('projections.issue.balanceInvalid');
            return;
        }
        startBalance = { source: 'manual', amount };
    }
    try {
        await store.update(p.publicId, {
            name: name.value.trim(),
            horizonMonths: horizonOf(horizonText.value) ?? p.horizonMonths,
            startDate: dateLocked.value ? p.startDate : startDate.value,
            description: description.value.trim() || null,
            startBalance
        });
        open.value = false;
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase v-model="open" :title="t('projections.edit.title')" :max-width="560" mobile-layout="fullscreen">
        <AppAlert v-if="error" type="error" class="mb-3" closable @dismiss="error = null">{{ error }}</AppAlert>

        <div class="pj-form">
            <div class="su-field">
                <label for="pj-edit-name" class="su-field__label">{{ t('projections.fields.name') }}</label>
                <AppTextField
                    id="pj-edit-name"
                    v-model="name"
                    variant="outlined"
                    color="primary"
                    hide-details
                    :maxlength="PROJECTION_NAME_MAX"
                />
            </div>

            <div class="su-field">
                <span id="pj-edit-horizon-label" class="su-field__label">{{ t('projections.fields.horizon') }}</span>
                <div class="pj-form__presets" role="group" aria-labelledby="pj-edit-horizon-label">
                    <button
                        v-for="preset in PROJECTION_HORIZON_PRESETS"
                        :key="preset"
                        type="button"
                        class="su-btn su-btn--sm"
                        :class="{ 'su-btn--ink': horizonText === String(preset) }"
                        :aria-pressed="horizonText === String(preset)"
                        @click="horizonText = String(preset)"
                    >
                        {{ t('projections.horizon.months', { n: preset }, preset) }}
                    </button>
                    <AppTextField
                        v-model="horizonText"
                        class="pj-form__horizon"
                        inputmode="numeric"
                        variant="outlined"
                        color="primary"
                        density="compact"
                        hide-details
                        :aria-label="t('projections.fields.horizonCustom')"
                        :suffix="t('projections.horizon.unit')"
                    />
                </div>
                <p class="su-field__hint">
                    {{
                        endPreview
                            ? t('projections.create.endsOn', { date: formatProjectionDate(endPreview, locale) })
                            : t('projections.fields.horizonHint')
                    }}
                </p>
            </div>

            <div class="su-field">
                <span class="su-field__label">{{ t('projections.fields.startDate') }}</span>
                <AppDatePicker
                    v-model="startDate"
                    :clearable="false"
                    :disabled="dateLocked"
                    :aria-label="t('projections.fields.startDate')"
                />
                <p v-if="dateLocked" class="su-field__hint">{{ t('projections.edit.dateLocked') }}</p>
            </div>

            <div class="su-field">
                <span class="su-field__label">{{ t('projections.fields.startBalance') }}</span>
                <AppRadioButton v-model="balance" :items="balanceItems" :aria-label="t('projections.fields.startBalance')" />
                <AppTextField
                    v-if="balance === 'manual'"
                    v-model="amountText"
                    inputmode="decimal"
                    variant="outlined"
                    color="primary"
                    hide-details
                    :aria-label="t('projections.fields.amount')"
                    :suffix="projection?.currency"
                />
            </div>

            <div class="su-field">
                <label for="pj-edit-note" class="su-field__label">{{ t('projections.fields.description') }}</label>
                <AppTextarea
                    id="pj-edit-note"
                    v-model="description"
                    variant="outlined"
                    color="primary"
                    rows="2"
                    auto-grow
                    hide-details
                    :maxlength="PROJECTION_DESCRIPTION_MAX"
                />
            </div>
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="store.acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="store.acting" @click="submit">{{ t('common.save') }}</button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.pj-form {
    display: grid;
    gap: 16px;
}

.pj-form__presets {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.pj-form__horizon {
    max-width: 8rem;
}
</style>
