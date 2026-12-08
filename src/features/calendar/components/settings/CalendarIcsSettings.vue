<script setup lang="ts">
/**
 * Export et import `.ics` (phase 6) : télécharger un calendrier, importer un fichier dans un calendrier
 * (UID déjà connu ignoré, 1 Mo et 500 événements au plus). Calendriers possibles : les siens et ceux de la famille.
 */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { calendarApi } from '@/features/calendar/api';
import { ICS_IMPORT_MAX_CHARS, icsFileName, saveBlob } from '@/features/calendar/feeds';
import { isSubscriptionCalendar } from '@/features/calendar/subscriptions';
import type { CalendarIcsImportResult, CalendarInfo } from '@/features/calendar/types';
import { getErrorMessage } from '@/utils/errors/app-error';
import { vAnnounce } from '@/app/a11y/announcer';

const { t } = useI18n();

const calendars = ref<CalendarInfo[]>([]);
const loading = ref(true);
const busy = ref(false);
const error = ref<string | null>(null);

const exportId = ref('');
const importId = ref('');
const file = ref<File | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const result = ref<CalendarIcsImportResult | null>(null);

/** L'API n'accepte que les calendriers dont on est propriétaire et les calendriers Famille du foyer, hors abonnements (lecture seule). */
const usable = computed(() => calendars.value.filter((c) => (c.isOwner || c.calendarType === 'famille') && !isSubscriptionCalendar(c)));
const items = computed(() => usable.value.map((c) => ({ title: c.name, value: c.publicId })));

async function run(action: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = null;
    try {
        await action();
    } catch (e) {
        error.value = getErrorMessage(e) || t('calendarPage.settings.ics.error');
    } finally {
        busy.value = false;
    }
}

function exportCalendar() {
    const calendar = usable.value.find((c) => c.publicId === exportId.value);
    if (!calendar) return;
    return run(async () => {
        saveBlob(await calendarApi.exportCalendarIcs(calendar.publicId), icsFileName(calendar.name));
    });
}

function onFile(event: Event) {
    file.value = (event.target as HTMLInputElement).files?.[0] ?? null;
    result.value = null;
    error.value = null;
}

function importFile() {
    const chosen = file.value;
    if (!chosen || !importId.value) return;
    return run(async () => {
        const text = await chosen.text();
        if (!text.trim() || text.length > ICS_IMPORT_MAX_CHARS) {
            error.value = t('calendarPage.settings.ics.tooBig');
            return;
        }
        result.value = await calendarApi.importIcs(importId.value, text);
        file.value = null;
        if (fileInput.value) fileInput.value.value = '';
    });
}

onMounted(async () => {
    try {
        calendars.value = (await calendarApi.calendars()).items;
        const first = usable.value[0]?.publicId ?? '';
        exportId.value = first;
        importId.value = first;
    } catch (e) {
        error.value = getErrorMessage(e);
    }
    loading.value = false;
});
</script>

<template>
    <section v-if="!loading" class="su-settings cal-ics">
        <div class="su-settings__lead">
            <h2>{{ t('calendarPage.settings.ics.title') }}</h2>
            <p>{{ t('calendarPage.settings.ics.hint') }}</p>
        </div>
        <div class="su-settings__fields">
            <p v-if="error" class="cal-ics__error is-full" role="alert">{{ error }}</p>
            <p v-if="!items.length" class="cal-ics__hint is-full">{{ t('calendarPage.settings.ics.noCalendar') }}</p>

            <template v-else>
                <div class="cal-ics__block is-full" data-test="ics-export">
                    <h3>{{ t('calendarPage.settings.ics.exportTitle') }}</h3>
                    <div class="cal-ics__row">
                        <AppSelect
                            v-model="exportId"
                            :items="items"
                            item-title="title"
                            item-value="value"
                            :label="t('calendarPage.settings.ics.calendar')"
                            :disabled="busy"
                            hide-details
                        />
                        <button type="button" class="su-btn" :disabled="busy || !exportId" @click="exportCalendar">
                            {{ t('calendarPage.settings.ics.export') }}
                        </button>
                    </div>
                </div>

                <form class="cal-ics__block is-full" data-test="ics-import" @submit.prevent="importFile">
                    <h3>{{ t('calendarPage.settings.ics.importTitle') }}</h3>
                    <p class="cal-ics__hint">{{ t('calendarPage.settings.ics.importHint') }}</p>
                    <div class="cal-ics__row">
                        <AppSelect
                            v-model="importId"
                            :items="items"
                            item-title="title"
                            item-value="value"
                            :label="t('calendarPage.settings.ics.target')"
                            :disabled="busy"
                            hide-details
                        />
                        <input
                            ref="fileInput"
                            type="file"
                            accept=".ics,text/calendar"
                            class="cal-ics__file"
                            :aria-label="t('calendarPage.settings.ics.file')"
                            :disabled="busy"
                            @change="onFile"
                        />
                        <button type="submit" class="su-btn" :disabled="busy || !file || !importId">
                            {{ t('calendarPage.settings.ics.import') }}
                        </button>
                    </div>
                    <div v-if="result" v-announce class="cal-ics__result" data-test="ics-result">
                        <p>{{ t('calendarPage.settings.ics.created', { n: result.created }, result.created) }}</p>
                        <p v-if="result.skipped">{{ t('calendarPage.settings.ics.skipped', { n: result.skipped }, result.skipped) }}</p>
                        <template v-if="result.errors.length">
                            <p>{{ t('calendarPage.settings.ics.errors', { n: result.errors.length }, result.errors.length) }}</p>
                            <ul>
                                <li v-for="(line, i) in result.errors" :key="i">{{ line }}</li>
                            </ul>
                        </template>
                    </div>
                </form>
            </template>
        </div>
    </section>
</template>

<style scoped>
.cal-ics__block h3 {
    margin: 0 0 6px;
    font-size: 15px;
}

.cal-ics__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-top: 6px;
}

.cal-ics__row > :first-child {
    flex: 1 1 200px;
    min-width: 0;
}

.cal-ics__file {
    flex: 1 1 200px;
    min-width: 0;
    font-size: 14px;
}

.cal-ics__result {
    margin-top: 10px;
    font-size: 14px;
}

.cal-ics__result p {
    margin: 0;
}

.cal-ics__result ul {
    margin: 4px 0 0;
    padding-left: 18px;
    color: var(--gray);
    font-size: 13px;
}

.cal-ics__hint {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.cal-ics__error {
    margin: 0;
    color: var(--danger, #9b2c2c);
    font-size: 14px;
}
</style>
