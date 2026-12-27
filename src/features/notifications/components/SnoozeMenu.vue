<script setup lang="ts">
/** « Reporter » une notification : demain, dans 3 jours ou la semaine prochaine ; le bandeau permet de se raviser. */
defineOptions({ name: 'SnoozeMenu' });

import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { AlarmSnoozeIcon } from 'vue-tabler-icons';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import { formatSnoozeReturn } from '@/features/notifications/format';
import { useNotificationsStore } from '@/features/notifications/stores/notifications-store';
import { SNOOZE_DELAYS, type AppNotification, type SnoozeDelay } from '@/features/notifications/types';
import { showUndo } from '@/features/undo/undo';

const props = defineProps<{ item: AppNotification }>();

const { t, locale } = useI18n();
const store = useNotificationsStore();
const busy = ref(false);

async function snooze(delay: SnoozeDelay) {
    const { id } = props.item;
    busy.value = true;
    try {
        const { snoozedUntil } = await store.snooze(id, delay);
        showUndo({
            text: t('notificationsPage.snooze.done', { date: formatSnoozeReturn(snoozedUntil, locale.value) }),
            undo: () => store.unsnooze(id)
        });
    } catch {
        // store.error
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <AppMenu location="bottom end" :offset="4">
        <template #activator="{ props: menuProps }">
            <button
                v-bind="menuProps"
                type="button"
                class="su-orb snooze-menu"
                :disabled="busy"
                :aria-label="t('notificationsPage.snooze.labelFor', { title: item.title })"
                :title="t('notificationsPage.snooze.label')"
            >
                <AlarmSnoozeIcon :size="18" stroke-width="1.6" aria-hidden="true" />
            </button>
        </template>
        <AppSheet class="su-menu">
            <button v-for="delay in SNOOZE_DELAYS" :key="delay" type="button" class="su-menu-item" @click="snooze(delay)">
                <span class="su-menu-item__title">{{ t(`notificationsPage.snooze.${delay}`) }}</span>
            </button>
        </AppSheet>
    </AppMenu>
</template>

<style scoped>
.snooze-menu {
    flex: none;
    color: var(--gray);
}
</style>
