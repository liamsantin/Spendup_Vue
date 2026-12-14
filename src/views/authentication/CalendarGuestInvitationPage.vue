<script setup lang="ts">
/**
 * Réponse d'un invité sans compte (phase 6 du calendrier) : le lien de l'e-mail porte le jeton après `#token=`
 * (jamais envoyé au serveur web ni en Referer). La page lit l'invitation, puis enregistre la réponse.
 */
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AuthShell from '@/components/auth/AuthShell.vue';
import { clearPasswordResetTokenFromUrl, readPasswordResetToken } from '@/features/auth/password-reset-token';
import { calendarApi } from '@/features/calendar/api';
import { CALENDAR_RSVP_STATUSES, type CalendarGuestInvitation, type CalendarRsvpStatus } from '@/features/calendar/types';
import { getErrorMessage } from '@/utils/errors/app-error';

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();

const token = ref<string | null>(null);
const invitation = ref<CalendarGuestInvitation | null>(null);
const loading = ref(true);
const acting = ref(false);
const error = ref<string | null>(null);
const saved = ref(false);

const when = computed(() => {
    const inv = invitation.value;
    if (!inv) return '';
    const dateOptions: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
    if (inv.isFullDay && inv.startDate) {
        const day = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString(locale.value, { ...dateOptions, timeZone: 'UTC' });
        return inv.endDate && inv.endDate !== inv.startDate ? `${day(inv.startDate)} – ${day(inv.endDate)}` : day(inv.startDate);
    }
    if (!inv.startUtc) return '';
    const zone = inv.timezone || undefined;
    const start = new Date(inv.startUtc);
    const end = inv.endUtc ? new Date(inv.endUtc) : null;
    const time = (d: Date) => d.toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit', timeZone: zone });
    const day = start.toLocaleDateString(locale.value, { ...dateOptions, timeZone: zone });
    return end ? `${day}, ${time(start)} – ${time(end)}` : `${day}, ${time(start)}`;
});

onMounted(async () => {
    token.value = readPasswordResetToken(route);
    clearPasswordResetTokenFromUrl(router, route);
    if (!token.value) {
        error.value = t('calendarGuestPage.missing');
        loading.value = false;
        return;
    }
    try {
        invitation.value = await calendarApi.guestInvitation(token.value);
    } catch (e) {
        error.value = getErrorMessage(e);
    } finally {
        loading.value = false;
    }
});

async function respond(status: CalendarRsvpStatus) {
    if (!token.value || acting.value) return;
    acting.value = true;
    error.value = null;
    saved.value = false;
    try {
        invitation.value = await calendarApi.respondGuestInvitation(token.value, status);
        saved.value = true;
    } catch (e) {
        error.value = getErrorMessage(e);
    } finally {
        acting.value = false;
    }
}
</script>

<template>
    <AuthShell :title="t('calendarGuestPage.title')">
        <div v-if="loading" class="su-loading" aria-busy="true"><span class="su-spin" /></div>
        <AppAlert v-if="error" type="error" class="mb-3">{{ error }}</AppAlert>
        <div v-if="invitation" class="guest-inv" data-test="guest-invitation">
            <p class="guest-inv__from">{{ t('calendarGuestPage.from', { name: invitation.organizerName }) }}</p>
            <h2 class="guest-inv__title">{{ invitation.eventTitle }}</h2>
            <p class="guest-inv__line">{{ t('calendarGuestPage.when', { when }) }}</p>
            <p v-if="invitation.location" class="guest-inv__line">{{ t('calendarGuestPage.where', { where: invitation.location }) }}</p>
            <p v-if="invitation.isRecurring" class="guest-inv__hint">{{ t('calendarGuestPage.recurring') }}</p>

            <AppAlert v-if="invitation.isCanceled" type="warning" data-test="guest-invitation-canceled">
                {{ t('calendarGuestPage.canceled') }}
            </AppAlert>
            <template v-else>
                <div class="guest-inv__answers" role="group" :aria-label="t('calendarGuestPage.respond')">
                    <button
                        v-for="status in CALENDAR_RSVP_STATUSES"
                        :key="status"
                        type="button"
                        class="su-btn"
                        :class="{ 'su-btn--ink': invitation.status === status }"
                        :aria-pressed="invitation.status === status"
                        :data-test="`guest-answer-${status}`"
                        :disabled="acting"
                        @click="respond(status)"
                    >
                        {{ t(`calendarPage.guests.answer.${status}`) }}
                    </button>
                </div>
                <p v-if="saved" class="guest-inv__saved" role="status" data-test="guest-invitation-saved">
                    {{ t('calendarGuestPage.saved') }}
                </p>
            </template>
            <p class="guest-inv__hint">{{ t('calendarGuestPage.privacy') }}</p>
        </div>
    </AuthShell>
</template>

<style scoped>
.guest-inv__from {
    margin: 0 0 4px;
    color: var(--su-muted, #6b7280);
}
.guest-inv__title {
    margin: 0 0 12px;
    font-size: 1.25rem;
}
.guest-inv__line {
    margin: 0 0 6px;
}
.guest-inv__answers {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 16px 0 8px;
}
.guest-inv__saved {
    margin: 0 0 8px;
    color: var(--su-success, #15803d);
}
.guest-inv__hint {
    margin: 12px 0 0;
    font-size: 0.85rem;
    color: var(--su-muted, #6b7280);
}
</style>
