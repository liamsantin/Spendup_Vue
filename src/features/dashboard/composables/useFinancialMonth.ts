import { computed } from 'vue';
import { financialMonthOf, normalizeStartDay } from '@/features/dashboard/financial-month';
import { monthKey } from '@/features/dashboard/insights';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { useTodayYmd } from '@/utils/helpers/today';

/**
 * Mois financier en cours (`YYYY-MM`) selon le jour de début des réglages, dans le fuseau de l'utilisateur.
 * Jour de début 1 : le mois civil, calculé comme avant (`monthKey()`).
 */
export function useFinancialMonth() {
    const settings = useUserSettingsStore();
    const today = useTodayYmd(() => settings.current.timezone);
    const startDay = computed(() => normalizeStartDay(settings.current.financialMonthStartDay));
    const currentMonth = computed(() => (startDay.value === 1 ? monthKey() : financialMonthOf(today.value, startDay.value)));
    return { startDay, currentMonth };
}
