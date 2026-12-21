<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { clampPlanningValue, isValidPlanningValue } from '@/features/user-settings/planning';
import {
    DASHBOARD_WIDGETS,
    HOME_PAGES,
    PLANNING_SETTING_BOUNDS,
    type DashboardWidget,
    type UserSettings
} from '@/features/user-settings/types';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const draft = defineModel<UserSettings>({ required: true });
const { t } = useI18n();

type LayoutKey = 'dashboardItemCount' | 'dashboardUpcomingDays';

const homePageItems = computed(() => HOME_PAGES.map((page) => ({ title: t(`userSettings.dashboard.homePages.${page}`), value: page })));

/** Nombre d'éléments par liste et horizon des échéances : bornes de l'API, ramenés dans les bornes en quittant le champ. */
const layoutFields = computed(() =>
    (
        [
            { key: 'dashboardItemCount', id: 'pref-dashboard-items', unit: null },
            { key: 'dashboardUpcomingDays', id: 'pref-dashboard-upcoming', unit: 'days' }
        ] as const
    ).map((field) => {
        const { min, max } = PLANNING_SETTING_BOUNDS[field.key];
        return {
            ...field,
            min,
            max,
            suffix: field.unit ? t('userSettings.planning.units.days') : undefined,
            hint: t(`userSettings.dashboard.${field.key}Hint`, { min, max }),
            error: isValidPlanningValue(field.key, draft.value[field.key]) ? undefined : t('userSettings.planning.outOfRange', { min, max })
        };
    })
);

function onLayoutBlur(key: LayoutKey) {
    draft.value[key] = clampPlanningValue(key, draft.value[key]);
}

function isWidgetVisible(widget: DashboardWidget): boolean {
    return !draft.value.dashboardHiddenWidgets.includes(widget);
}

function setWidgetVisible(widget: DashboardWidget, visible: boolean | null) {
    const hidden = draft.value.dashboardHiddenWidgets.filter((id) => id !== widget);
    draft.value.dashboardHiddenWidgets = visible ? hidden : [...hidden, widget];
}

const dashboardViewItems = computed(() => [
    { title: t('userSettings.dashboard.views.overview'), value: 'overview' },
    { title: t('userSettings.dashboard.views.budget'), value: 'budget' },
    { title: t('userSettings.dashboard.views.transactions'), value: 'transactions' }
]);
</script>

<template>
    <section class="su-settings">
        <div class="su-settings__lead">
            <h2>{{ t('userSettings.dashboard.title') }}</h2>
            <p>{{ t('userSettings.dashboard.subtitle') }}</p>
        </div>
        <div class="su-settings__fields">
            <div class="su-field">
                <label class="su-field__label" for="pref-dashboard-view">{{ t('userSettings.dashboard.defaultView') }}</label>
                <AppSelect
                    id="pref-dashboard-view"
                    v-model="draft.defaultDashboardView"
                    :items="dashboardViewItems"
                    item-title="title"
                    item-value="value"
                    :label="t('userSettings.dashboard.defaultView')"
                    hide-details
                />
            </div>
            <div class="su-field">
                <label class="su-field__label" for="pref-home-page">{{ t('userSettings.dashboard.homePage') }}</label>
                <AppSelect
                    id="pref-home-page"
                    v-model="draft.homePage"
                    :items="homePageItems"
                    item-title="title"
                    item-value="value"
                    :label="t('userSettings.dashboard.homePage')"
                    hide-details
                />
                <p class="su-field__hint">{{ t('userSettings.dashboard.homePageHint') }}</p>
            </div>
            <div class="is-full">
                <div class="su-switch-row">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" for="pref-show-balance">{{ t('userSettings.dashboard.showBalance') }}</label>
                    </div>
                    <AppSwitch id="pref-show-balance" v-model="draft.showBalanceOnDashboard" />
                </div>
                <div class="su-switch-row">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" for="pref-hide-sensitive">{{
                            t('userSettings.dashboard.hideSensitiveAmounts')
                        }}</label>
                    </div>
                    <AppSwitch id="pref-hide-sensitive" v-model="draft.hideSensitiveAmounts" />
                </div>
            </div>
            <div v-for="field in layoutFields" :key="field.key" class="su-field">
                <label class="su-field__label" :for="field.id">{{ t(`userSettings.dashboard.${field.key}`) }}</label>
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
                    @blur="onLayoutBlur(field.key)"
                />
                <p class="su-field__hint">{{ field.hint }}</p>
            </div>
            <div class="is-full">
                <p class="su-field__label">{{ t('userSettings.dashboard.widgets') }}</p>
                <div v-for="widget in DASHBOARD_WIDGETS" :key="widget" class="su-switch-row">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" :for="`pref-widget-${widget}`">{{
                            t(`userSettings.dashboard.widgetNames.${widget}`)
                        }}</label>
                    </div>
                    <AppSwitch
                        :id="`pref-widget-${widget}`"
                        :model-value="isWidgetVisible(widget)"
                        @update:model-value="setWidgetVisible(widget, $event)"
                    />
                </div>
            </div>
        </div>
    </section>
</template>
