/**
 * Lecteur de documents de placement (lot 4, 4.4) : avis d'exécution (achat ou vente d'un titre) et relevé de portefeuille
 * (positions à une date). Texte du PDF, sinon OCR. Proposition pour le formulaire d'opération de placement.
 */
import { documentLines, readDocument, type ReadDocumentOptions } from '../document';
import { amountsInLine } from '../parse/amount';
import { datesIn } from '../parse/date';
import { amountAfterLabel, dateAfterLabel, findLabelLine, normalizeText, plainApostrophes } from './text-rules';

export type SecuritiesCurrency = 'CHF' | 'EUR' | 'USD' | 'GBP';

export interface ExecutionReading {
    kind: 'execution';
    side: 'buy' | 'sell';
    isin: string | null;
    name: string | null;
    quantity: number | null;
    /** Cours d'exécution par unité. */
    price: number | null;
    /** Courtage, droits de timbre et autres frais additionnés. */
    fees: number | null;
    /** Montant net débité ou crédité. */
    total: number | null;
    date: string | null;
    currency: SecuritiesCurrency | null;
}

export interface PortfolioPosition {
    isin: string;
    name: string | null;
    quantity: number | null;
    price: number | null;
    value: number | null;
    currency: SecuritiesCurrency | null;
}

export interface PortfolioReading {
    kind: 'portfolio';
    date: string | null;
    positions: PortfolioPosition[];
}

export type SecuritiesReading = ExecutionReading | PortfolioReading;

const MAX_VALUE = 100_000_000;

const EXECUTION_WORDS = [
    "avis d'execution",
    'avis d execution',
    "decompte d'achat",
    'decompte d achat',
    'decompte de vente',
    'decompte bourse',
    'borsenabrechnung',
    'abrechnung kauf',
    'abrechnung verkauf',
    'kaufabrechnung',
    'verkaufsabrechnung',
    'avviso di esecuzione',
    'conteggio di borsa',
    'conteggio acquisto',
    'conteggio vendita',
    'contract note',
    'trade confirmation'
];
const PORTFOLIO_WORDS = [
    'releve de portefeuille',
    'releve de depot',
    'etat du depot',
    'etat des titres',
    'evaluation du portefeuille',
    'depotauszug',
    'vermogensausweis',
    'depotbewertung',
    'estratto deposito',
    'estratto di deposito',
    'estratto del portafoglio',
    'portfolio statement',
    'custody statement'
];
const BUY_WORDS = ['achat', 'kauf', 'acquisto', 'buy', 'purchase'];
const SELL_WORDS = ['vente', 'verkauf', 'vendita', 'sell', 'sale'];

const QUANTITY_LABELS = ['quantite', 'nombre', 'anzahl', 'stuck', 'nominal', 'quantita', 'quantity', 'units'];
const PRICE_LABELS = [
    "cours d'execution",
    'cours d execution',
    'cours',
    'prix',
    'ausfuhrungskurs',
    'kurs',
    'preis',
    'corso',
    'prezzo',
    'price'
];
const FEE_LABELS = [
    'courtage',
    'commission',
    'droit de timbre',
    'timbre federal',
    'frais',
    'kommission',
    'gebuhren',
    'umsatzabgabe',
    'eidg. abgabe',
    'stempel',
    'commissione',
    'tassa di bollo',
    'spese',
    'brokerage',
    'stamp duty',
    'fees'
];
const TOTAL_LABELS = [
    'montant net',
    'total a debiter',
    'total a crediter',
    'montant total',
    'nettobetrag',
    'endbetrag',
    'belastung',
    'gutschrift',
    'importo netto',
    'importo totale',
    'net amount',
    'total amount'
];
const DATE_LABELS = [
    "date d'execution",
    'date d execution',
    'date de transaction',
    'date de negoce',
    'date de bourse',
    'handelsdatum',
    'abschlussdatum',
    'ausfuhrungsdatum',
    'data di esecuzione',
    'data di negoziazione',
    'trade date'
];
const PORTFOLIO_DATE = /(?:^|\s)(?:au|per|al|as of|stand)\s+(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/i;

const ISIN = /\b([A-Z]{2}[A-Z0-9]{9}\d)\b/g;
const CURRENCY = /\b(CHF|EUR|USD|GBP)\b/;

/** Chiffre de contrôle d'un ISIN (lettres → nombres, puis Luhn). */
export function isinChecksumValid(isin: string): boolean {
    if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false;
    const digits = isin.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
        let n = Number(digits[digits.length - 1 - i]);
        if (i % 2 === 1) {
            n *= 2;
            if (n > 9) n -= 9;
        }
        sum += n;
    }
    return sum % 10 === 0;
}

