/**
 * Lecture du montant total et de la date d'un ticket à partir du texte reconnu par l'OCR. Règles volontairement
 * simples : ce n'est qu'une proposition, que la personne applique ou non.
 */

export type ReceiptReading = {
    /** Montant total, en unités (23.5 pour « 23.50 »), ou `null`. */
    amount: number | null;
    /** Date du ticket `AAAA-MM-JJ`, ou `null`. */
    date: string | null;
};

/** Mots d'un total, dans les quatre langues (texte comparé sans accents, en minuscules). */
const TOTAL_WORDS = [
    'total',
    'totale',
    'montant',
    'a payer',
    'net a payer',
    'summe',
    'gesamt',
    'betrag',
    'zu bezahlen',
    'zahlen',
    'importo',
    'da pagare',
    'amount due',
    'grand total',
    'bar',
    'carte',
    'karte'
];

/** Mots d'une ligne qui ressemble à un total sans en être un (sous-total, TVA, rendu). */
const NOT_TOTAL_WORDS = [
    'sous-total',
    'sous total',
    'subtotal',
    'zwischensumme',
    'subtotale',
    'tva',
    'mwst',
    'iva',
    'rendu',
    'retour',
    'ruckgeld',
    'resto',
    'change'
];

/** Montant : `1'234.50`, `1 234,50`, `23.50`, `23,50`, `23.-` ; jamais au milieu d'un nombre plus long. */
const AMOUNT = /(?<![\d.,'’])(\d{1,3}(?:['’ ]\d{3})+|\d{1,6})(?:[.,](\d{2})|\.-)(?![\d])/g;

/** Plus grand montant proposé : un ticket au-delà est plus probablement une erreur de lecture (code-barres, numéro). */
const MAX_AMOUNT = 100_000;

function normalize(text: string): string {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function amountsIn(line: string): number[] {
    const values: number[] = [];
    for (const match of line.matchAll(AMOUNT)) {
        const whole = Number(match[1].replace(/['’ ]/g, ''));
        const cents = match[2] ? Number(match[2]) : 0;
        const value = whole + cents / 100;
        if (value > 0 && value < MAX_AMOUNT) values.push(Math.round(value * 100) / 100);
    }
    return values;
}

function isTotalLine(line: string): boolean {
    const text = normalize(line);
    if (NOT_TOTAL_WORDS.some((word) => text.includes(word))) return false;
    return TOTAL_WORDS.some((word) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(text));
}

/**
 * Montant total : sur les lignes d'un total (« Total », « Summe », « Totale »…), le plus grand ; sans ligne de total,
 * `null` plutôt qu'un montant au hasard.
 */
export function readTotal(text: string): number | null {
    const totals = text.split(/\r?\n/).filter(isTotalLine).flatMap(amountsIn);
    return totals.length ? Math.max(...totals) : null;
}

function isoDate(year: number, month: number, day: number): string | null {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Date du ticket : première date valide (`JJ.MM.AAAA`, `JJ.MM.AA`, `JJ/MM/AAAA`, `AAAA-MM-JJ`) qui n'est ni dans le
 * futur ni plus vieille de dix ans.
 * @param today Date du jour `AAAA-MM-JJ` (fuseau de l'utilisateur).
 */
export function readDate(text: string, today: string): string | null {
    const floor = `${Number(today.slice(0, 4)) - 10}${today.slice(4)}`;
    const candidates: string[] = [];
    for (const match of text.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) {
        const value = isoDate(Number(match[1]), Number(match[2]), Number(match[3]));
        if (value) candidates.push(value);
    }
    for (const match of text.matchAll(/(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)/g)) {
        const rawYear = Number(match[3]);
        const year = match[3].length === 2 ? 2000 + rawYear : rawYear;
        const value = isoDate(year, Number(match[2]), Number(match[1]));
        if (value) candidates.push(value);
    }
    return candidates.find((value) => value <= today && value >= floor) ?? null;
}

/** Montant total et date lus dans le texte d'un ticket. */
export function readReceipt(text: string, today: string): ReceiptReading {
    return { amount: readTotal(text), date: readDate(text, today) };
}
