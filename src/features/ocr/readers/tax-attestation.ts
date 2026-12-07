/**
 * Lecteur d'attestations fiscales (lot 4, 4.3) : don, frais de garde, primes d'assurance maladie, intérêts d'une
 * dette. Reconnaît la sorte d'attestation, son montant et son année. Texte du PDF, sinon OCR.
 */
import { documentLines, readDocument, type ReadDocumentOptions } from '../document';
import { amountAfterLabel, normalizeText } from './text-rules';

export type AttestationKind = 'donation' | 'childcare' | 'healthPremiums' | 'debtInterest';

export interface AttestationReading {
    kind: AttestationKind;
    issuer: string | null;
    year: number | null;
    amount: number;
    fromOcr: boolean;
}

const KINDS: { kind: AttestationKind; words: string[]; labels: string[] }[] = [
    {
        kind: 'donation',
        words: [
            'attestation de don',
            'attestation de dons',
            'spendenbescheinigung',
            'spendenbestatigung',
            'attestazione di donazione',
            'donation receipt'
        ],
        labels: [
            'montant du don',
            'total des dons',
            'montant total',
            'spendenbetrag',
            'total spenden',
            'importo della donazione',
            'total',
            'montant'
        ]
    },
    {
        kind: 'childcare',
        words: [
            'frais de garde',
            'creche',
            'accueil extrafamilial',
            'betreuungskosten',
            'kita',
            'kinderkrippe',
            'spese di custodia',
            'asilo nido'
        ],
        labels: ['montant facture', 'total facture', 'total des frais', 'total', 'betrag', 'totale', 'montant']
    },
    {
        kind: 'healthPremiums',
        words: [
            'attestation de primes',
            'primes lamal',
            'primes d assurance maladie',
            'krankenkassenpramien',
            'pramienbestatigung',
            'pramienbescheinigung',
            'attestazione dei premi'
        ],
        labels: ['total des primes', 'primes payees', 'total', 'pramien total', 'bezahlte pramien', 'premi pagati', 'totale']
    },
    {
        kind: 'debtInterest',
        words: [
            "attestation d'interets",
            'interets debiteurs',
            'interets hypothecaires',
            'zinsbescheinigung',
            'schuldzinsen',
            'hypothekarzins',
            'interessi passivi',
            'interessi ipotecari'
        ],
        labels: [
            'interets payes',
            'total des interets',
            'interets',
            'bezahlte zinsen',
            'zinsen total',
            'zinsen',
            'interessi pagati',
            'interessi'
        ]
    }
];

/** Plafond d'un montant d'attestation. */
const MAX = 10_000_000;

export function readAttestationText(lines: string[], fromOcr = false): AttestationReading | null {
    const text = normalizeText(lines.join(' '));
    const match = KINDS.find((entry) => entry.words.some((word) => text.includes(word)));
    if (!match) return null;
    const amount = amountAfterLabel(lines, match.labels, MAX);
    if (amount === null) return null;
    const year = /(?:annee|jahr|anno|year|exercice|periode)\D{0,12}(20\d{2})/.exec(text) ?? /31\.12\.(20\d{2})/.exec(text);
    return {
        kind: match.kind,
        issuer: lines.find((line) => /[a-z]{3}/i.test(line) && !/\d/.test(line))?.trim() ?? null,
        year: year ? Number(year[1]) : null,
        amount,
        fromOcr
    };
}

/** Lit une attestation sur l'appareil ; `null` si la sorte ou le montant ne sont pas reconnus. */
export async function readAttestation(file: Blob, options: ReadDocumentOptions): Promise<AttestationReading | null> {
    const reading = await readDocument(file, options);
    return readAttestationText(documentLines(reading), reading.source === 'ocr');
}
