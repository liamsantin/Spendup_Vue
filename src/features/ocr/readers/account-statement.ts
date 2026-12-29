/**
 * Lecteur de relevés de compte et de carte en PDF (lot 4, 4.5) : une ligne par opération (date, libellé, montant signé,
 * solde quand il est imprimé). Texte du PDF, sinon OCR. Les lignes ne sont qu'une proposition : elles passent par la
 * même revue qu'un import CSV ou XLSX (doublons, règles, annulation) avant toute écriture.
 *
 * Lecture par colonnes : l'en-tête (Date, Débit, Crédit, Montant, Solde) donne la position de chaque colonne ; un
 * montant est rangé dans la colonne la plus proche. Sans en-tête, le signe vient du montant lui-même (`-`, `CR`), de
 * l'écart entre deux soldes, ou, pour un relevé de carte, d'une dépense par défaut.
 */
import { pageRows, readDocument, type PageRow, type ReadDocumentOptions } from '../document';
import { completeDayMonth, datesIn, dayMonthOf } from '../parse/date';
import type { PageTokens, Token } from '../types';
import { normalizeText } from './text-rules';

export interface StatementRow {
    /** Date de l'opération (`AAAA-MM-JJ`). */
    date: string;
    label: string;
    /** Montant signé : négatif = sortie, positif = entrée. */
    amount: number;
    /** Solde après l'opération, s'il est imprimé. */
    balance: number | null;
    /** Devise imprimée sur la ligne (`EUR 12.50`, colonne Devise), sinon `null` : la revue d'import signale un écart. */
    currency: string | null;
    /** Signe deviné, solde incohérent ou texte lu avec doute par l'OCR. */
    doubtful: boolean;
}

export interface StatementReading {
    rows: StatementRow[];
    /** Relevé de carte de crédit (un montant sans signe est une dépense). */
    card: boolean;
    /** Au moins une ligne lue par OCR. */
    source: 'text' | 'ocr';
}

/** Confiance OCR sous laquelle une ligne est « à vérifier ». */
const DOUBT_CONFIDENCE = 80;
/** Plus grand montant d'une ligne de relevé (un solde peut dépasser le plafond des montants proposés ailleurs). */
const MAX_STATEMENT_AMOUNT = 100_000_000;
const MAX_LABEL = 200;
/** Lignes de suite d'un libellé (détail sous la ligne datée). */
const MAX_CONTINUATION = 2;

const DATE_HEADER = ['date', 'datum', 'data'];
const DEBIT_HEADER = ['debit', 'belastung', 'lastschrift', 'soll', 'addebito', 'dare', 'withdrawal'];
const CREDIT_HEADER = ['credit', 'gutschrift', 'haben', 'accredito', 'avere', 'deposit'];
const AMOUNT_HEADER = ['montant', 'betrag', 'importo', 'amount'];
const BALANCE_HEADER = ['solde', 'saldo', 'balance'];

const CARD_WORDS = ['carte de credit', 'kreditkarte', 'carta di credito', 'credit card', 'releve de carte', 'kartenabrechnung'];

/** Lignes datées qui ne sont pas des opérations : reports, totaux, soldes d'ouverture et de clôture. */
const SKIP_LABELS = [
    'solde reporte',
    'report de solde',
    'solde precedent',
    'ancien solde',
    'nouveau solde',
    'solde final',
    'solde initial',
    'solde au',
    'saldovortrag',
    'ubertrag',
    'alter saldo',
    'neuer saldo',
    'saldo per',
    'saldo al',
    'saldo riportato',
    'riporto',
    'nuovo saldo',
    'opening balance',
    'closing balance',
    'previous balance',
    'new balance',
    'total',
    'totaux',
    'summe',
    'totale'
];

