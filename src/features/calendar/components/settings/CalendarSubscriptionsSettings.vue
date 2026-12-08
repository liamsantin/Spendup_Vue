<script setup lang="ts">
/**
 * Abonnements entrants (phase 6) : jours fériés d'un canton (calculés par Spend.Up, sans appel extérieur) ou flux ICS
 * externe (agenda pro, vacances scolaires…) récupéré et actualisé par le serveur. Chaque abonnement a son calendrier en
 * lecture seule. L'adresse d'un flux n'est jamais relue (elle peut être secrète) : seul son hôte est affiché.
 */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { calendarApi } from '@/features/calendar/api';
import {
    DEFAULT_REFRESH_MINUTES,
    MAX_SUBSCRIPTIONS,
    REFRESH_CHOICES,
    SWISS_CANTONS,
    isValidSubscriptionUrl
} from '@/features/calendar/subscriptions';
import type { CalendarSubscription } from '@/features/calendar/types';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { getErrorMessage } from '@/utils/errors/app-error';

const { t, locale } = useI18n();

const items = ref<CalendarSubscription[]>([]);
const loading = ref(true);
const busy = ref(false);
const error = ref<string | null>(null);

const kind = ref<'holidays' | 'ics'>('holidays');
const canton = ref('');
const url = ref('');
const name = ref('');
const refreshMinutes = ref<number>(DEFAULT_REFRESH_MINUTES);
const toDelete = ref<CalendarSubscription | null>(null);

const atLimit = computed(() => items.value.length >= MAX_SUBSCRIPTIONS);
const kindItems = computed(() => [
    { title: t('calendarPage.settings.subscriptions.kindHolidays'), value: 'holidays' },
    { title: t('calendarPage.settings.subscriptions.kindIcs'), value: 'ics' }
]);
const cantonItems = computed(() => SWISS_CANTONS.map((code) => ({ title: code, value: code })));
const refreshItems = computed(() => REFRESH_CHOICES.map((value) => ({ title: refreshLabel(value), value })));
const urlValid = computed(() => isValidSubscriptionUrl(url.value));
const canCreate = computed(() => !busy.value && !atLimit.value && (kind.value === 'holidays' ? !!canton.value : urlValid.value));
const deleteOpen = computed({
    get: () => toDelete.value != null,
    set: (value: boolean) => {
        if (!value) toDelete.value = null;
    }
});

function refreshLabel(minutes: number): string {
    if (minutes % 1440 === 0) {
        const days = minutes / 1440;
        return days === 7
            ? t('calendarPage.settings.subscriptions.weekly')
            : t('calendarPage.settings.subscriptions.everyDays', { n: days }, days);
    }

    const hours = minutes / 60;
    return t('calendarPage.settings.subscriptions.everyHours', { n: hours }, hours);
}

function formatDateTime(iso: string): string {
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}

function meta(item: CalendarSubscription): string {
    const parts = [
        item.kind === 'holidays' ? t('calendarPage.settings.subscriptions.holidaysOf', { canton: item.canton ?? '' }) : (item.host ?? '')
    ];
    parts.push(t('calendarPage.settings.subscriptions.events', { n: item.eventCount }, item.eventCount));
    if (item.kind === 'ics') parts.push(refreshLabel(item.refreshMinutes));
    if (item.lastFetchedAt) parts.push(t('calendarPage.settings.subscriptions.lastSync', { date: formatDateTime(item.lastFetchedAt) }));
    return parts.filter(Boolean).join(' · ');
}

function replace(saved: CalendarSubscription) {
    items.value = items.value.map((item) => (item.calendarId === saved.calendarId ? saved : item));
}

async function reload() {
    try {
        items.value = (await calendarApi.subscriptions()).items;
    } catch (e) {
        error.value = getErrorMessage(e);
    }
}

async function run(action: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = null;
    try {
        await action();
    } catch (e) {
        error.value = getErrorMessage(e) || t('calendarPage.settings.subscriptions.error');
    } finally {
        busy.value = false;
    }
}

function create() {
    if (!canCreate.value) return;
    return run(async () => {
        const created = await calendarApi.createSubscription(
            kind.value === 'holidays'
                ? { kind: 'holidays', canton: canton.value, name: name.value.trim() || undefined }
                : { kind: 'ics', url: url.value.trim(), name: name.value.trim() || undefined, refreshMinutes: refreshMinutes.value }
        );
        items.value = [...items.value, created];
        url.value = '';
        name.value = '';
        canton.value = '';
    });
}

function refresh(item: CalendarSubscription) {
    return run(async () => replace(await calendarApi.refreshSubscription(item.calendarId)));
}

function setEnabled(item: CalendarSubscription, value: boolean) {
    return run(async () => replace(await calendarApi.updateSubscription(item.calendarId, { isEnabled: value })));
}

function setRefresh(item: CalendarSubscription, value: number) {
    return run(async () => replace(await calendarApi.updateSubscription(item.calendarId, { refreshMinutes: value })));
}

function remove() {
    const item = toDelete.value;
    if (!item) return;
    return run(async () => {
        await calendarApi.deleteSubscription(item.calendarId);
        items.value = items.value.filter((s) => s.calendarId !== item.calendarId);
        toDelete.value = null;
    });
}

onMounted(async () => {
    await reload();
    loading.value = false;
});
</script>

