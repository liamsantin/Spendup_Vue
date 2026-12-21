import { useLocale } from 'vuetify';

/**
 * Textes de Vuetify (calendrier, libellés ARIA) dans la langue courante, ex. `t('$vuetify.datePicker.ariaLabel.nextMonth')`.
 * Enveloppe de `useLocale` (sortie de Vuetify, phase 2) : hors de `components/shared`, on n'importe plus `vuetify`.
 */
export function useVuetifyText(): (key: string, ...params: unknown[]) => string {
    return useLocale().t;
}
