<script setup lang="ts">
/**
 * Alertes et calculs : seuil d'alerte des budgets, solde plancher, délai « échéance proche », mois de moyenne
 * des prévisions, jour de début du mois financier, jours de grâce des récurrences, heure d'envoi des rappels,
 * écart des scénarios des intérêts composés et durée de consommation du 3a.
 * Section « Avancé » repliée : tolérances du rapprochement à l'import. Bornes alignées sur l'API ; une valeur
 * hors bornes est signalée, puis ramenée dans les bornes en quittant le champ (et avant l'envoi).
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { clampPlanningValue, isValidPlanningValue } from '@/features/user-settings/planning';
import { PLANNING_SETTING_BOUNDS, type PlanningSettingKey, type UserSettings } from '@/features/user-settings/types';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const draft = defineModel<UserSettings>({ required: true });
const { t } = useI18n();

type Unit = 'percent' | 'days' | 'months' | 'years' | 'points' | 'hour' | 'currency' | null;
type FieldDef = { key: PlanningSettingKey; id: string; unit: Unit };

const FIELDS: FieldDef[] = [
    { key: 'budgetAlertThreshold', id: 'pref-budget-alert', unit: 'percent' },
    { key: 'lowBalanceThreshold', id: 'pref-low-balance', unit: 'currency' },
    { key: 'dueSoonDays', id: 'pref-due-soon', unit: 'days' },
    { key: 'forecastAverageMonths', id: 'pref-forecast-months', unit: 'months' },
    { key: 'financialMonthStartDay', id: 'pref-financial-month', unit: null },
    { key: 'overdueGraceDays', id: 'pref-overdue-grace', unit: 'days' },
    { key: 'reminderHour', id: 'pref-reminder-hour', unit: 'hour' },
    { key: 'compoundScenarioSpread', id: 'pref-compound-spread', unit: 'points' },
    { key: 'pillar3aSpreadYears', id: 'pref-pillar3a-years', unit: 'years' }
];

const ADVANCED_FIELDS: FieldDef[] = [
    { key: 'importDateWindowDays', id: 'pref-import-window', unit: 'days' },
    { key: 'importAmountTolerancePercent', id: 'pref-import-tolerance', unit: 'percent' }
];

function present(field: FieldDef) {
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
}

const fields = computed(() => FIELDS.map(present));
const advancedFields = computed(() => ADVANCED_FIELDS.map(present));
/** Section dépliée d'office si l'une de ses valeurs est hors bornes. */
const advancedHasError = computed(() => advancedFields.value.some((field) => field.error));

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
                <AppTextField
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
            <details class="planning-advanced is-full" :open="advancedHasError || undefined">
                <summary>{{ t('userSettings.planning.advanced') }}</summary>
                <p class="su-field__hint">{{ t('userSettings.planning.advancedHint') }}</p>
                <div class="su-settings__fields">
                    <div v-for="field in advancedFields" :key="field.key" class="su-field">
                        <label class="su-field__label" :for="field.id">{{ t(`userSettings.planning.${field.key}`) }}</label>
                        <AppTextField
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
            </details>
        </div>
    </section>
</template>

<style scoped>
.planning-advanced summary {
    cursor: pointer;
    font-weight: 600;
    margin-bottom: 8px;
}

/* Le contenu d'un <details> passe par un emplacement interne du navigateur qui remet `box-sizing` à `content-box` :
   sans cette règle, les champs hérités en `inherit` débordent (62 px au lieu de 44). */
.planning-advanced > * {
    box-sizing: border-box;
}

.planning-advanced > .su-settings__fields {
    margin-top: 16px;
}
</style>
