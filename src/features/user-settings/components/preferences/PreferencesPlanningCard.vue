<script setup lang="ts">
/**
 * Alertes et calculs : seuil d'alerte des budgets, solde plancher, délai « échéance proche », mois de moyenne
 * des prévisions et jour de début du mois financier. Bornes alignées sur l'API ; une valeur hors bornes est
 * signalée, puis ramenée dans les bornes en quittant le champ (et avant l'envoi).
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { clampPlanningValue, isValidPlanningValue } from '@/features/user-settings/planning';
import { PLANNING_SETTING_BOUNDS, type PlanningSettingKey, type UserSettings } from '@/features/user-settings/types';

const draft = defineModel<UserSettings>({ required: true });
const { t } = useI18n();

type Unit = 'percent' | 'days' | 'months' | 'currency' | null;

const FIELDS: { key: PlanningSettingKey; id: string; unit: Unit }[] = [
    { key: 'budgetAlertThreshold', id: 'pref-budget-alert', unit: 'percent' },
    { key: 'lowBalanceThreshold', id: 'pref-low-balance', unit: 'currency' },
    { key: 'dueSoonDays', id: 'pref-due-soon', unit: 'days' },
    { key: 'forecastAverageMonths', id: 'pref-forecast-months', unit: 'months' },
    { key: 'financialMonthStartDay', id: 'pref-financial-month', unit: null }
];

const fields = computed(() =>
    FIELDS.map((field) => {
        const { min, max, decimals } = PLANNING_SETTING_BOUNDS[field.key];
        const value = draft.value[field.key];
        return {
            ...field,
            min,
            max,
            step: decimals ? 1 / 10 ** decimals : 1,
            suffix:
                field.unit === 'currency'
                    ? draft.value.defaultCurrency
                    : field.unit
                      ? t(`userSettings.planning.units.${field.unit}`)
                      : undefined,
            hint: t(`userSettings.planning.${field.key}Hint`, { min, max, currency: draft.value.defaultCurrency }),
            error: isValidPlanningValue(field.key, value) ? undefined : t('userSettings.planning.outOfRange', { min, max })
        };
    })
);

function onBlur(key: PlanningSettingKey) {
    draft.value[key] = clampPlanningValue(key, draft.value[key]);
}
</script>

<template>
    <section class="su-settings">
        <div class="su-settings__lead">
            <h2>{{ t('userSettings.planning.title') }}</h2>
            <p>{{ t('userSettings.planning.subtitle') }}</p>
        </div>
        <div class="su-settings__fields">
            <div v-for="field in fields" :key="field.key" class="su-field">
                <label class="su-field__label" :for="field.id">{{ t(`userSettings.planning.${field.key}`) }}</label>
                <v-text-field
                    :id="field.id"
                    v-model.number="draft[field.key]"
                    type="number"
                    :min="field.min"
                    :max="field.max"
                    :step="field.step"
                    :suffix="field.suffix"
                    variant="outlined"
                    :hide-details="!field.error"
                    :error-messages="field.error"
                    @blur="onBlur(field.key)"
                />
                <p class="su-field__hint">{{ field.hint }}</p>
            </div>
        </div>
    </section>
</template>
