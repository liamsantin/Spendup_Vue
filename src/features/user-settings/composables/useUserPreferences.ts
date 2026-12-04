import { computed } from 'vue';
import { i18n } from '@/plugins/i18n';
import {
    isoToVuetifyFirstDayOfWeek,
    resolveFormatLocale,
    userCurrency,
    userFirstDayOfWeek
} from '@/features/user-settings/display-preferences';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';

/**
 * Réglages d'affichage de l'utilisateur pour les composants : devise par défaut, locale de format complète
 * (`fr-CH`, pas `fr`), fuseau, premier jour de semaine (ISO et Vuetify) et masquage des montants.
 */
export function useUserPreferences() {
    const store = useUserSettingsStore();

    /** Locale `Intl` : celle des réglages, alignée sur la langue affichée. */
    const formatLocale = computed(() => resolveFormatLocale(i18n.global.locale.value));
    const currency = computed(() => userCurrency());
    const timezone = computed(() => store.current.timezone);
    /** ISO : 1 = lundi … 7 = dimanche. */
    const firstDayOfWeek = computed(() => userFirstDayOfWeek());
    /** Vuetify : 0 = dimanche … 6 = samedi. */
    const vuetifyFirstDayOfWeek = computed(() => isoToVuetifyFirstDayOfWeek(userFirstDayOfWeek()));
    const hideSensitiveAmounts = computed(() => store.current.hideSensitiveAmounts);

    return { formatLocale, currency, timezone, firstDayOfWeek, vuetifyFirstDayOfWeek, hideSensitiveAmounts };
}
