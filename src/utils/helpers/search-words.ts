import { foldSearchText } from '@/utils/helpers/text-search';
import { todayInTimeZone } from '@/utils/helpers/today';

/** Mot cherché, tel que l'API le comprend : un texte et, s'il en a la forme, un montant (en centimes) ou une date. */
export type SearchWord = { text: string; amount: [min: number, max: number] | null; dates: RegExp | null; upcoming: string | null };

/** Ce qu'une ligne offre à la recherche ; `upcoming` : ses dates sont à venir (échéance, événement). */
export type SearchTarget = { text: string; amount?: number | null; dates?: (string | null | undefined)[]; upcoming?: boolean };

const DATE = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/;
const SWISS_DATE = /^(?:(\d{1,2})\.)?(\d{1,2})\.(\d{4})$/;
/** Mois sur deux chiffres : « 5.5 » reste un montant. */
const DAY_MONTH = /^(\d{1,2})\.(\d{2})\.?$/;

/** « 45 » → 45.00 à 45.99, « 45,5 » → 45.50 à 45.59, « 45.50 » → 45.50. */
function amountRange(word: string): [number, number] | null {
    const match = /^(\d{1,13})(?:[.,](\d{0,2}))?$/.exec(word.replace(/['’]/g, ''));
    if (!match) return null;
    const decimals = match[2] ?? '';
    const from = Number(match[1]) * 100 + Number(decimals.padEnd(2, '0'));
    return [from, from + [99, 9, 0][decimals.length]];
}

function isRealDay(year: number, month: number, day: number): boolean {
    return month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** AAAA, AAAA-MM, AAAA-MM-JJ, MM.AAAA, JJ.MM.AAAA ; JJ.MM désigne le dernier jour passé et, à part, le prochain. */
function datesOf(word: string, today: string): Pick<SearchWord, 'dates' | 'upcoming'> {
    const none = { dates: null, upcoming: null };
    const iso = DATE.exec(word);
    const swiss = SWISS_DATE.exec(word);
    if (iso || swiss) {
        const [year, month, day] = (iso ? iso.slice(1) : swiss!.slice(1).reverse()).map((part) => (part ? Number(part) : null));
        if (!isRealDay(year!, month ?? 1, day ?? 1)) return none;
        const parts = [String(year), ...[month, day].filter((part) => part !== null).map((part) => twoDigits(part as number))];
        return { dates: new RegExp(`^${parts.join('-')}`), upcoming: null };
    }
    const dayMonth = DAY_MONTH.exec(word);
    if (!dayMonth) return none;
    const [day, month] = dayMonth.slice(1).map(Number);
    const thisYear = Number(today.slice(0, 4));
    const inYear = (year: number) => (isRealDay(year, month, day) ? `${year}-${twoDigits(month)}-${twoDigits(day)}` : null);
    const past = [inYear(thisYear), inYear(thisYear - 1)].find((ymd) => ymd && ymd <= today);
    const upcoming = [inYear(thisYear), inYear(thisYear + 1)].find((ymd) => ymd && ymd > today) ?? null;
    return { dates: past ? new RegExp(`^${past}`) : null, upcoming };
}

export function searchWords(query: string, today = todayInTimeZone()): SearchWord[] {
    return foldSearchText(query.trim())
        .split(/\s+/)
        .filter(Boolean)
        .map((text) => ({ text, amount: amountRange(text), ...datesOf(text, today) }));
}

/** Chaque mot doit se trouver dans le texte, le montant (signe ignoré) ou une date de la ligne. */
export function matchesSearchWords(target: SearchTarget, words: readonly SearchWord[]): boolean {
    const text = foldSearchText(target.text);
    const cents = target.amount == null ? null : Math.round(Math.abs(target.amount) * 100);
    const days = (target.dates ?? []).flatMap((value) => (value ? [value.slice(0, 10)] : []));
    return words.every(
        (word) =>
            text.includes(word.text) ||
            (cents !== null && !!word.amount && cents >= word.amount[0] && cents <= word.amount[1]) ||
            days.some((day) => word.dates?.test(day) || (!!target.upcoming && day === word.upcoming))
    );
}
