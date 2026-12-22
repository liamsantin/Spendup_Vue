import { inject, shallowRef, watch, type Ref } from 'vue';
import { LOCALE_KEY } from '@/components/shared/kit/theme';

/**
 * Dates du calendrier (sortie de Vuetify, phase 6) : reprise de l'adaptateur de dates de Vuetify 3.12.8 (licence MIT),
 * réduit à ce que le calendrier appelle. Jours calendaires à l'heure locale. Les textes viennent de
 * `utils/helpers/calendar-formats`, dans la locale de format des réglages (`applyVuetifyDateLocale`).
 */
const DATE_OPTIONS_KEY = Symbol.for('vuetify:date-options');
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

/** Locale de format du calendrier : celle associée à la langue courante, sinon la langue elle-même. */
export function useCalendarLocale(): Readonly<Ref<string>> {
    const options = inject<{ locale: Record<string, string | undefined> } | null>(DATE_OPTIONS_KEY, null);
    const language = inject<{ current: Ref<string> } | null>(LOCALE_KEY, null);
    if (!options || !language) throw new Error('[App] Réglages de dates introuvables (Vuetify non installé)');
    const localeOf = (current: string): string => options.locale[current] ?? current;
    const locale = shallowRef(localeOf(language.current.value));
    watch(language.current, (current) => {
        locale.value = localeOf(current);
    });
    return locale;
}