<template>
    <section v-if="!loading" class="su-settings cal-subs">
        <div class="su-settings__lead">
            <h2>{{ t('calendarPage.settings.subscriptions.title') }}</h2>
            <p>{{ t('calendarPage.settings.subscriptions.hint') }}</p>
        </div>
        <div class="su-settings__fields">
            <p v-if="error" class="cal-subs__error is-full" role="alert">{{ error }}</p>

            <form class="cal-subs__create is-full" data-test="subscription-create" @submit.prevent="create">
                <AppSelect
                    v-model="kind"
                    :items="kindItems"
                    item-title="title"
                    item-value="value"
                    :label="t('calendarPage.settings.subscriptions.kind')"
                    :disabled="busy || atLimit"
                    hide-details
                />
                <AppSelect
                    v-if="kind === 'holidays'"
                    v-model="canton"
                    :items="cantonItems"
                    item-title="title"
                    item-value="value"
                    :label="t('calendarPage.settings.subscriptions.canton')"
                    :disabled="busy || atLimit"
                    hide-details
                />
                <template v-else>
                    <input
                        v-model="url"
                        class="su-input cal-subs__url"
                        type="url"
                        inputmode="url"
                        maxlength="1000"
                        autocomplete="off"
                        placeholder="https://… / webcal://…"
                        :aria-label="t('calendarPage.settings.subscriptions.url')"
                        :aria-invalid="!!url && !urlValid"
                        :disabled="busy || atLimit"
                    />
                    <AppSelect
                        v-model="refreshMinutes"
                        :items="refreshItems"
                        item-title="title"
                        item-value="value"
                        :label="t('calendarPage.settings.subscriptions.refresh')"
                        :disabled="busy || atLimit"
                        hide-details
                    />
                </template>
                <input
                    v-model="name"
                    class="su-input"
                    maxlength="100"
                    :placeholder="t('calendarPage.settings.subscriptions.namePlaceholder')"
                    :aria-label="t('calendarPage.settings.subscriptions.name')"
                    :disabled="busy || atLimit"
                />
                <button type="submit" class="su-btn" :disabled="!canCreate">
                    {{ t('calendarPage.settings.subscriptions.create') }}
                </button>
            </form>
            <p class="cal-subs__hint is-full">
                {{
                    kind === 'holidays'
                        ? t('calendarPage.settings.subscriptions.holidaysHint')
                        : t('calendarPage.settings.subscriptions.icsHint')
                }}
            </p>
            <p v-if="atLimit" class="cal-subs__hint is-full">
                {{ t('calendarPage.settings.subscriptions.limit', { n: MAX_SUBSCRIPTIONS }) }}
            </p>

            <ul v-if="items.length" class="cal-list is-full">
                <li v-for="item in items" :key="item.calendarId" class="cal-list__item" :data-subscription="item.calendarId">
                    <span class="cal-list__main">
                        <span class="cal-list__title">
                            <span v-if="item.color" class="cal-subs__dot" :style="{ background: item.color }" aria-hidden="true" />
                            {{ item.name }}
                        </span>
                        <span class="cal-list__meta">{{ meta(item) }}</span>
                        <span v-if="item.lastError" class="cal-subs__error" data-test="subscription-error">
                            {{ t('calendarPage.settings.subscriptions.failed', { error: item.lastError }) }}
                        </span>
                    </span>
                    <span class="cal-subs__actions">
                        <AppSelect
                            v-if="item.kind === 'ics'"
                            class="cal-subs__refresh"
                            :model-value="item.refreshMinutes"
                            :items="refreshItems"
                            item-title="title"
                            item-value="value"
                            :label="t('calendarPage.settings.subscriptions.refresh')"
                            :disabled="busy"
                            hide-details
                            @update:model-value="setRefresh(item, Number($event))"
                        />
                        <label class="cal-subs__toggle">
                            <span>{{ t('calendarPage.settings.subscriptions.enabled') }}</span>
                            <AppSwitch :model-value="item.isEnabled" :disabled="busy" @update:model-value="setEnabled(item, !!$event)" />
                        </label>
                        <button type="button" class="su-btn su-btn--ghost" :disabled="busy" @click="refresh(item)">
                            {{ t('calendarPage.settings.subscriptions.refreshNow') }}
                        </button>
                        <button type="button" class="su-btn su-btn--ghost" :disabled="busy" @click="toDelete = item">
                            {{ t('calendarPage.settings.subscriptions.delete') }}
                        </button>
                    </span>
                </li>
            </ul>
            <p v-else class="cal-subs__hint is-full">{{ t('calendarPage.settings.subscriptions.empty') }}</p>
        </div>

        <AppConfirmationModal
            v-model="deleteOpen"
            :title="t('calendarPage.settings.subscriptions.deleteTitle')"
            :message="t('calendarPage.settings.subscriptions.deleteBody', { name: toDelete?.name ?? '' })"
            :confirm-label="t('calendarPage.settings.subscriptions.delete')"
            confirm-color="error"
            :loading="busy"
            @confirm="remove"
        />
    </section>
</template>

<style scoped>
.cal-subs__create {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
}

.cal-subs__create .su-input {
    flex: 1 1 200px;
    min-width: 0;
}

.cal-subs__url {
    flex-basis: 320px !important;
}

.cal-subs__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.cal-subs__refresh {
    min-width: 160px;
}

.cal-subs__toggle {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
}

.cal-subs__dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    border-radius: 50%;
}

.cal-subs__hint {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.cal-subs__error {
    margin: 0;
    color: var(--danger, #9b2c2c);
    font-size: 13px;
}
</style>
