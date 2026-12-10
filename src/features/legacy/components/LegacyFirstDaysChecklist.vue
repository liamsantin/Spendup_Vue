<script setup lang="ts">
/**
 * Liste « premiers jours » partagée (phase 7) d'un dossier ouvert pour décès : chaque proche qui y a accès coche une
 * démarche quand elle est faite ; le serveur garde quoi, par qui et quand, jamais de texte libre. La liste elle-même est
 * générée sur l'appareil à partir des parties du dossier (`buildLegacyFirstDays`).
 */
defineOptions({ name: 'LegacyFirstDaysChecklist' });

import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { LegacyTask } from '@/features/legacy/contacts';
import { formatLegacyDate } from '@/features/legacy/format';
import { buildLegacyFirstDays, type LegacyFirstDayKey } from '@/features/legacy/print/first-days';
import { useLegacyContactsStore } from '@/features/legacy/stores/legacy-contacts-store';
import type { LegacyItem } from '@/features/legacy/types';

const props = defineProps<{ publicId: string; items: readonly LegacyItem[] }>();
/** Liste partagée, remontée pour l'impression et l'export pour le notaire. */
const tasks = defineModel<LegacyTask[]>('tasks', { default: () => [] });

const { t, locale } = useI18n();
const store = useLegacyContactsStore();
const busy = ref<LegacyFirstDayKey | null>(null);
const failed = ref(false);

const days = computed(() => buildLegacyFirstDays(props.items));
const byKey = computed(() => new Map(tasks.value.map((task) => [task.task, task])));

onMounted(async () => {
    try {
        tasks.value = await store.listTasks(props.publicId);
    } catch {
        failed.value = true;
    }
});

async function toggle(key: LegacyFirstDayKey, done: boolean): Promise<void> {
    busy.value = key;
    try {
        tasks.value = await store.setTask(props.publicId, key, done);
        failed.value = false;
    } catch {
        failed.value = true;
    } finally {
        busy.value = null;
    }
}

function status(task: LegacyTask): string {
    const date = formatLegacyDate(task.doneAt, locale.value);
    if (task.doneByMe) return t('legacyPage.firstDays.checklist.doneByMe', { date });
    if (!task.doneBy) return t('legacyPage.firstDays.checklist.doneByErased', { date });
    return t('legacyPage.firstDays.checklist.doneBy', { date, name: task.doneBy });
}
</script>

<template>
    <section class="legacy-checklist" data-test="legacy-checklist">
        <h3>{{ t('legacyPage.firstDays.checklist.title') }}</h3>
        <p class="legacy-checklist__intro">{{ t('legacyPage.firstDays.checklist.intro') }}</p>
        <p v-if="failed && store.error" class="legacy-checklist__error" data-test="legacy-checklist-error">{{ store.error }}</p>
        <ul class="legacy-checklist__list">
            <li v-for="day in days" :key="day.key" :data-test="`legacy-checklist-${day.key}`">
                <label class="legacy-checklist__row">
                    <input
                        type="checkbox"
                        :checked="byKey.has(day.key)"
                        :disabled="busy !== null"
                        :data-test="`legacy-checklist-toggle-${day.key}`"
                        @change="toggle(day.key, ($event.target as HTMLInputElement).checked)"
                    />
                    <span>
                        <strong>{{ t(`legacyPage.firstDays.items.${day.key}.title`) }}</strong>
                        <span> — {{ t(`legacyPage.firstDays.items.${day.key}.text`) }}</span>
                        <small v-if="byKey.get(day.key)" class="legacy-checklist__status" :data-test="`legacy-checklist-status-${day.key}`">
                            {{ status(byKey.get(day.key)!) }}
                        </small>
                    </span>
                </label>
            </li>
        </ul>
    </section>
</template>

<style scoped>
.legacy-checklist {
    margin: 16px 0;
}

.legacy-checklist h3 {
    margin: 0 0 4px;
    font-size: 15px;
}

.legacy-checklist__intro {
    margin: 0 0 10px;
    color: var(--gray);
    font-size: 14px;
}

.legacy-checklist__error {
    color: var(--danger, #b00020);
    font-size: 14px;
}

.legacy-checklist__list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
}

.legacy-checklist__row {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
    cursor: pointer;
}

.legacy-checklist__row input {
    margin-top: 3px;
}

.legacy-checklist__status {
    display: block;
    margin-top: 2px;
    color: var(--gray);
}
</style>
