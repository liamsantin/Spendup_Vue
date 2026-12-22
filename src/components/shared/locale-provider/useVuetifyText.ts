import { useLocale } from '@/components/shared/kit/theme';

/**
 * Textes des composants (calendrier, libellés ARIA) dans la langue courante, ex.
 * `t('$vuetify.datePicker.ariaLabel.nextMonth')`. Hors de `components/shared`, les pages passent par ici.
 */
export function useVuetifyText(): (key: string, ...params: unknown[]) => string {
    return useLocale().t;
}
