import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Date lisible d'une date civile (`yyyy-MM-dd`) ou d'un horodatage ISO ; vide si absente, telle quelle si invalide. */
export function formatLegacyDate(value: string | null | undefined, locale?: string): string {
    if (!value) return '';
    const civil = YMD.exec(value.trim());
    const date = civil ? new Date(Number(civil[1]), Number(civil[2]) - 1, Number(civil[3]), 12) : new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(resolveFormatLocale(locale), { dateStyle: 'medium' }).format(date);
}

/** Montant avec sa devise (code ISO), sinon le nombre seul. */
export function formatLegacyAmount(amount: number, currency?: string, locale?: string): string {
    const resolved = resolveFormatLocale(locale);
    if (currency && /^[A-Z]{3}$/.test(currency)) {
        try {
            return new Intl.NumberFormat(resolved, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
        } catch {
            // devise inconnue d'Intl : repli sur le nombre seul
        }
    }
    return new Intl.NumberFormat(resolved, { maximumFractionDigits: 2 }).format(amount);
}

/** Vrai si la date ISO est passée (ou égale) par rapport à `now`. */
export function isLegacyDue(dueAt: string | null | undefined, now: Date = new Date()): boolean {
    if (!dueAt) return false;
    const due = new Date(dueAt);
    return !Number.isNaN(due.getTime()) && due.getTime() <= now.getTime();
}
