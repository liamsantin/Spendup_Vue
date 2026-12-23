<script setup lang="ts">
import { useRouter } from 'vue-router';
import AppChip from '@/components/shared/chip/AppChip.vue';
import { UserPhotoAvatar } from '@/features/friends';
import { friendLiveChipColor, resolveNotificationLink, useNotificationsStore } from '@/features/notifications';

const router = useRouter();
const store = useNotificationsStore();

function chipLabel(title: string, subtitle: string | null, message: string | null): string {
    const text = title.trim() || subtitle?.trim() || message?.trim() || '';
    return text.length > 48 ? `${text.slice(0, 45)}…` : text;
}

function onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget;
    if (next instanceof Node && (event.currentTarget as HTMLElement).contains(next)) return;
    store.releaseLiveFriendChips();
}

async function onChipClick(key: string, notificationId: number) {
    const chip = store.liveFriendChips.find((c) => c.key === key);
    store.dismissLiveFriendChip(key);
    if (!chip) return;

    if (!chip.notification.isRead) {
        try {
            await store.markRead(notificationId);
        } catch {
            // navigation quand même
        }
    }
    const target = resolveNotificationLink(chip.notification.link, chip.notification);
    if (target) {
        await router.push(target);
    }
}
</script>

<template>
    <!-- zone live toujours présente (sinon la 1re notification n'est pas lue) ; survol / focus = pas de retrait automatique -->
    <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -- pause du retrait automatique, pas une action -->
    <div
        class="friend-live-chips"
        aria-live="polite"
        @mouseenter="store.holdLiveFriendChips()"
        @mouseleave="store.releaseLiveFriendChips()"
        @focusin="store.holdLiveFriendChips()"
        @focusout="onFocusOut"
    >
        <AppChip
            v-for="chip in store.liveFriendChips"
            :key="chip.key"
            class="text-body-2 friend-live-chips__chip"
            :color="friendLiveChipColor()"
            variant="outlined"
            closable
            @click="onChipClick(chip.key, chip.notification.id)"
            @dismiss="store.dismissLiveFriendChip(chip.key)"
        >
            <UserPhotoAvatar start :photo-url="chip.notification.photoUrl" :fallback-label="chip.notification.title" :size="24" />
            {{ chipLabel(chip.notification.title, chip.notification.subtitle, chip.notification.message) }}
        </AppChip>
    </div>
</template>

<style scoped>
.friend-live-chips {
    position: static;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    max-width: 100%;
    pointer-events: none;
}

/* Pastille Swiss : carrée, bordure 1 px noire, fond blanc, aucune ombre, petit carré bleu en tête. */
.friend-live-chips__chip {
    pointer-events: auto;
    cursor: pointer;
    max-width: 100%;
    height: 40px;
    padding: 0 10px 0 12px;
    border: 1px solid var(--ink) !important;
    border-radius: 0 !important;
    background: var(--raise) !important;
    color: var(--ink) !important;
    box-shadow: none !important;
    font-family: var(--font-ui);
    font-size: 14px !important;
    font-weight: 400;
    opacity: 1;
    transition: background 0.15s var(--ease);
}

.friend-live-chips__chip:hover {
    background: var(--soft) !important;
}

.friend-live-chips__chip :deep(.kit-chip__underlay) {
    opacity: 0 !important;
}

.friend-live-chips__chip :deep(.kit-chip__content) {
    gap: 10px;
}

.friend-live-chips__chip :deep(.kit-chip__content::before) {
    content: '';
    display: inline-block;
    flex: none;
    width: 7px;
    height: 7px;
    background: var(--blue);
}

.friend-live-chips__chip :deep(.kit-chip__close) {
    margin-left: 4px;
    color: var(--gray);
    opacity: 1;
}

.friend-live-chips__chip :deep(.kit-chip__close:hover) {
    color: var(--ink);
}
</style>
