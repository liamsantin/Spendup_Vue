/**
 * Lecteurs de prévoyance (lot 4, 4.4) : certificat LPP, attestation 3a, estimation de rente AVS. Texte du PDF, sinon
 * OCR. Les valeurs sont proposées au simulateur retraite, jamais enregistrées d'office.
 */
import { documentLines, readDocument, type ReadDocumentOptions } from '../document';
import { amountAfterLabel, findLabelLine, normalizeText } from './text-rules';

/** Plafond des montants de prévoyance : un avoir LPP dépasse souvent 100 000. */
const PENSION_MAX = 100_000_000;

function amount(lines: string[], labels: readonly string[]): number | null {
    return amountAfterLabel(lines, labels, PENSION_MAX);
}

export interface LppCertificateReading {
    kind: 'lpp';
    fund: string | null;
    insuredSalary: number | null;
    /** Avoir de vieillesse actuel. */
    retirementAssets: number | null;
    maxBuyIn: number | null;
    /** Rente annuelle projetée à l'âge de référence. */
    projectedPension: number | null;
    projectedCapital: number | null;
    /** Taux de conversion en %, s'il est imprimé. */
    conversionRate: number | null;
}

export interface Pillar3aReading {
    kind: 'pillar3a';
    provider: string | null;
    balance: number | null;
}

export interface AvsEstimateReading {
    kind: 'avs';
    /** Rente mensuelle estimée. */
    monthlyPension: number | null;
}

export type PensionReading = LppCertificateReading | Pillar3aReading | AvsEstimateReading;

const LPP_WORDS = [
    'certificat de prevoyance',
    'certificat lpp',
    'vorsorgeausweis',
    'certificato di previdenza',
    'caisse de pension',
    'pensionskasse',
    'cassa pensione',
    'lpp',
    'bvg'
];
const PILLAR3A_WORDS = ['3a', 'pilier 3a', 'saule 3a', 'pilastro 3a', 'prevoyance liee', 'gebundene vorsorge', 'previdenza vincolata'];
const AVS_WORDS = ['avs', 'ahv', 'estimation de rente', 'rentenvorausberechnung', 'calcolo anticipato', 'rente de vieillesse estimee'];

const SALARY = ['salaire assure', 'versicherter lohn', 'salario assicurato', 'insured salary'];
const ASSETS = [
    'avoir de vieillesse au',
    'avoir de vieillesse actuel',
    'avoir de vieillesse',
    'altersguthaben per',
    'altersguthaben',
    'avere di vecchiaia',
    'retirement assets'
];
const BUY_IN = [
    'rachat maximal',
    'rachat possible',
    'einkauf maximal',
    'moglicher einkauf',
    'maximaler einkauf',
    'riscatto massimo',
    'riscatto possibile'
];
const PENSION = [
    'rente de vieillesse projetee',
    'rente de vieillesse annuelle',
    'rente annuelle projetee',
    'projizierte altersrente',
    'altersrente',
    'rendita di vecchiaia'
];
const CAPITAL = [
    'capital de vieillesse projete',
    'capital projete',
    'projiziertes altersguthaben',
    'projiziertes altersskapital',
    'altersskapital',
    'avere di vecchiaia previsto',
    'capitale di vecchiaia'
];
const RATE = ['taux de conversion', 'umwandlungssatz', 'aliquota di conversione', 'conversion rate'];
const BALANCE = ['solde au', 'solde', 'avoir au', 'avoir', 'guthaben per', 'guthaben', 'saldo', 'kontostand', 'balance'];
const AVS_MONTHLY = [
    'rente mensuelle',
    'rente de vieillesse mensuelle',
    'monatliche altersrente',
    'monatsrente',
    'rendita mensile',
    'monthly pension'
];

function hasAny(text: string, words: readonly string[]): boolean {
    return words.some((word) => new RegExp(`(^|[^a-z0-9])${word}([^a-z0-9]|$)`).test(text));
}

/** Première ligne de l'en-tête qui porte des lettres et ni montant ni date : la caisse ou la banque. */
function headerName(lines: string[]): string | null {
    return lines.find((line) => /[a-z]{3}/i.test(line) && !/\d/.test(line))?.trim() ?? null;
}

/** Taux en % sur la ligne du libellé (« 6,8 % », « 5.40% »). */
function rateAfterLabel(lines: string[], labels: readonly string[]): number | null {
    const index = findLabelLine(lines, labels);
    if (index < 0) return null;
    const match = /(\d{1,2}(?:[.,]\d{1,3})?)\s*%/.exec(`${lines[index]} ${lines[index + 1] ?? ''}`);
    const rate = match ? Number(match[1].replace(',', '.')) : null;
    return rate !== null && rate > 0 && rate <= 15 ? rate : null;
}

export function readLppText(lines: string[]): LppCertificateReading {
    return {
        kind: 'lpp',
        fund: headerName(lines),
        insuredSalary: amount(lines, SALARY),
        retirementAssets: amount(lines, ASSETS),
        maxBuyIn: amount(lines, BUY_IN),
        projectedPension: amount(lines, PENSION),
        projectedCapital: amount(lines, CAPITAL),
        conversionRate: rateAfterLabel(lines, RATE)
    };
}

export function readPillar3aText(lines: string[]): Pillar3aReading {
    return { kind: 'pillar3a', provider: headerName(lines), balance: amount(lines, BALANCE) };
}

export function readAvsText(lines: string[]): AvsEstimateReading {
    let monthly = amount(lines, AVS_MONTHLY);
    if (monthly === null) {
        // estimation sans libellé mensuel : la rente annuelle divisée par 12
        const yearly = amount(lines, ['rente annuelle', 'jahresrente', 'rendita annua']);
        monthly = yearly === null ? null : Math.round((yearly / 12) * 100) / 100;
    }
    return { kind: 'avs', monthlyPension: monthly };
}

/** Reconnaît le document (LPP, 3a, AVS) d'après ses mots, puis le lit. `null` si rien d'utile n'est trouvé. */
export function readPensionText(lines: string[]): PensionReading | null {
    const text = normalizeText(lines.join('\n'));
    const lpp = hasAny(text, LPP_WORDS) || findLabelLine(lines, ASSETS) >= 0;
    if (lpp) {
        const reading = readLppText(lines);
        const { retirementAssets, projectedPension, projectedCapital, maxBuyIn } = reading;
        if ([retirementAssets, projectedPension, projectedCapital, maxBuyIn].some((v) => v !== null)) return reading;
    }
    if (hasAny(text, PILLAR3A_WORDS)) {
        const reading = readPillar3aText(lines);
        if (reading.balance !== null) return reading;
    }
    if (hasAny(text, AVS_WORDS)) {
        const reading = readAvsText(lines);
        if (reading.monthlyPension !== null) return reading;
    }
    return null;
}

/** Lit un document de prévoyance sur l'appareil. */
export async function readPension(file: Blob, options: ReadDocumentOptions): Promise<PensionReading | null> {
    return readPensionText(documentLines(await readDocument(file, options)));
}
