/**
 * Lecture du montant total et de la date d'un ticket à partir du texte reconnu par l'OCR. Règles volontairement
 * simples : ce n'est qu'une proposition, que la personne applique ou non.
 */
import { amountsInLine } from './parse/amount';
import { datesIn } from './parse/date';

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

function normalize(text: string): string {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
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
    const totals = text
        .split(/\r?\n/)
        .filter(isTotalLine)
        .flatMap((line) => amountsInLine(line));
    return totals.length ? Math.max(...totals) : null;
}

/**
 * Date du ticket : première date valide (`JJ.MM.AAAA`, `JJ.MM.AA`, `JJ/MM/AAAA`, `AAAA-MM-JJ`) qui n'est ni dans le
 * futur ni plus vieille de dix ans.
 * @param today Date du jour `AAAA-MM-JJ` (fuseau de l'utilisateur).
 */
export function readDate(text: string, today: string): string | null {
    const floor = `${Number(today.slice(0, 4)) - 10}${today.slice(4)}`;
    return datesIn(text).find((value) => value <= today && value >= floor) ?? null;
}

/** Montant total et date lus dans le texte d'un ticket. */
export function readReceipt(text: string, today: string): ReceiptReading {
    return { amount: readTotal(text), date: readDate(text, today) };
}
