import { computed, ref } from 'vue';
import { calendarApi } from '@/features/calendar/api';
import type { CalendarPreferences, UpdateCalendarPreferencesPayload } from '@/features/calendar/types';
import { useUserSettingsStore } from '@/features/user-settings/stores';

const raw = ref<CalendarPreferences | null>(null);
let pending: Promise<CalendarPreferences> | null = null;

/**
 * Premier jour de semaine, fuseau et récapitulatif sont un seul réglage, stocké dans les réglages généraux :
 * quand ceux-ci sont chargés, leurs valeurs priment sur la copie mise en cache par le calendrier.
 */
function withUserSettings(value: CalendarPreferences): CalendarPreferences {
    const store = useUserSettingsStore();
    if (!store.loaded || !store.settings) return value;
    const s = store.settings;
    return {
        ...value,
        weekStartsOn: s.firstDayOfWeek,
        timezone: s.timezone || value.timezone,
        digestFrequency: s.notificationDigestFrequency
    };
}

/** Déconnexion : les réglages de la personne précédente ne servent plus à la suivante. */
export function resetCalendarPreferences() {
    raw.value = null;
    pending = null;
}

/** Réglages partagés entre l'écran et le calendrier ouvert. */
export function useCalendarPreferences() {
    const preferences = computed(() => (raw.value ? withUserSettings(raw.value) : null));

    async function load(): Promise<CalendarPreferences> {
        if (raw.value) return withUserSettings(raw.value);
        const request = (pending ??= calendarApi.preferences());
        try {
            const value = await request;
            // déconnexion entre-temps : cette réponse n'est plus celle de la personne connectée
            if (pending === request) raw.value = value;
            return withUserSettings(value);
        } finally {
            if (pending === request) pending = null;
        }
    }

    async function save(payload: UpdateCalendarPreferencesPayload): Promise<CalendarPreferences> {
        const value = await calendarApi.updatePreferences(payload);
        raw.value = value;
        // L'API a écrit ces trois champs dans les réglages généraux : recharger leur copie locale.
        const store = useUserSettingsStore();
        if (store.loaded) await store.ensureLoaded(true).catch(() => undefined);
        return value;
    }

    return { preferences, load, save };
}
