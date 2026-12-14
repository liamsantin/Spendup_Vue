/**
 * Saisie en langage naturel (phase 7) : « Dîner chez Léa demain 19h30 », « Dentist friday 9am-10am »,
 * « Sport lundi prochain de 18h à 19h », « Vacances 12.08 »… Lecture locale, sans service externe :
 * jour (relatif, jour de semaine, date), heure ou plage horaire, répétition (« tous les lundis », « every month »…),
 * lieu (« @ Salle 3 », « au Café du Commerce », « in Zürich » : un nom propre en fin de phrase) ; le reste devient le titre.
 * Français, anglais, allemand et italien pour les mots courants. Rien n'est enregistré : le formulaire est rempli.
 */
import { addDaysYmd, parseYmd, ymdOf } from '@/features/calendar/dates';
import type { RepeatPreset } from '@/features/calendar/recurrence';

export type NaturalEntry = {
    title: string;
    /** `yyyy-MM-dd` ou null si aucun jour n'est reconnu. */
    date: string | null;
    /** `HH:mm` ou null (journée sans heure). */
    time: string | null;
    endTime: string | null;
    /** Répétition reconnue, ou null. */
    repeat: Exclude<RepeatPreset, 'none' | 'custom'> | null;
    /** Lieu reconnu, ou null. */
    lieu: string | null;
};

type Repeat = NonNullable<NaturalEntry['repeat']>;

/** Répétitions sans jour précis (« tous les jours », « every month »…). */
const REPEATS: [RegExp, Repeat][] = [
    [
        /(?<![\p{L}])(en semaine|tous les jours ouvrables|every weekday|on weekdays|weekdays|werktags|an werktagen|nei giorni feriali|ogni giorno feriale)(?![\p{L}])/iu,
        'weekdays'
    ],
    [
        /(?<![\p{L}])(tous les jours|chaque jour|every day|daily|täglich|taeglich|jeden tag|ogni giorno|tutti i giorni)(?![\p{L}])/iu,
        'daily'
    ],
    [
        /(?<![\p{L}])(toutes les semaines|chaque semaine|every week|weekly|wöchentlich|woechentlich|jede woche|ogni settimana)(?![\p{L}])/iu,
        'weekly'
    ],
    [/(?<![\p{L}])(tous les mois|chaque mois|every month|monthly|monatlich|jeden monat|ogni mese|tutti i mesi)(?![\p{L}])/iu, 'monthly'],
    [
        /(?<![\p{L}])(tous les ans|chaque année|chaque annee|every year|yearly|annually|jährlich|jaehrlich|jedes jahr|ogni anno|tutti gli anni)(?![\p{L}])/iu,
        'yearly'
    ]
];

/** Mots qui annoncent une répétition sur un jour de semaine : « tous les lundis », « every monday », « jeden Montag ». */
const EVERY = '(?:tous les|chaque|every|jeden|jede|ogni)';

