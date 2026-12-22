import { computed, type Ref } from 'vue';
import { useLocale } from '@/components/shared/kit/theme';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

/**
 * Dates du calendrier : reprise de l'adaptateur de dates de Vuetify 3.12.8 (licence MIT),
 * réduit à ce que le calendrier appelle. Jours calendaires à l'heure locale. Les textes viennent de
 * `utils/helpers/calendar-formats`.
 */
const ISO_DAY = /^([12]\d{3}-([1-9]|0[1-9]|1[0-2])-([1-9]|0[1-9]|[12]\d|3[01]))$/;

/** Jour (`AAAA-MM-JJ`, lu à l'heure locale), date, ou aujourd'hui sans valeur ; `null` si la valeur est illisible. */
export function toDate(value?: unknown): Date | null {
    if (value == null) return new Date();
    if (value instanceof Date) return value;
    if (typeof value !== 'string') return null;
    if (ISO_DAY.test(value)) {
        const [year, month, day] = value.split('-').map(Number) as [number, number, number];
        return new Date(year, month - 1, day);
    }
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : new Date(parsed);
}

export const isValid = (date: Date | null): date is Date => !!date && !Number.isNaN(date.getTime());
export const isSameDay = (a: Date, b: Date): boolean => a.toDateString() === b.toDateString();
export const isSameMonth = (a: Date, b: Date): boolean => a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
export const startOfMonth = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), 1);
export const endOfMonth = (date: Date): Date => new Date(date.getFullYear(), date.getMonth() + 1, 0);
export const startOfYear = (date: Date): Date => new Date(date.getFullYear(), 0, 1);
export const endOfYear = (date: Date): Date => new Date(date.getFullYear(), 11, 31);
export const endOfDay = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);

export function addDays(date: Date, amount: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + amount);
    return result;
}

export function toIsoDay(date: Date): string {
    const two = (value: number): string => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Semaines du mois, complétées par les jours des mois voisins, sur 6 lignes : la hauteur ne change pas d'un mois à l'autre. */
export function monthDays(month: Date, firstDayOfWeek: number): Date[] {
    const first = startOfMonth(month);
    const start = addDays(first, -((first.getDay() - firstDayOfWeek + 7) % 7));
    return Array.from({ length: 6 * 7 }, (_, index) => addDays(start, index));
}

/** Locale de format du calendrier : région des réglages (`fr-CH`, `en-GB`…), dans la langue du plus proche `AppLocaleProvider`. */
export function useCalendarLocale(): Readonly<Ref<string>> {
    const { current } = useLocale();
    return computed(() => resolveFormatLocale(current.value));
}
