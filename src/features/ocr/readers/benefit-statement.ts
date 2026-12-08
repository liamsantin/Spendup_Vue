/**
 * Lecteur de décompte de prestations d'une caisse maladie (lot 4, 4.3) : montant facturé, remboursé, franchise et
 * quote-part, date du décompte. Sert à relier le remboursement à la facture et à proposer la nature
 * `medicalReimbursement`. Texte du PDF, sinon OCR.
 */
import { documentLines, readDocument, type ReadDocumentOptions } from '../document';
import { amountAfterLabel, dateAfterLabel, normalizeText } from './text-rules';

export interface BenefitStatementReading {
    insurer: string | null;
    /** Date du décompte. */
    date: string | null;
    /** Montants des factures prises en compte. */
    invoiced: number | null;
    /** Montant remboursé (versé à l'assuré). */
    reimbursed: number | null;
    deductible: number | null;
    coPayment: number | null;
}

const WORDS = ['decompte de prestations', 'leistungsabrechnung', 'conteggio delle prestazioni', 'statement of benefits', 'decompte'];
const INVOICED = [
    'montant facture',
    'total facture',
    'montant des factures',
    'rechnungsbetrag',
    'total rechnungen',
    'importo fatturato',
    'importo della fattura',
    'invoiced'
];
const REIMBURSED = [
    'montant rembourse',
    'remboursement',
    'en votre faveur',
    'zu ihren gunsten',
    'ruckerstattung',
    'vergutung',
    'a vostro favore',
    'rimborso',
    'reimbursed'
];
const DEDUCTIBLE = ['franchise deduite', 'franchise', 'franchigia', 'deductible'];
const CO_PAYMENT = ['quote-part', 'quote part', 'selbstbehalt', 'aliquota percentuale', 'co-payment'];
const DATE = ['date du decompte', 'decompte du', 'abrechnungsdatum', 'datum', 'data del conteggio', 'date'];

export function readBenefitStatementText(lines: string[]): BenefitStatementReading | null {
    const text = normalizeText(lines.join('\n'));
    if (!WORDS.some((word) => text.includes(word))) return null;
    const reading: BenefitStatementReading = {
        insurer: lines.find((line) => /[a-z]{3}/i.test(line) && !/\d/.test(line))?.trim() ?? null,
        date: dateAfterLabel(lines, DATE),
        invoiced: amountAfterLabel(lines, INVOICED),
        reimbursed: amountAfterLabel(lines, REIMBURSED),
        deductible: amountAfterLabel(lines, DEDUCTIBLE),
        coPayment: amountAfterLabel(lines, CO_PAYMENT)
    };
    return reading.reimbursed === null && reading.invoiced === null ? null : reading;
}

/** Lit un décompte sur l'appareil ; `null` si ce n'en est pas un ou si aucun montant n'est trouvé. */
export async function readBenefitStatement(file: Blob, options: ReadDocumentOptions): Promise<BenefitStatementReading | null> {
    return readBenefitStatementText(documentLines(await readDocument(file, options)));
}
