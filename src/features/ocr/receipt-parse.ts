/**
 * Lecture du total, de la date, du commerçant, du moyen de paiement et des lignes d'un ticket à partir du texte reconnu par l'OCR. Règles volontairement
 * simples : ce n'est qu'une proposition, que la personne applique ou non.
 */
import { amountsInLine } from './parse/amount';
import { datesIn } from './parse/date';

/** Moyen de paiement lu sur le ticket. */
export type ReceiptPaymentKind = 'carte' | 'twint' | 'cash';

/** Ligne d'article : libellé et montant. */
export type ReceiptLine = { label: string; amount: number };

export type ReceiptReading = {
    /** Montant total, en unités (23.5 pour « 23.50 »), ou `null`. */
    amount: number | null;
    /** Date du ticket `AAAA-MM-JJ`, ou `null`. */
    date: string | null;
    /** Commerçant (en-tête du ticket), ou `null`. */
    merchant: string | null;
    /** Moyen de paiement, ou `null`. */
    paymentKind: ReceiptPaymentKind | null;
    /** Lignes d'articles dont la somme vaut le total ; vide si elles ne tombent pas juste. */
    lines: ReceiptLine[];
    /** TVA par taux (taux suisses seulement), affichée à titre d'information ; vide si illisible. */
    vat: ReceiptVat[];
};

/** Montant de TVA d'un taux (`8.1` %). */
export type ReceiptVat = { rate: number; amount: number };

/** Taux suisses de TVA, actuels (depuis 2024) et précédents. */
const SWISS_VAT_RATES = [8.1, 2.6, 3.8, 7.7, 2.5, 3.7];
const VAT_WORDS = ['tva', 'mwst', 'iva', 'vat', 'mehrwertsteuer'];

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
    'grand total'
];

/**
 * Mots du moyen de paiement : la ligne porte le montant donné, qui n'est le total que sans ligne de total
 * (en espèces, c'est le montant remis, rendu compris).
 */
const PAYMENT_WORDS: Record<ReceiptPaymentKind, string[]> = {
    twint: ['twint'],
    cash: ['especes', 'espece', 'cash', 'bar', 'bargeld', 'contanti', 'contante'],
    carte: [
        'carte',
        'karte',
        'carta',
        'card',
        'visa',
        'mastercard',
        'maestro',
        'postfinance card',
        'debit',
        'v pay',
        'apple pay',
        'google pay'
    ]
};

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

function hasWord(text: string, word: string): boolean {
    return new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(text);
}

function isNotTotal(text: string): boolean {
    return NOT_TOTAL_WORDS.some((word) => text.includes(word));
}

function isTotalLine(line: string): boolean {
    const text = normalize(line);
    return !isNotTotal(text) && TOTAL_WORDS.some((word) => hasWord(text, word));
}

function paymentKindOf(line: string): ReceiptPaymentKind | null {
    const text = normalize(line);
    for (const kind of ['twint', 'cash', 'carte'] as const) {
        if (PAYMENT_WORDS[kind].some((word) => hasWord(text, word))) return kind;
    }
    return null;
}

function linesOf(text: string): string[] {
    return text.split(/\r?\n/).map((line) => line.trim());
}

/**
 * Montant total : sur les lignes d'un total (« Total », « Summe », « Totale »…), le plus grand. Sans ligne de total,
 * le montant de la ligne de paiement (« Karte », « TWINT ») ; sinon `null` plutôt qu'un montant au hasard.
 */
export function readTotal(text: string): number | null {
    const lines = linesOf(text);
    const totals = lines.filter(isTotalLine).flatMap((line) => amountsInLine(line));
    if (totals.length) return Math.max(...totals);
    const paid = lines.filter((line) => paymentKindOf(line) && !isNotTotal(normalize(line))).flatMap((line) => amountsInLine(line));
    return paid.length ? Math.max(...paid) : null;
}

/** Mots d'un en-tête qui ne sont pas le commerçant. */
const HEADER_NOISE = [
    'quittung',
    'beleg',
    'recu',
    'ticket',
    'quittance',
    'scontrino',
    'ricevuta',
    'bienvenue',
    'willkommen',
    'benvenuti',
    'welcome'
];

