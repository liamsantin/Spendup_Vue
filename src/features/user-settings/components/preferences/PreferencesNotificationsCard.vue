<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import type { UserSettings } from '@/features/user-settings/types';

const draft = defineModel<UserSettings>({ required: true });
const { t } = useI18n();

const digestItems = computed(() => [
    { title: t('userSettings.notifications.digest.none'), value: 'none' },
    { title: t('userSettings.notifications.digest.daily'), value: 'daily' },
    { title: t('userSettings.notifications.digest.weekly'), value: 'weekly' }
]);

type SwitchKey =
    | 'emailSecurityAlerts'
    | 'emailFriendRequest'
    | 'emailFinancialAlerts'
    | 'emailCalendar'
    | 'emailExchange'
    | 'emailContract'
    | 'pushNotifications'
    | 'pushSecurityAlerts'
    | 'pushFriendRequest'
    | 'pushFinancialAlerts'
    | 'pushCalendar'
    | 'pushExchange'
    | 'pushContract';

const emailSwitches: SwitchKey[] = [
    'emailSecurityAlerts',
    'emailFriendRequest',
    'emailFinancialAlerts',
    'emailCalendar',
    'emailExchange',
    'emailContract'
];
const pushSwitches: SwitchKey[] = [
    'pushNotifications',
    'pushSecurityAlerts',
    'pushFriendRequest',
    'pushFinancialAlerts',
    'pushCalendar',
    'pushExchange',
    'pushContract'
];

/** Premier rappel de résiliation d'un contrat (roadmap Contrats, phase 3). */
const CONTRACT_REMINDER_DAYS = [7, 14, 30, 45, 60, 90];
const contractReminderItems = computed(() =>
    CONTRACT_REMINDER_DAYS.map((days) => ({
        title: t('userSettings.notifications.contractReminderDaysItem', { n: days }, days),
        value: days
    }))
);

/** Heures calmes : 22 h → 7 h à l'activation ; désactivées, les deux heures sont nulles. */
const QUIET_DEFAULT = { start: 22, end: 7 };
const hourItems = Array.from({ length: 24 }, (_, hour) => ({ title: `${String(hour).padStart(2, '0')}:00`, value: hour }));
const quietEnabled = computed({
    get: () => draft.value.quietHoursStart !== null && draft.value.quietHoursEnd !== null,
    set: (enabled: boolean | null) => {
        draft.value.quietHoursStart = enabled ? QUIET_DEFAULT.start : null;
        draft.value.quietHoursEnd = enabled ? QUIET_DEFAULT.end : null;
    }
});
const quietSameHours = computed(() => quietEnabled.value && draft.value.quietHoursStart === draft.value.quietHoursEnd);
</script>

<template>
    <section class="su-settings">
        <div class="su-settings__lead">
            <h2>{{ t('userSettings.notifications.title') }}</h2>
            <p>{{ t('userSettings.notifications.subtitle') }}</p>
        </div>
        <div class="su-settings__fields">
            <div class="su-field">
                <span class="su-field__label">{{ t('userSettings.notifications.emailSection') }}</span>
                <div class="su-switch-row" v-for="key in emailSwitches" :key="key">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" :for="`pref-notif-${key}`">{{ t(`userSettings.notifications.${key}`) }}</label>
                    </div>
                    <AppSwitch :id="`pref-notif-${key}`" v-model="draft[key]" />
                </div>
            </div>
            <div class="su-field">
                <span class="su-field__label">{{ t('userSettings.notifications.pushSection') }}</span>
                <div class="su-switch-row" v-for="key in pushSwitches" :key="key">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" :for="`pref-notif-${key}`">{{ t(`userSettings.notifications.${key}`) }}</label>
                    </div>
                    <AppSwitch :id="`pref-notif-${key}`" v-model="draft[key]" />
                </div>
            </div>
            <div class="su-field">
                <label class="su-field__label" for="pref-notif-contract-days">{{
                    t('userSettings.notifications.contractReminderDays')
                }}</label>
                <AppSelect
                    id="pref-notif-contract-days"
                    v-model="draft.contractReminderDays"
                    :items="contractReminderItems"
                    item-title="title"
                    item-value="value"
                    :label="t('userSettings.notifications.contractReminderDays')"
                    hide-details
                />
                <p class="su-field__hint">{{ t('userSettings.notifications.contractReminderDaysHint') }}</p>
            </div>
            <div class="su-field">
                <div class="su-switch-row">
                    <div class="su-switch-row__text">
                        <label class="su-switch-row__label" for="pref-notif-quiet">{{ t('userSettings.notifications.quietHours') }}</label>
                    </div>
                    <AppSwitch id="pref-notif-quiet" v-model="quietEnabled" />
                </div>
                <div v-if="quietEnabled" class="d-flex ga-2">
                    <AppSelect
                        id="pref-notif-quiet-start"
                        v-model="draft.quietHoursStart"
                        :items="hourItems"
                        item-title="title"
                        item-value="value"
                        :label="t('userSettings.notifications.quietHoursStart')"
                        hide-details
                    />
                    <AppSelect
                        id="pref-notif-quiet-end"
                        v-model="draft.quietHoursEnd"
                        :items="hourItems"
                        item-title="title"
                        item-value="value"
                        :label="t('userSettings.notifications.quietHoursEnd')"
                        hide-details
                    />
                </div>
                <p class="su-field__hint">
                    {{ quietSameHours ? t('userSettings.notifications.quietHoursSame') : t('userSettings.notifications.quietHoursHint') }}
                </p>
            </div>
            <div class="su-field">
                <label class="su-field__label" for="pref-notif-digest">{{ t('userSettings.notifications.digestFrequency') }}</label>
                <AppSelect
                    id="pref-notif-digest"
                    v-model="draft.notificationDigestFrequency"
                    :items="digestItems"
                    item-title="title"
                    item-value="value"
                    :label="t('userSettings.notifications.digestFrequency')"
                    hide-details
                />
            </div>
        </div>
    </section>
</template>
