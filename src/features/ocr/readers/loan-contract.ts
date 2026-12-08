/**
 * Lecteur de contrats de prêt et de contrats hypothécaires (lot 4, 4.4) : prêteur, montant, taux, début, échéance,
 * durée, mensualité, amortissement, tranches d'une hypothèque (fixe, SARON, variable). Texte du PDF, sinon OCR.
 * Proposition pour la fiche d'un passif.
 */
import { documentLines, readDocument, type ReadDocumentOptions } from '../document';
import { amountsInLine } from '../parse/amount';
import { addDays, datesIn } from '../parse/date';
import { amountAfterLabel, dateAfterLabel, findLabelLine, normalizeText, plainApostrophes } from './text-rules';

export type LoanRateType = 'fixed' | 'saron' | 'variable';

export interface LoanTranche {
    amount: number;
    /** Taux annuel en pourcent. */
    rate: number | null;
    type: LoanRateType | null;
    /** Échéance de la tranche. */
    endDate: string | null;
}

export interface LoanReading {
    kind: 'mortgage' | 'loan';
    lender: string | null;
    /** Montant emprunté (somme des tranches pour une hypothèque sans montant total). */
    amount: number | null;
    /** Taux annuel en pourcent (moyenne pondérée des tranches s'il n'est pas écrit). */
    interestRate: number | null;
    startDate: string | null;
    /** Échéance (date de fin, sinon début + durée, sinon dernière tranche). */
    endDate: string | null;
    durationMonths: number | null;
    monthlyPayment: number | null;
    /** Amortissement annuel. */
    yearlyAmortization: number | null;
    tranches: LoanTranche[];
}

/** Plafond d'un montant de prêt (une hypothèque dépasse le plafond des montants proposés ailleurs). */
const MAX_LOAN = 100_000_000;

const MORTGAGE_WORDS = ['hypotheque', 'hypothecaire', 'hypothek', 'ipoteca', 'ipotecario', 'mortgage', 'saron'];
const LOAN_WORDS = [
    'contrat de pret',
    'contrat de credit',
    'credit prive',
    'credit a la consommation',
    'darlehensvertrag',
    'kreditvertrag',
    'privatkredit',
    'contratto di prestito',
    'contratto di credito',
    'credito privato',
    'loan agreement',
    'credit agreement'
];

const AMOUNT_LABELS = [
    'montant du pret',
    'montant du credit',
    'montant de l hypotheque',
    "montant de l'hypotheque",
    'montant hypothecaire',
    'montant total du credit',
    'montant emprunte',
    'darlehensbetrag',
    'kreditbetrag',
    'hypothekarbetrag',
    'hypothekarsumme',
    'importo del prestito',
    'importo del credito',
    'importo ipotecario',
    'loan amount',
    'credit amount',
    'principal'
];
const RATE_LABELS = [
    "taux d'interet",
    'taux d interet',
    'taux annuel effectif',
    'taux annuel',
    'taux',
    'effektiver jahreszins',
    'zinssatz',
    'jahreszins',
    'zins',
    "tasso d'interesse",
    'tasso annuo effettivo',
    'tasso',
    'interest rate',
    'annual rate'
];
const START_LABELS = [
    'date de versement',
    'versement',
    'debut du contrat',
    'date de debut',
    'debut',
    'auszahlung',
    'vertragsbeginn',
    'beginn',
    'data di erogazione',
    'erogazione',
    'inizio',
    'disbursement',
    'start date'
];
const END_LABELS = [
    "date d'echeance",
    'date d echeance',
    'echeance',
    'fin du contrat',
    'remboursement final',
    'falligkeit',
    'vertragsende',
    'ablauf',
    'laufzeit bis',
    'scadenza',
    'maturity',
    'end date'
];
const DURATION_LABELS = ['duree', 'laufzeit', 'durata', 'loan term'];
const MONTHLY_LABELS = [
    'mensualite',
    'rate mensuelle',
    'remboursement mensuel',
    'monatsrate',
    'monatliche rate',
    'rata mensile',
    'monthly payment',
    'monthly instalment',
    'monthly installment'
];
const AMORTIZATION_LABELS = ['amortissement', 'amortisation', 'amortizzazione', 'amortization'];

const TRANCHE_TYPES: { type: LoanRateType; words: string[] }[] = [
    { type: 'saron', words: ['saron'] },
    {
        type: 'fixed',
        words: ['taux fixe', 'hypotheque fixe', 'a taux fixe', 'festhypothek', 'festzins', 'fest', 'tasso fisso', 'fisso', 'fixed']
    },
    { type: 'variable', words: ['variable', 'variabel', 'variabile'] }
];

const RATE = /(\d{1,2}(?:[.,]\d{1,3})?)\s*%/;
const DURATION_MONTHS = /(\d{1,3})\s*(?:mois|monate?n?|mesi|months?)/;
const DURATION_YEARS = /(\d{1,2})\s*(?:ans|annees|jahre?n?|anni|years?)/;

function rateIn(line: string): number | null {
    const match = RATE.exec(line);
    if (!match) return null;
    const value = Number(match[1].replace(',', '.'));
    return value > 0 && value < 30 ? Math.round(value * 1000) / 1000 : null;
}

/** Taux sur la ligne du libellé, sinon sur la suivante. */
function rateAfterLabel(lines: string[], labels: readonly string[]): number | null {
    const index = findLabelLine(lines, labels);
    if (index < 0) return null;
    return rateIn(lines[index]) ?? rateIn(lines[index + 1] ?? '');
}

function durationIn(line: string): number | null {
    const text = normalizeText(line);
    const months = DURATION_MONTHS.exec(text);
    if (months) return Number(months[1]) || null;
    const years = DURATION_YEARS.exec(text);
    return years ? Number(years[1]) * 12 || null : null;
}