/**
 * Commerçant : la première des trois premières lignes qui porte au moins trois lettres, ni montant, ni date, ni
 * numéro de rue (« Rue du Marché 5, 2800 Delémont » est une adresse).
 */
export function readMerchant(text: string): string | null {
    const head = linesOf(text).filter(Boolean).slice(0, 3);
    for (const line of head) {
        const plain = normalize(line);
        if ((plain.match(/[a-z]/g) ?? []).length < 3) continue;
        if (/\d/.test(line) || amountsInLine(line).length) continue;
        if (HEADER_NOISE.some((word) => hasWord(plain, word))) continue;
        return line.replace(/\s{2,}/g, ' ').slice(0, 200);
    }
    return null;
}

/** Moyen de paiement : TWINT, puis espèces, puis carte, sur les lignes qui le nomment. */
export function readPaymentKind(text: string): ReceiptPaymentKind | null {
    const kinds = new Set(
        linesOf(text)
            .map(paymentKindOf)
            .filter((kind): kind is ReceiptPaymentKind => kind !== null)
    );
    for (const kind of ['twint', 'cash', 'carte'] as const) if (kinds.has(kind)) return kind;
    return null;
}

/**
 * Lignes d'articles : avant la première ligne de total ou de sous-total, celles qui finissent par un seul montant et
 * portent un libellé. Gardées seulement si leur somme tombe juste sur le total (au centime), sinon une liste vide.
 */
export function readLines(text: string, total: number | null): ReceiptLine[] {
    if (total === null) return [];
    const found: ReceiptLine[] = [];
    for (const line of linesOf(text)) {
        const plain = normalize(line);
        if (isTotalLine(line) || isNotTotal(plain)) break;
        const amounts = amountsInLine(line);
        if (amounts.length !== 1 || datesIn(line).length) continue;
        const label = line
            .replace(/(chf|eur|fr\.)?\s*-?\d[\d'’ ]*[.,]\d{2}\s*[a-z]?$/i, '')
            .replace(/\s{2,}/g, ' ')
            .trim();
        if ((normalize(label).match(/[a-z]/g) ?? []).length < 2) continue;
        found.push({ label: label.slice(0, 100), amount: amounts[0] });
    }
    const sum = found.reduce((acc, line) => acc + Math.round(line.amount * 100), 0);
    return found.length >= 2 && sum === Math.round(total * 100) ? found : [];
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

/**
 * TVA : lignes qui portent un taux suisse suivi de « % » et un montant, sur une ligne qui nomme la TVA ou sous un titre
 * de TVA (tableau « Taux / Base / TVA »). Le plus petit montant de la ligne est la TVA ; un taux n'est gardé qu'une fois,
 * et seulement si la TVA reste sous le total.
 */
export function readVat(text: string, total: number | null): ReceiptVat[] {
    const found: ReceiptVat[] = [];
    let inVatBlock = false;
    for (const line of linesOf(text)) {
        const plain = normalize(line);
        const named = VAT_WORDS.some((word) => hasWord(plain, word));
        if (named) inVatBlock = true;
        const rateMatch = /(?<![\d.,])(\d{1,2}[.,]\d)\s?%/.exec(line);
        const rate = rateMatch ? Number(rateMatch[1].replace(',', '.')) : null;
        if (rate === null || !SWISS_VAT_RATES.includes(rate) || !(named || inVatBlock)) continue;
        const amounts = amountsInLine(line.replace(rateMatch![0], ' ')).filter((value) => total === null || value < total);
        if (!amounts.length || found.some((vat) => vat.rate === rate)) continue;
        found.push({ rate, amount: Math.min(...amounts) });
    }
    return found;
}

/** Total, date, commerçant, moyen de paiement et lignes lus dans le texte d'un ticket. */
export function readReceipt(text: string, today: string): ReceiptReading {
    const amount = readTotal(text);
    return {
        amount,
        date: readDate(text, today),
        merchant: readMerchant(text),
        paymentKind: readPaymentKind(text),
        lines: readLines(text, amount),
        vat: readVat(text, amount)
    };
}