/** Mots admis après un libellé de report ou de total : liaison, période, renvoi de page, devise. */
const PERIOD_WORDS = new Set([
    ...'au du de la le a per vom von bis zum am im der al dal del di as at of on from to the'.split(' '),
    ...'periode periodo period mois monat mese month page seite pagina chf eur usd gbp'.split(' '),
    ...['fr', 'de', 'it', 'en'].flatMap((locale) =>
        (['long', 'short'] as const).flatMap((month) =>
            Array.from({ length: 12 }, (_, index) =>
                normalizeText(new Intl.DateTimeFormat(locale, { month, timeZone: 'UTC' }).format(Date.UTC(2026, index, 1))).replace(
                    /\W/g,
                    ''
                )
            )
        )
    )
]);

/**
 * `skip` : tout le libellé est un report ou un total, suivi au plus d'une date, d'une période ou d'une page. `like` : il
 * commence comme un report ou un total (« Übertrag auf Konto », « Total Energies »), mais c'est peut-être une opération.
 */
function summaryLabel(text: string): 'skip' | 'like' | null {
    const label = normalizeText(text)
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    const starts = SKIP_LABELS.filter((word) => label === word || label.startsWith(`${word} `));
    if (!starts.length) return null;
    const isPeriod = (word: string) => PERIOD_WORDS.has(word) || /^(\d{1,2}|(19|20)\d{2})$/.test(word);
    return starts.some((word) => label.slice(word.length).split(' ').filter(Boolean).every(isPeriod)) ? 'skip' : 'like';
}