/** ISIN valides d'une ligne. */
export function isinsIn(line: string): string[] {
    return [...line.toUpperCase().matchAll(ISIN)].map((m) => m[1]).filter(isinChecksumValid);
}

/** Nombre décimal (`1'000`, `12.5`, `0.00125`) : quantité ou cours à plus de deux décimales. */
const DECIMAL = /(?<![\d.,'’])(\d{1,3}(?:['’]\d{3})+|\d+)(?:[.,](\d{1,8}))?(?![\d'’])/g;

function decimalsIn(line: string): number[] {
    const values: number[] = [];
    for (const match of line.matchAll(DECIMAL)) {
        const value = Number(`${match[1].replace(/['’]/g, '')}${match[2] ? `.${match[2]}` : ''}`);
        if (Number.isFinite(value) && value > 0) values.push(value);
    }
    return values;
}

/** Ligne sans les dates, ISIN et pourcentages (leurs chiffres ne sont ni des quantités ni des cours). */
function numericPart(line: string): string {
    return line
        .replace(/\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/g, ' ')
        .replace(ISIN, ' ')
        .replace(/\d+(?:[.,]\d+)?\s*%/g, ' ');
}

/** Premier nombre sur la ligne du libellé (après le libellé), sinon sur la suivante. */
function decimalAfterLabel(lines: string[], labels: readonly string[], position: 'first' | 'last' = 'first'): number | null {
    const index = findLabelLine(lines, labels);
    if (index < 0) return null;
    for (const line of [lines[index], lines[index + 1] ?? '']) {
        const text = normalizeText(line);
        const label = labels.find((candidate) => text.includes(candidate));
        const rest = label ? line.slice(text.indexOf(label) + label.length) : line;
        const values = decimalsIn(numericPart(rest));
        if (values.length) return position === 'first' ? values[0] : values[values.length - 1];
    }
    return null;
}

function hasWord(text: string, words: readonly string[]): boolean {
    return words.some((word) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(text));
}

function currencyOf(text: string): SecuritiesCurrency | null {
    return (CURRENCY.exec(text)?.[1] as SecuritiesCurrency | undefined) ?? null;
}

/** Nom du titre : texte de la ligne de l'ISIN sans ISIN, nombres ni devise ; sinon la ligne précédente. */
function nameNear(lines: string[], index: number): string | null {
    const clean = (line: string) =>
        line
            .replace(ISIN, ' ')
            .replace(CURRENCY, ' ')
            .replace(/(?:^|\s)(?:valor|valeur|isin|titre|titel|titolo|designation|désignation|bezeichnung|security)\s*:?(?=\s|$)/gi, ' ')
            // nombres isolés et ponctuation seule (le point de « nom. » reste)
            .replace(/(?<![A-Za-zÀ-ÿ])[\d'’.,:%–—-]+(?![A-Za-zÀ-ÿ])/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    const own = clean(lines[index]);
    if (/[a-z]{3}/i.test(own)) return own;
    const previous = index > 0 ? clean(lines[index - 1]) : '';
    return /[a-z]{3}/i.test(previous) ? previous : null;
}

function readExecution(lines: string[], plain: string): ExecutionReading {
    const isinIndex = lines.findIndex((line) => isinsIn(line).length > 0);
    const sell = hasWord(plain, SELL_WORDS) && !hasWord(plain, BUY_WORDS);

    let fees = 0;
    let feesFound = false;
    for (const line of lines) {
        const text = normalizeText(line);
        // « Total, frais compris » est un total, pas un frais
        if (!FEE_LABELS.some((label) => text.includes(label)) || TOTAL_LABELS.some((label) => text.includes(label))) continue;
        const amounts = amountsInLine(line, MAX_VALUE);
        if (!amounts.length) continue;
        fees += amounts[amounts.length - 1];
        feesFound = true;
    }

    const priceIndex = findLabelLine(lines, PRICE_LABELS);
    return {
        kind: 'execution',
        side: sell ? 'sell' : 'buy',
        isin: isinIndex >= 0 ? isinsIn(lines[isinIndex])[0] : null,
        name: isinIndex >= 0 ? nameNear(lines, isinIndex) : null,
        quantity: decimalAfterLabel(lines, QUANTITY_LABELS),
        price: decimalAfterLabel(lines, PRICE_LABELS, 'last'),
        fees: feesFound ? Math.round(fees * 100) / 100 : null,
        total: amountAfterLabel(lines, TOTAL_LABELS, MAX_VALUE),
        date: dateAfterLabel(lines, DATE_LABELS) ?? lines.flatMap((line) => datesIn(line))[0] ?? null,
        currency: currencyOf((priceIndex >= 0 ? lines[priceIndex] : '') + ' ' + lines.join(' '))
    };
}

/**
 * Position d'un relevé : `quantité · nom · ISIN · devise · cours · valeur`. La quantité est le premier nombre de la ligne,
 * la valeur le dernier montant, le cours l'avant-dernier.
 */
function readPortfolio(lines: string[]): PortfolioReading {
    const positions: PortfolioPosition[] = [];
    const seen = new Set<string>();
    lines.forEach((line, index) => {
        const isin = isinsIn(line)[0];
        if (!isin || seen.has(isin)) return;
        seen.add(isin);
        // une position tient parfois sur deux lignes : nom et ISIN, puis chiffres (ou l'inverse)
        let numbers = decimalsIn(numericPart(line));
        let source = line;
        if (numbers.length < 2) {
            const neighbour = [lines[index + 1], lines[index - 1]].find(
                (candidate) => candidate && !isinsIn(candidate).length && decimalsIn(numericPart(candidate)).length >= 2
            );
            if (neighbour) {
                numbers = decimalsIn(numericPart(neighbour));
                source = neighbour;
            }
        }
        const amounts = amountsInLine(numericPart(source), MAX_VALUE);
        positions.push({
            isin,
            name: nameNear(lines, index),
            quantity: numbers.length >= 2 ? numbers[0] : null,
            price: amounts.length >= 2 ? amounts[amounts.length - 2] : null,
            value: amounts.length ? amounts[amounts.length - 1] : null,
            currency: currencyOf(line) ?? currencyOf(source)
        });
    });
    const dateMatch = lines.map((line) => PORTFOLIO_DATE.exec(line)).find(Boolean);
    const date = dateMatch ? (datesIn(dateMatch[1])[0] ?? null) : (lines.flatMap((line) => datesIn(line))[0] ?? null);
    return { kind: 'portfolio', date, positions };
}

/** Proposition à partir des lignes de texte ; `null` si ce n'est ni un avis d'exécution ni un relevé de portefeuille. */
export function readSecuritiesText(raw: string[]): SecuritiesReading | null {
    const lines = plainApostrophes(raw);
    const plain = normalizeText(lines.join(' '));
    const portfolio = PORTFOLIO_WORDS.some((word) => plain.includes(word));
    const execution = EXECUTION_WORDS.some((word) => plain.includes(word));
    if (portfolio && !execution) {
        const reading = readPortfolio(lines);
        return reading.positions.length ? reading : null;
    }
    if (!execution && !lines.some((line) => isinsIn(line).length)) return null;
    const reading = readExecution(lines, plain);
    return reading.quantity === null && reading.price === null && reading.total === null ? null : reading;
}

/** Lit un document de placement sur l'appareil ; `null` si rien d'utile n'est trouvé. */
export async function readSecurities(file: Blob, options: ReadDocumentOptions): Promise<SecuritiesReading | null> {
    return readSecuritiesText(documentLines(await readDocument(file, options)));
}
