import { useLocale } from '@/components/shared/kit/theme';

/**
 * Textes des composants maison dans la langue fournie par `AppLocaleProvider` (libellés ARIA du calendrier…) :
 * `t('$ui.datePicker.ariaLabel.nextMonth')`. Hors de `components/shared`, les pages passent par ici.
 */
export function useUiText(): (key: string, ...params: unknown[]) => string {
    return useLocale().t;
}