/** Montant d'un morceau de texte, avec son signe : `-12.50`, `12.50-`, `1'234.50`, `CHF 12.50`. */
const SIGNED_AMOUNT = /^([-−+]?)(?:CHF|EUR|USD|GBP)?\s?([-−+]?)(\d{1,3}(?:['’ ]\d{3})+|\d+)[.,](\d{2})(-?)$/;

const CURRENCY_CODE = /^(CHF|EUR|USD|GBP)$/;

/** Devise en tête d'un montant (`EUR 12.50`, `-USD 3.00`), sinon `null`. */
function amountCurrency(text: string): string | null {
    return /^[-−+]?(CHF|EUR|USD|GBP)/.exec(text.trim())?.[1] ?? null;
}

interface Amount {
    value: number;
    currency: string | null;
    /** `-1`, `1`, ou `0` si le texte ne dit rien. */
    sign: -1 | 0 | 1;
    center: number;
}

interface Columns {
    date: number | null;
    debit: number | null;
    credit: number | null;
    amount: number | null;
    balance: number | null;
}

function parseSignedAmount(text: string): { value: number; sign: -1 | 0 | 1 } | null {
    const match = SIGNED_AMOUNT.exec(text.trim());
    if (!match) return null;
    const value = Number(match[3].replace(/['’ ]/g, '')) + Number(match[4]) / 100;
    if (!(value > 0) || value >= MAX_STATEMENT_AMOUNT) return null;
    const minus = /[-−]/.test(match[1] + match[2]) || match[5] === '-';
    const plus = match[1] === '+' || match[2] === '+';
    return { value: Math.round(value * 100) / 100, sign: minus ? -1 : plus ? 1 : 0 };
}

const center = (token: Pick<Token, 'x' | 'w'>) => token.x + token.w / 2;

/**
 * Morceaux voisins réunis quand ils forment un montant (`1` + `234.50`, `CHF` + `12.50`, `12.50` + `-`) : une couche
 * texte ou l'OCR coupe parfois un montant à l'espace des milliers.
 */
function mergeAmountTokens(tokens: Token[]): Token[] {
    const merged: Token[] = [];
    for (const token of tokens) {
        const previous = merged[merged.length - 1];
        if (previous) {
            const gap = token.x - (previous.x + previous.w);
            const height = Math.max(previous.h ?? 10, token.h ?? 10);
            const joined = `${previous.text.trim()} ${token.text.trim()}`;
            const tight = `${previous.text.trim()}${token.text.trim()}`;
            const candidate = parseSignedAmount(joined) ? joined : parseSignedAmount(tight) ? tight : null;
            if (gap <= height && candidate && !parseSignedAmount(previous.text)) {
                merged[merged.length - 1] = {
                    ...previous,
                    text: candidate,
                    w: token.x + token.w - previous.x,
                    confidence: Math.min(previous.confidence ?? 100, token.confidence ?? 100)
                };
                continue;
            }
            // « 12.50 » puis « - » ou « CR » : signe imprimé à droite du montant
            if (gap <= height && parseSignedAmount(previous.text) && /^(-|CR|Cr|cr)$/.test(token.text.trim())) {
                merged[merged.length - 1] = { ...previous, text: `${previous.text.trim()}-`, w: token.x + token.w - previous.x };
                continue;
            }
        }
        merged.push({ ...token });
    }
    return merged;
}

function headerColumn(tokens: Token[], labels: readonly string[]): number | null {
    const token = tokens.find((t) => {
        const text = normalizeText(t.text).replace(/[^a-z]/g, '');
        return labels.some((label) => text === label || text.startsWith(label));
    });
    return token ? center(token) : null;
}

/** En-tête d'un tableau d'opérations : une date et au moins une colonne de montant. */
function readHeader(row: PageRow): Columns | null {
    // un en-tête ne porte ni montant ni date (sinon c'est une ligne de texte qui cite ces mots)
    if (row.tokens.some((t) => parseSignedAmount(t.text) || datesIn(t.text).length)) return null;
    const columns: Columns = {
        date: headerColumn(row.tokens, DATE_HEADER),
        debit: headerColumn(row.tokens, DEBIT_HEADER),
        credit: headerColumn(row.tokens, CREDIT_HEADER),
        amount: headerColumn(row.tokens, AMOUNT_HEADER),
        balance: headerColumn(row.tokens, BALANCE_HEADER)
    };
    if (columns.date === null) return null;
    if (columns.debit === null && columns.credit === null && columns.amount === null) return null;
    return columns;
}

type Slot = 'debit' | 'credit' | 'amount' | 'balance';

/** Colonne la plus proche d'un montant, parmi celles de l'en-tête. */
function nearestSlot(columns: Columns, x: number): Slot | null {
    let best: Slot | null = null;
    let distance = Infinity;
    for (const slot of ['debit', 'credit', 'amount', 'balance'] as const) {
        const column = columns[slot];
        if (column === null) continue;
        const d = Math.abs(column - x);
        if (d < distance) {
            distance = d;
            best = slot;
        }
    }
    return best;
}

/** Numéro de carte ou de compte long masqué : seuls les quatre derniers chiffres restent (section 3). */
export function maskLongNumbers(text: string): string {
    return text.replace(/(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g, (digits) => `**** ${digits.replace(/\D/g, '').slice(-4)}`);
}

function cleanLabel(text: string): string {
    return maskLongNumbers(text.replace(/\s+/g, ' ').trim()).slice(0, MAX_LABEL);
}

interface Draft {
    date: string;
    /** Code devise seul sur la ligne (colonne Devise). */
    currency: string | null;
    labelParts: string[];
    amounts: Amount[];
    columns: Columns | null;
    labelX: number;
    doubtful: boolean;
    continuation: number;
    skip: boolean;
}

/**
 * Date d'une opération : complète (`02.12.2026`), ou jour et mois seuls (`02.12.`) complétés par l'année de la date de
 * référence du relevé. Sans référence, l'année en cours est prise et la ligne passe « à vérifier ».
 */
function rowDate(text: string, reference: string | null): { date: string; inferred: boolean; guessedYear: boolean } | null {
    const full = datesIn(text)[0];
    if (full) return { date: full, inferred: false, guessedYear: false };
    const dayMonth = dayMonthOf(text);
    if (!dayMonth) return null;
    const date = completeDayMonth(dayMonth, reference ?? `${new Date().getFullYear()}-12-31`);
    return date ? { date, inferred: true, guessedYear: !reference } : null;
}

/** Ligne datée → brouillon d'opération (montants encore sans colonne), ou `null`. */
function readDatedRow(row: PageRow, columns: Columns | null, reference: string | null): Draft | null {
    const tokens = mergeAmountTokens(row.tokens);
    const first = tokens[0];
    const dated = first ? rowDate(first.text, reference) : null;
    if (!first || !dated || first.text.replace(/[\d./-]/g, '').trim()) return null;
    const date = dated.date;

    const labelParts: string[] = [];
    const amounts: Amount[] = [];
    let currency: string | null = null;
    let labelX = Infinity;
    for (const token of tokens.slice(1)) {
        const text = token.text.trim();
        // date de valeur sans année, sur une ligne datée ainsi : ni montant ni libellé
        if (dated.inferred && dayMonthOf(text)) continue;
        if (CURRENCY_CODE.test(text)) {
            currency ??= text;
            continue;
        }
        const amount = parseSignedAmount(text);
        if (amount) {
            amounts.push({ ...amount, currency: amountCurrency(text), center: center(token) });
            continue;
        }
        // date de valeur ou de comptabilisation : ignorée (aussi sans année quand la ligne en est datée ainsi)
        if (datesIn(text).length && !text.replace(/[\d./-]/g, '').trim()) continue;
        labelParts.push(text);
        labelX = Math.min(labelX, token.x);
    }
    if (!amounts.length) return null;
    const summary = summaryLabel(labelParts.join(' '));
    return {
        date,
        currency,
        labelParts,
        amounts,
        columns,
        labelX,
        doubtful:
            dated.guessedYear || summary === 'like' || tokens.some((t) => t.confidence !== undefined && t.confidence < DOUBT_CONFIDENCE),
        continuation: 0,
        skip: !labelParts.length || summary === 'skip'
    };
}

/** Montant signé et solde d'un brouillon. `previousBalance` sert à deviner le signe d'un montant qui n'en a pas. */
function settle(
    draft: Draft,
    card: boolean,
    previousBalance: number | null
): { amount: number; balance: number | null; guessed: boolean; currency: string | null } {
    const result = settleInner(draft, card, previousBalance);
    return { ...result.value, currency: result.movement?.currency ?? draft.currency };
}

/** Montant signé et solde, avec le montant retenu comme mouvement (pour sa devise). */
function settleInner(
    draft: Draft,
    card: boolean,
    previousBalance: number | null
): { value: { amount: number; balance: number | null; guessed: boolean }; movement: Amount | null } {
    let movement: Amount | null = null;
    let slot: Slot | null = null;
    let balance: number | null = null;

    if (draft.columns) {
        for (const amount of draft.amounts) {
            const nearest = nearestSlot(draft.columns, amount.center);
            if (nearest === 'balance') balance = amount.sign === -1 ? -amount.value : amount.value;
            else if (!movement) {
                movement = amount;
                slot = nearest;
            }
        }
    }
    if (!movement) {
        // sans en-tête : avec deux montants ou plus, le dernier est le solde
        const amounts = draft.amounts;
        movement = amounts[0];
        if (amounts.length >= 2) {
            const last = amounts[amounts.length - 1];
            balance = last.sign === -1 ? -last.value : last.value;
        }
    }

    if (slot === 'debit') return { value: { amount: -movement.value, balance, guessed: false }, movement };
    if (slot === 'credit') return { value: { amount: movement.value, balance, guessed: false }, movement };

    if (card) {
        // relevé de carte : un montant sans signe est un achat ; « - » ou « CR » marque un crédit (remboursement, paiement)
        return { value: { amount: movement.sign === -1 ? movement.value : -movement.value, balance, guessed: false }, movement };
    }
    if (movement.sign !== 0) return { value: { amount: movement.sign * movement.value, balance, guessed: false }, movement };
    if (balance !== null && previousBalance !== null) {
        const delta = Math.round((balance - previousBalance) * 100) / 100;
        if (Math.abs(Math.abs(delta) - movement.value) < 0.005) return { value: { amount: delta, balance, guessed: false }, movement };
    }
    return { value: { amount: -movement.value, balance, guessed: true }, movement };
}

/** Solde d'une ligne de report ou d'ouverture (dernier montant), pour deviner le signe de la ligne suivante. */
function draftBalance(draft: Draft): number | null {
    const last = draft.amounts[draft.amounts.length - 1];
    return last ? (last.sign === -1 ? -last.value : last.value) : null;
}

/** Opérations lues dans les pages d'un relevé. */
export function readStatementPages(pages: PageTokens[]): StatementReading {
    const plain = normalizeText(pages.flatMap((p) => p.tokens.map((t) => t.text)).join(' '));
    const card = CARD_WORDS.some((word) => plain.includes(word));
    const source = pages.some((p) => p.tokens.some((t) => t.confidence !== undefined)) ? 'ocr' : 'text';

    // date de référence (fin de période) : la plus récente date complète du document, pour les dates sans année
    const reference =
        pages
            .flatMap((p) => p.tokens.flatMap((t) => datesIn(t.text)))
            .sort()
            .at(-1) ?? null;
    const rows: StatementRow[] = [];
    let columns: Columns | null = null;
    let previousBalance: number | null = null;

    for (const page of pages) {
        let current: Draft | null = null;
        const flush = () => {
            if (!current) return;
            if (current.skip) {
                previousBalance = draftBalance(current) ?? previousBalance;
            } else {
                const settled = settle(current, card, previousBalance);
                let doubtful = current.doubtful || settled.guessed;
                if (settled.balance !== null && previousBalance !== null) {
                    // contrôle de cohérence : ancien solde + montant = nouveau solde (le signe d'une carte peut être inversé)
                    const expected = Math.round((previousBalance + settled.amount) * 100) / 100;
                    const reversed = Math.round((previousBalance - settled.amount) * 100) / 100;
                    if (Math.abs(expected - settled.balance) >= 0.005 && !(card && Math.abs(reversed - settled.balance) < 0.005))
                        doubtful = true;
                }
                rows.push({
                    date: current.date,
                    label: cleanLabel(current.labelParts.join(' ')),
                    amount: settled.amount,
                    balance: settled.balance,
                    currency: settled.currency,
                    doubtful
                });
                if (settled.balance !== null) previousBalance = settled.balance;
            }
            current = null;
        };

        for (const row of pageRows(page)) {
            const header = readHeader(row);
            if (header) {
                flush();
                columns = header;
                continue;
            }
            const dated = readDatedRow(row, columns, reference);
            if (dated) {
                flush();
                current = dated;
                continue;
            }
            // ligne de suite : sans date ni montant, décalée sous le libellé de l'opération en cours
            const draft = current as Draft | null;
            const text = row.tokens.map((t) => t.text.trim()).join(' ');
            const hasAmount = mergeAmountTokens(row.tokens).some((t) => parseSignedAmount(t.text));
            if (draft && !draft.skip && !hasAmount && draft.continuation < MAX_CONTINUATION && row.tokens[0].x >= draft.labelX - 2) {
                draft.labelParts.push(text);
                draft.continuation += 1;
                continue;
            }
            flush();
        }
        flush();
    }
    return { rows, card, source };
}

/** Lit un relevé sur l'appareil ; `null` si aucune opération n'est trouvée. */
export async function readStatement(file: Blob, options: ReadDocumentOptions): Promise<StatementReading | null> {
    const reading = await readDocument(file, options);
    const statement = readStatementPages(reading.pages);
    return statement.rows.length ? { ...statement, source: reading.source } : null;
}
