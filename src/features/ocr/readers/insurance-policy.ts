/**
 * Lecteur de polices d'assurance (lot 4, 4.2) : assureur, numéro, prime et périodicité, début, échéance, franchise,
 * délai de résiliation. Texte du PDF, sinon OCR. Proposition pour la fiche d'assurance d'une charge récurrente.
 */
import { documentLines, readDocument, type ReadDocumentOptions } from '../document';
import { amountsInLine } from '../parse/amount';
import { datesIn } from '../parse/date';
import { amountAfterLabel, dateAfterLabel, findLabelLine, normalizeText, valueAfterLabel } from './text-rules';

export interface PolicyReading {
    insurer: string | null;
    policyNumber: string | null;
    /** Prime par période (`frequency`). */
    premium: number | null;
    frequency: 'mensuel' | 'trimestriel' | 'semestriel' | 'annuel' | null;
    startDate: string | null;
    /** Échéance du contrat (date de renouvellement). */
    endDate: string | null;
    /** Franchise en francs ; 0 si « aucune ». */
    deductible: number | null;
    /** Délai de résiliation en mois. */
    noticeMonths: number | null;
    /** Assurance obligatoire des soins (LAMal / KVG / LAMal). */
    lamal: boolean;
    /** Modèle d'assurance LAMal, s'il est nommé. */
    lamalModel: LamalModel | null;
}

export type LamalModel = 'standard' | 'familyDoctor' | 'hmo' | 'telmed';

const LAMAL_WORDS = [
    'lamal',
    'kvg',
    'okp',
    'assurance obligatoire des soins',
    'assurance de base',
    'assurance-maladie obligatoire',
    'obligatorische krankenpflegeversicherung',
    'grundversicherung',
    'assicurazione obbligatoria delle cure',
    'assicurazione di base'
];

const LAMAL_MODELS: { model: LamalModel; words: string[] }[] = [
    { model: 'telmed', words: ['telmed', 'telemedecine', 'telmedizin', 'telemedicina', 'callmed', 'medcall'] },
    { model: 'hmo', words: ['hmo', 'reseau de sante', 'gesundheitszentrum', 'rete sanitaria'] },
    { model: 'familyDoctor', words: ['medecin de famille', 'hausarzt', 'medico di famiglia', 'family doctor'] },
    { model: 'standard', words: ['modele standard', 'standardmodell', 'modello standard', 'libre choix du medecin', 'freie arztwahl'] }
];

const NUMBER_LABELS = [
    'numero de police',
    'police n',
    'police no',
    'no de police',
    'policennummer',
    'police-nr',
    'polizza n',
    'numero di polizza',
    'policy number',
    'policy no'
];
const START_LABELS = ['debut du contrat', 'debut', 'entree en vigueur', 'vertragsbeginn', 'beginn', 'inizio', 'start date'];
const END_LABELS = [
    'echeance du contrat',
    'echeance',
    'fin du contrat',
    'vertragsablauf',
    'ablauf',
    'scadenza del contratto',
    'scadenza',
    'expiry',
    'end date'
];
const DEDUCTIBLE_LABELS = ['franchise', 'selbstbehalt', 'franchigia', 'deductible'];
const NOTICE = /(\d{1,2})\s*(?:mois|monate?n?|mesi|months?)/i;
const NOTICE_LABELS = ['resiliation', 'kundigung', 'disdetta', 'notice'];

const PREMIUM_LABELS: { labels: string[]; frequency: NonNullable<PolicyReading['frequency']> }[] = [
    { labels: ['prime annuelle', 'jahresprämie', 'jahrespramie', 'premio annuo', 'premio annuale', 'annual premium'], frequency: 'annuel' },
    { labels: ['prime semestrielle', 'halbjahrespramie', 'premio semestrale'], frequency: 'semestriel' },
    { labels: ['prime trimestrielle', 'quartalspramie', 'premio trimestrale'], frequency: 'trimestriel' },
    { labels: ['prime mensuelle', 'monatspramie', 'monatliche pramie', 'premio mensile', 'monthly premium'], frequency: 'mensuel' }
];

/** Proposition à partir des lignes de texte d'une police. */
export function readPolicyText(lines: string[]): PolicyReading {
    let premium: number | null = null;
    let frequency: PolicyReading['frequency'] = null;
    for (const candidate of PREMIUM_LABELS) {
        const amount = amountAfterLabel(lines, candidate.labels);
        if (amount !== null) {
            premium = amount;
            frequency = candidate.frequency;
            break;
        }
    }
    if (premium === null) {
        premium = amountAfterLabel(lines, ['prime', 'pramie', 'premio', 'premium']);
        const text = normalizeText(lines.join(' '));
        if (premium !== null)
            frequency = /mensuel|monatlich|mensile|monthly/.test(text)
                ? 'mensuel'
                : /annuel|jahrlich|annuo|annual/.test(text)
                  ? 'annuel'
                  : null;
    }

    const deductibleIndex = findLabelLine(lines, DEDUCTIBLE_LABELS);
    let deductible: number | null = null;
    if (deductibleIndex >= 0) {
        const line = lines[deductibleIndex];
        const amounts = amountsInLine(line);
        deductible = amounts.length ? amounts[amounts.length - 1] : /aucune|keine|nessuna|none/.test(normalizeText(line)) ? 0 : null;
    }

    const noticeIndex = findLabelLine(lines, NOTICE_LABELS);
    const noticeMatch = noticeIndex >= 0 ? NOTICE.exec(lines[noticeIndex]) : null;

    const number = valueAfterLabel(lines, NUMBER_LABELS)?.split(/\s{2,}|\s(?=[A-Za-z]{4,})/)[0] ?? null;
    const insurer = lines.find((line) => /[a-z]{3}/i.test(line) && !amountsInLine(line).length && !datesIn(line).length) ?? null;

    const plain = normalizeText(lines.join(' '));
    const lamal = LAMAL_WORDS.some((word) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(plain));
    const lamalModel = lamal ? (LAMAL_MODELS.find((m) => m.words.some((word) => plain.includes(word)))?.model ?? null) : null;

    return {
        lamal,
        lamalModel,
        insurer: insurer?.trim() ?? null,
        policyNumber: number && /\d/.test(number) ? number : null,
        premium,
        frequency,
        startDate: dateAfterLabel(lines, START_LABELS),
        endDate: dateAfterLabel(lines, END_LABELS),
        deductible,
        noticeMonths: noticeMatch ? Number(noticeMatch[1]) : null
    };
}

/** Lit une police sur l'appareil ; `null` si ni prime ni numéro ni échéance ne sont trouvés. */
export async function readPolicy(file: Blob, options: ReadDocumentOptions): Promise<PolicyReading | null> {
    const reading = readPolicyText(documentLines(await readDocument(file, options)));
    return reading.premium === null && reading.policyNumber === null && reading.endDate === null ? null : reading;
}
