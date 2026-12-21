<script setup lang="ts">
/**
 * Affichage et listes : centimes, filtres gardés, éléments par page, durée des messages et période des graphiques de
 * patrimoine. Bornes alignées sur l'API ; une valeur hors bornes est ramenée dans les bornes en quittant le champ.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { clampPlanningValue, isValidPlanningValue } from '@/features/user-settings/planning';
import { PLANNING_SETTING_BOUNDS, type UserSettings } from '@/features/user-settings/types';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const draft = defineModel<UserSettings>({ required: true });
const { t } = useI18n();

type DisplayKey = 'listPageSize' | 'messageDurationPercent' | 'netWorthChartMonths';

const FIELDS: { key: DisplayKey; id: string; unit: 'percent' | 'months' | null }[] = [
    { key: 'listPageSize', id: 'pref-list-page-size', unit: null },
    { key: 'messageDurationPercent', id: 'pref-message-duration', unit: 'percent' },
    { key: 'netWorthChartMonths', id: 'pref-net-worth-months', unit: 'months' }
];

const fields = computed(() =>
    FIELDS.map((field) => {
        const { min, max } = PLANNING_SETTING_BOUNDS[field.key];
        return {
            ...field,
            min,
            max,
            suffix: field.unit ? t(`userSettings.planning.units.${field.unit}`) : undefined,
            hint: t(`userSettings.display.${field.key}Hint`, { min, max }),
            error: isValidPlanningValue(field.key, draft.value[field.key]) ? undefined : t('userSettings.planning.outOfRange', { min, max })
        };
    })
);

function onBlur(key: DisplayKey) {
    draft.value[key] = clampPlanningValue(key, draft.value[key]);
}
</script>

<template>
    <section class="su-settings">
        <div class="su-settings__lead">
            <h2>{{ t('userSettings.display.title') }}</h2>
            <p>{{ t('userSettings.display.subtitle') }}</p>
        </div>
        <div class="su-settings__fields">
            <div class="is-full">
                <div class="su-switch-row">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" for="pref-show-cents">{{ t('userSettings.display.showCents') }}</label>
                        <p class="su-field__hint">{{ t('userSettings.display.showCentsHint') }}</p>
                    </div>
                    <AppSwitch id="pref-show-cents" v-model="draft.showCents" />
                </div>
                <div class="su-switch-row">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" for="pref-remember-filters">{{
                            t('userSettings.display.rememberListFilters')
                        }}</label>
                        <p class="su-field__hint">{{ t('userSettings.display.rememberListFiltersHint') }}</p>
                    </div>
                    <AppSwitch id="pref-remember-filters" v-model="draft.rememberListFilters" />
                </div>
            </div>
            <div v-for="field in fields" :key="field.key" class="su-field">
                <label class="su-field__label" :for="field.id">{{ t(`userSettings.display.${field.key}`) }}</label>
                <AppTextField
                    :id="field.id"
                    v-model.number="draft[field.key]"
                    type="number"
                    :min="field.min"
                    :max="field.max"
                    :step="1"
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
