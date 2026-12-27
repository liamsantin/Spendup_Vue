import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

/** « lundi 28 décembre à 08:00 » : retour d'une notification reportée. */
export function formatSnoozeReturn(iso: string | null | undefined, locale: string): string {
    if (!iso) return '';
    return new Intl.DateTimeFormat(resolveFormatLocale(locale), {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit'
    }).format(new Date(iso));
}