/** Date `AAAA-MM-JJ` + `months` mois (jour ramené à la fin du mois si besoin). */
export function addMonths(iso: string, months: number): string {
    const [y, m, d] = iso.split('-').map(Number);
    const target = new Date(Date.UTC(y, m - 1 + months, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(d, lastDay));
    return target.toISOString().slice(0, 10);
}

function trancheType(text: string): LoanRateType | null {
    return (
        TRANCHE_TYPES.find((candidate) => candidate.words.some((word) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(text)))?.type ??
        null
    );
}

/** Tranches d'une hypothèque : lignes qui portent un type de taux (ou « tranche »), un montant d'au moins 1 000 et un taux. */
function readTranches(lines: string[]): LoanTranche[] {
    const tranches: LoanTranche[] = [];
    for (const line of lines) {
        const text = normalizeText(line);
        const type = trancheType(text);
        if (!type && !/(^|[^a-z])(tranche|teilbetrag)([^a-z]|$)/.test(text)) continue;
        const rate = rateIn(line);
        const amounts = amountsInLine(line.replace(RATE, ''), MAX_LOAN).filter((value) => value >= 1000);
        if (!amounts.length || (rate === null && type !== 'saron')) continue;
        const dates = datesIn(line);
        tranches.push({ amount: Math.max(...amounts), rate, type, endDate: dates.length ? dates[dates.length - 1] : null });
    }
    return tranches;
}

/** Proposition à partir des lignes de texte d'un contrat ; `null` si ce n'est ni un prêt ni une hypothèque. */
export function readLoanText(raw: string[]): LoanReading | null {
    const lines = plainApostrophes(raw);
    const plain = normalizeText(lines.join(' '));
    const mortgage = MORTGAGE_WORDS.some((word) => plain.includes(word));
    const loan = LOAN_WORDS.some((word) => plain.includes(word));
    if (!mortgage && !loan) return null;

    const tranches = mortgage ? readTranches(lines) : [];
    const trancheTotal = tranches.reduce((sum, tranche) => sum + tranche.amount, 0);
    let amount = amountAfterLabel(lines, AMOUNT_LABELS, MAX_LOAN);
    if (amount === null && trancheTotal > 0) amount = Math.round(trancheTotal * 100) / 100;

    // plusieurs tranches : taux moyen pondéré (le libellé « taux » ne vise alors qu'une tranche)
    const rated = tranches.filter((tranche) => tranche.rate !== null);
    let interestRate = rated.length >= 2 ? null : rateAfterLabel(lines, RATE_LABELS);
    if (interestRate === null && rated.length) {
        const weight = rated.reduce((sum, tranche) => sum + tranche.amount, 0);
        interestRate = Math.round((rated.reduce((sum, tranche) => sum + tranche.amount * tranche.rate!, 0) / weight) * 1000) / 1000;
    }

    const durationIndex = findLabelLine(lines, DURATION_LABELS);
    const durationMonths = durationIndex >= 0 ? (durationIn(lines[durationIndex]) ?? durationIn(lines[durationIndex + 1] ?? '')) : null;

    const startDate = dateAfterLabel(lines, START_LABELS);
    let endDate = dateAfterLabel(lines, END_LABELS);
    if (endDate === startDate) endDate = null;
    if (!endDate && startDate && durationMonths) endDate = addDays(addMonths(startDate, durationMonths), -1);
    if (!endDate) {
        const ends = tranches.map((tranche) => tranche.endDate).filter((date): date is string => !!date);
        endDate = ends.length ? ends.sort().at(-1)! : null;
    }

    const amortizationIndex = findLabelLine(lines, AMORTIZATION_LABELS);
    let yearlyAmortization: number | null = null;
    if (amortizationIndex >= 0) {
        const line = lines[amortizationIndex];
        const value = amountAfterLabel(lines, AMORTIZATION_LABELS, MAX_LOAN);
        if (value !== null) {
            const text = normalizeText(line);
            const factor = /mensuel|monatlich|mensile|monthly/.test(text)
                ? 12
                : /trimestriel|quartal|trimestrale|quarterly/.test(text)
                  ? 4
                  : /semestriel|halbjahr|semestrale/.test(text)
                    ? 2
                    : 1;
            yearlyAmortization = Math.round(value * factor * 100) / 100;
        }
    }

    // prêteur : première ligne de texte (en-tête), hors titre du contrat
    const lender =
        lines
            .find((line) => {
                const text = normalizeText(line);
                return (
                    /[a-z]{3}/i.test(line) &&
                    !amountsInLine(line, MAX_LOAN).length &&
                    !datesIn(line).length &&
                    !RATE.test(line) &&
                    ![...MORTGAGE_WORDS, ...LOAN_WORDS, 'contrat', 'vertrag', 'contratto', 'agreement'].some((word) => text.includes(word))
                );
            })
            ?.trim() ?? null;

    const reading: LoanReading = {
        kind: mortgage ? 'mortgage' : 'loan',
        lender,
        amount,
        interestRate,
        startDate,
        endDate,
        durationMonths,
        monthlyPayment: amountAfterLabel(lines, MONTHLY_LABELS),
        yearlyAmortization,
        tranches
    };
    return reading.amount === null && reading.interestRate === null && reading.endDate === null ? null : reading;
}

/** Lit un contrat sur l'appareil ; `null` si rien d'utile n'est trouvé. */
export async function readLoanContract(file: Blob, options: ReadDocumentOptions): Promise<LoanReading | null> {
    return readLoanText(documentLines(await readDocument(file, options)));
}