const RELATIVE: [RegExp, number][] = [
    [/(?<![\p{L}])(apr[eè]s[- ]demain|[uü]bermorgen|dopodomani|day after tomorrow)(?![\p{L}])/iu, 2],
    [/(?<![\p{L}])(aujourd'hui|aujourd’hui|today|heute|oggi)(?![\p{L}])/iu, 0],
    [/(?<![\p{L}])(demain|tomorrow|morgen|domani)(?![\p{L}])/iu, 1]
];

/** Jours de semaine, index 0 = dimanche (comme `Date.getDay`). */
const WEEKDAYS: string[][] = [
    ['dimanche', 'sunday', 'sonntag', 'domenica'],
    ['lundi', 'monday', 'montag', 'lunedì', 'lunedi'],
    ['mardi', 'tuesday', 'dienstag', 'martedì', 'martedi'],
    ['mercredi', 'wednesday', 'mittwoch', 'mercoledì', 'mercoledi'],
    ['jeudi', 'thursday', 'donnerstag', 'giovedì', 'giovedi'],
    ['vendredi', 'friday', 'freitag', 'venerdì', 'venerdi'],
    ['samedi', 'saturday', 'samstag', 'sabato']
];

const MONTHS: string[][] = [
    ['janvier', 'january', 'januar', 'gennaio', 'jan'],
    ['février', 'fevrier', 'february', 'februar', 'febbraio', 'feb', 'fév'],
    ['mars', 'march', 'märz', 'marz', 'marzo', 'mar'],
    ['avril', 'april', 'aprile', 'apr', 'avr'],
    ['mai', 'may', 'maggio'],
    ['juin', 'june', 'juni', 'giugno', 'jun'],
    ['juillet', 'july', 'juli', 'luglio', 'jul', 'juil'],
    ['août', 'aout', 'august', 'agosto', 'aug'],
    ['septembre', 'september', 'settembre', 'sep', 'sept'],
    ['octobre', 'october', 'oktober', 'ottobre', 'oct', 'okt'],
    ['novembre', 'november', 'nov'],
    ['décembre', 'decembre', 'december', 'dezember', 'dicembre', 'dec', 'déc', 'dez']
];

const NEXT = '(?:\\s+(?:prochain|prochaine|next|nächsten|naechsten|prossimo|prossima))?';
/** Petits mots laissés au bord du titre une fois le jour et l'heure retirés. */
const CONNECTORS = /^(?:le|la|à|a|au|de|du|dès|ce|cet|cette|on|at|from|this|next|am|um|ab|von|il|alle|dalle|alle ore|dal)$/i;

const pad = (n: number) => String(n).padStart(2, '0');
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type Match = { start: number; end: number };

function remove(text: string, m: Match): string {
    return `${text.slice(0, m.start)} ${text.slice(m.end)}`;
}

/** Heure lue : `19h`, `19h30`, `19:30`, `7pm`, `7:30 am`, `19 Uhr` (pas `19.30`, lu comme une date). */
const TIME = '(\\d{1,2})(?:\\s*(?:h|:)\\s*(\\d{2})?|\\s*(am|pm)|\\s*uhr)(?:\\s*(am|pm))?';

function toHhmm(hours: string, minutes: string | undefined, meridiem: string | undefined): string | null {
    let h = Number(hours);
    const m = minutes ? Number(minutes) : 0;
    const mer = meridiem?.toLowerCase();
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    return h > 23 || m > 59 ? null : `${pad(h)}:${pad(m)}`;
}

function readTimes(text: string): { text: string; time: string | null; endTime: string | null } {
    // plage : « de 18h à 19h », « 9am-10am », « 18:00–19:30 », « von 9 Uhr bis 10 Uhr »
    const range = new RegExp(`(?:\\b(?:de|from|von|dalle|dès)\\s+)?${TIME}\\s*(?:-|–|—|à|a|to|bis|alle|until)\\s*${TIME}`, 'i');
    const r = range.exec(text);
    if (r) {
        const time = toHhmm(r[1]!, r[2], r[3] ?? r[4]);
        const endTime = toHhmm(r[5]!, r[6], r[7] ?? r[8] ?? r[3] ?? r[4]);
        if (time && endTime) return { text: remove(text, { start: r.index, end: r.index + r[0].length }), time, endTime };
    }
    const single = new RegExp(`(?:\\b(?:à|a|at|um|alle|ore)\\s+)?\\b${TIME}`, 'i');
    const s = single.exec(text);
    if (s) {
        const time = toHhmm(s[1]!, s[2], s[3] ?? s[4]);
        if (time) return { text: remove(text, { start: s.index, end: s.index + s[0].length }), time, endTime: null };
    }
    return { text, time: null, endTime: null };
}

function readDate(text: string, today: string): { text: string; date: string | null } {
    for (const [pattern, offset] of RELATIVE) {
        const m = pattern.exec(text);
        if (m) return { text: remove(text, { start: m.index, end: m.index + m[0].length }), date: addDaysYmd(today, offset) };
    }

    // 12.08, 12/08/2027, 12.08.27
    const numeric = /\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2}|\d{4}))?\b/.exec(text);
    if (numeric) {
        const date = dayMonth(Number(numeric[1]), Number(numeric[2]), numeric[3], today);
        if (date) return { text: remove(text, { start: numeric.index, end: numeric.index + numeric[0].length }), date };
    }

    // 12 août, 12. August, August 12
    const names = MONTHS.flat()
        .sort((a, b) => b.length - a.length)
        .map(escape)
        .join('|');
    const dm = new RegExp(`\\b(\\d{1,2})(?:er|st|nd|rd|th)?\\.?\\s+(${names})\\.?(?:\\s+(\\d{4}))?(?![\\p{L}])`, 'iu').exec(text);
    const md = dm ? null : new RegExp(`(?<![\\p{L}])(${names})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, 'iu').exec(text);
    const named = dm ?? md;
    if (named) {
        const day = Number(dm ? dm[1] : md![2]);
        const monthName = (dm ? dm[2] : md![1])!.toLowerCase();
        const month = MONTHS.findIndex((list) => list.includes(monthName)) + 1;
        const date = month > 0 ? dayMonth(day, month, named[3], today) : null;
        if (date) return { text: remove(text, { start: named.index, end: named.index + named[0].length }), date };
    }

    // lundi, lundi prochain, next friday
    for (let index = 0; index < 7; index++) {
        const words = WEEKDAYS[index]!.map(escape).join('|');
        const m = new RegExp(`(?:\\b(?:next|nächsten|naechsten)\\s+)?(?<![\\p{L}])(?:${words})(?![\\p{L}])${NEXT}`, 'iu').exec(text);
        if (m) {
            const from = parseYmd(today);
            let delta = (index - from.getDay() + 7) % 7;
            if (delta === 0) delta = 7; // « lundi » dit un lundi : le prochain
            return { text: remove(text, { start: m.index, end: m.index + m[0].length }), date: addDaysYmd(today, delta) };
        }
    }

    return { text, date: null };
}

/** Jour et mois (année facultative) ; sans année, la prochaine date à venir. */
function dayMonth(day: number, month: number, yearText: string | undefined, today: string): string | null {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const ref = parseYmd(today);
    let year = yearText ? Number(yearText.length === 2 ? `20${yearText}` : yearText) : ref.getFullYear();
    const build = (y: number) => {
        const d = new Date(y, month - 1, day);
        return d.getMonth() === month - 1 ? ymdOf(d) : null;
    };
    let date = build(year);
    if (!date) return null;
    if (!yearText && date < today) {
        year += 1;
        date = build(year);
    }
    return date;
}

/** Jour de semaine suivant (« lundi » dit le lundi à venir, jamais aujourd'hui). */
function nextWeekday(index: number, today: string): string {
    let delta = (index - parseYmd(today).getDay() + 7) % 7;
    if (delta === 0) delta = 7;
    return addDaysYmd(today, delta);
}

function readRepeat(text: string, today: string): { text: string; repeat: Repeat | null; date: string | null } {
    for (let index = 0; index < 7; index++) {
        const words = WEEKDAYS[index]!.map(escape).join('|');
        const m = new RegExp(`(?<![\\p{L}])${EVERY}\\s+(?:${words})s?(?![\\p{L}])`, 'iu').exec(text);
        if (m) {
            return {
                text: remove(text, { start: m.index, end: m.index + m[0].length }),
                repeat: 'weekly',
                date: nextWeekday(index, today)
            };
        }
    }
    for (const [pattern, repeat] of REPEATS) {
        const m = pattern.exec(text);
        if (m) return { text: remove(text, { start: m.index, end: m.index + m[0].length }), repeat, date: null };
    }
    return { text, repeat: null, date: null };
}

/** Lieu : tout ce qui suit « @ », sinon un nom propre en fin de phrase après « à », « au », « at », « in », « bei »… */
function readPlace(text: string): { text: string; lieu: string | null } {
    const at = /\s*@\s*(.+)$/u.exec(text);
    if (at && at[1]!.trim()) return { text: text.slice(0, at.index), lieu: at[1]!.trim() };
    const named =
        /\s(?:à|au|aux|at|in|im|bei|presso|nel|nella)\s+(\p{Lu}[\p{L}'’-]*(?:\s+(?:\p{Lu}[\p{L}'’-]*|de|du|des|la|le|di|del|von|am|of))*)\s*$/u.exec(
            text.replace(/\s+/g, ' ').trimEnd()
        );
    if (named && /\p{Lu}/u.test(named[1]!.split(' ').pop()!)) {
        const clean = text.replace(/\s+/g, ' ').trimEnd();
        return { text: clean.slice(0, named.index), lieu: named[1]! };
    }
    return { text, lieu: null };
}

function cleanTitle(text: string): string {
    const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    while (words.length && CONNECTORS.test(words[words.length - 1]!)) words.pop();
    while (words.length > 1 && CONNECTORS.test(words[0]!)) words.shift();
    return words.join(' ').replace(/[\s,;:–-]+$/, '');
}

/** Lit une phrase ; `today` est le jour courant de l'utilisateur (`yyyy-MM-dd`). */
export function parseNaturalEntry(input: string, today: string): NaturalEntry {
    const timed = readTimes(input);
    const repeated = readRepeat(timed.text, today);
    const dated = readDate(repeated.text, today);
    const placed = readPlace(cleanTitle(dated.text));
    return {
        title: cleanTitle(placed.text),
        date: dated.date ?? repeated.date,
        time: timed.time,
        endTime: timed.endTime,
        repeat: repeated.repeat,
        lieu: placed.lieu
    };
}

/** Heure de fin par défaut : une heure après le début (bornée à 23:59). */
export function defaultEndTime(time: string): string {
    const [h, m] = time.split(':').map(Number) as [number, number];
    const total = Math.min(h * 60 + m + 60, 23 * 60 + 59);
    return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
