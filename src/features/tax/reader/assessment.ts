import type { TaxAssessmentKind } from '@/features/tax/types';
import { buildRows } from './engine';
import type { PageTokens, Token } from './types';

/**
 * Lecture d'une décision de taxation ou d'un décompte en PDF natif (couche texte, sur l'appareil, aucun envoi réseau).
 * Les formulaires diffèrent d'un canton à l'autre : la lecture se fait par libellés (fr, de, it), sur la ligne visuelle
 * du libellé, en prenant le montant le plus à droite. Rien n'est enregistré : le résultat pré-remplit le formulaire,
 * que la personne relit avant d'enregistrer.
 */

export type AssessmentAmountField = 'taxableIncome' | 'taxableWealth' | 'totalTax' | 'installmentsPaid' | 'interest' | 'balance';

export interface AssessmentRead {
    competence: 'cantonal' | 'federal' | null;
    kind: TaxAssessmentKind | null;
    /** Période fiscale lue sur le document. */
    year: number | null;
    issuedAt: string | null;
    paymentDueDate: string | null;
    amounts: Partial<Record<AssessmentAmountField, number>>;
    /** Champs trouvés plusieurs fois avec des montants différents : le premier est gardé, à vérifier. */
    ambiguous: AssessmentAmountField[];
    /**
     * Contrôle impôt + intérêts − acomptes = solde : `ok`, `mismatch` (écart de plus de 5 centimes),
     * `missing` (un des montants n'a pas été lu).
     */
    check: 'ok' | 'mismatch' | 'missing';
}

/** Minuscules, sans accents, apostrophes unifiées. */
export function normalizeText(text: string): string {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’ʼ`]/g, "'").toLowerCase();
}

/** Ordre de priorité : un libellé qui correspond à plusieurs champs va au premier (ex. « intérêts sur acomptes »). */
const FIELD_PATTERNS: [AssessmentAmountField, RegExp][] = [
    [
        'balance',
        /\bsolde\b|montant (a payer|en votre faveur|a rembourser|a restituer)|\bsaldo\b|restbetrag|nachzahlung|guthaben|zu ihren gunsten|zu bezahlen|ruckerstattung|importo (da pagare|a vostro favore)/
    ],
    ['interest', /\binterets?\b|zins|\binteress[ei]\b/],
    [
        'installmentsPaid',
        /\bacomptes?\b|versements? (effectues|recus)|paiements? (effectues|recus)|akonto|vorauszahlung|bereits bezahlt|geleistete zahlungen|\bacconti\b|rate (versate|pagate)|pagamenti (effettuati|ricevuti)/
    ],
    [
        'totalTax',
        /impots? total|total (de l'|des |de )?impots?|montant (total )?de l'impot|steuerbetrag|total (der )?steuern?|steuern total|gesamtsteuer|imposta totale|totale (delle )?impost[ae]|importo (totale )?dell'imposta/
    ],
    ['taxableIncome', /revenu imposable|steuerbares einkommen|reddito imponibile/],
    ['taxableWealth', /fortune imposable|steuerbares vermogen|sostanza imponibile/]
];

/** Libellés d'un montant en faveur de la personne (remboursement, intérêt rémunératoire). */
const IN_FAVOUR =
    /en votre faveur|a (vous )?rembourser|a restituer|remboursement|remuneratoire|guthaben|zu ihren gunsten|ruckerstattung|ruckzahlung|vergutungszins|a vostro (favore|credito)|rimborso|remunerativ/;

/** Mots d'une ligne d'échéance de paiement. */
const DUE =
    /echeance|payable|a payer (jusqu'au|d'ici|avant)|delai de paiement|zahlbar|falligkeit|fallig|zahlungsfrist|scadenza|pagabile|da pagare entro/;
/** Mots d'une ligne qui date le document. */
const ISSUED = /\bdate\b|\bdatum\b|\bdata\b|,\s*le\b|,\s*den\b|,\s*il\b|emis le|etabli le|notifie le/;

const KIND_PATTERNS: [TaxAssessmentKind, RegExp][] = [
    ['correction', /decision sur reclamation|einspracheentscheid|decisione su reclamo/],
    ['intermediateStatement', /decompte intermediaire|zwischenabrechnung|conteggio intermedio/],
    ['finalStatement', /decompte final|decompte definitif|schlussabrechnung|conteggio finale/],
    [
        'assessment',
        /decision de taxation|avis de taxation|bordereau|veranlagungsverfugung|veranlagungsentscheid|decisione di tassazione|notifica di tassazione/
    ]
];

const COMPETENCE_PATTERNS: ['cantonal' | 'federal', RegExp][] = [
    ['federal', /impot federal direct|direkte bundessteuer|imposta federale diretta|\bifd\b|\bdbst\b/],
    [
        'cantonal',
        /impots? cantona|impots? communa|\bicc\b|staats- und gemeindesteuer|kantonssteuer|kantons- und gemeindesteuer|imposta cantonale|imposte cantonali/
    ]
];

const MONTHS: Record<string, number> = {
    janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12,
    januar: 1, februar: 2, marz: 3, april: 4, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, dezember: 12,
    gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8, settembre: 9, ottobre: 10, dicembre: 12
}; // prettier-ignore

const NUMERIC_DATE = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/;
const WORD_DATE = new RegExp(`\\b(\\d{1,2})(?:er|\\.)?\\s+(${Object.keys(MONTHS).join('|')})\\s+(\\d{4})\\b`);

function isoDate(year: number, month: number, day: number): string | null {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Première date d'un texte normalisé (12.03.2026, 12/03/2026, 12 mars 2026, 12. März 2026), en ISO. */
export function findDate(text: string): string | null {
    const numeric = NUMERIC_DATE.exec(text);
    const word = WORD_DATE.exec(text);
    const first = numeric && word ? (numeric.index <= word.index ? numeric : word) : (numeric ?? word);
    if (!first) return null;
    const month = first === word ? MONTHS[first[2]] : Number(first[2]);
    return isoDate(Number(first[3]), month, Number(first[1]));
}

/** Montant suisse d'un morceau de texte : 1'234.50, 1234.–, 1 234,50, -120.00, 120.00-. */
export function parseSwissAmount(raw: string): number | null {
    let text = raw
        .replace(/^(chf|fr\.)/i, '')
        .replace(/[–—]/g, '-')
        .trim();
    let negative = false;
    if (/^-\d/.test(text)) {
        negative = true;
        text = text.slice(1);
    } else if (/\d[.,]\d{2}-$/.test(text)) {
        negative = true;
        text = text.slice(0, -1);
    }
    text = text.replace(/[.,]-+$/, '');
    if (!/^\d{1,3}(?:['’"°   ]\d{3})*(?:[.,]\d{1,2})?$|^\d+(?:[.,]\d{1,2})?$/.test(text)) return null;
    const value = Number(text.replace(/['’"°   ]/g, '').replace(',', '.'));
    if (!Number.isFinite(value)) return null;
    return negative ? -value : value;
}

/** Montant le plus à droite d'une ligne visuelle (les montants sont alignés à droite). Une année seule n'en est pas un. */
function rightmostAmount(row: Token[]): number | null {
    for (let index = row.length - 1; index >= 0; index--) {
        const text = row[index].text;
        if (/%$/.test(text)) continue;
        const value = parseSwissAmount(text);
        if (value === null) continue;
        if (/^(19|20)\d{2}$/.test(text)) continue;
        return value;
    }
    return null;
}

function earliest<T>(text: string, patterns: [T, RegExp][]): T | null {
    let best: { value: T; index: number } | null = null;
    for (const [value, pattern] of patterns) {
        const match = pattern.exec(text);
        if (match && (!best || match.index < best.index)) best = { value, index: match.index };
    }
    return best?.value ?? null;
}

/** Lit une décision ou un décompte déjà extrait : `null` si rien d'utile n'y est reconnu. */
export function readAssessmentPages(pages: PageTokens[]): AssessmentRead | null {
    const rows = pages.flatMap((page) => buildRows(page.tokens));
    const lines = rows.map((row) => ({ row, text: normalizeText(row.map((token) => token.text).join(' ')) }));
    const all = lines.map((line) => line.text).join('\n');

    const amounts: AssessmentRead['amounts'] = {};
    const ambiguous = new Set<AssessmentAmountField>();
    let issuedAt: string | null = null;
    let paymentDueDate: string | null = null;

    for (const [index, { row, text }] of lines.entries()) {
        const date = findDate(text);
        if (date && DUE.test(text)) paymentDueDate ??= date;
        else if (date && ISSUED.test(text)) issuedAt ??= date;

        const field = FIELD_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0];
        if (!field) continue;
        // Scan penché : le montant d'un libellé tombe parfois seul sur la ligne visuelle suivante.
        const next = lines[index + 1]?.row;
        const raw = rightmostAmount(row) ?? (next?.length === 1 ? rightmostAmount(next) : null);
        if (raw === null) continue;
        let value = raw;
        if ((field === 'balance' || field === 'interest') && value > 0 && IN_FAVOUR.test(text)) value = -value;
        if (field === 'installmentsPaid' || field === 'totalTax' || field === 'taxableIncome' || field === 'taxableWealth') {
            value = Math.abs(value);
        }
        const known = amounts[field];
        if (known === undefined) amounts[field] = value;
        else if (Math.abs(known - value) > 0.004) ambiguous.add(field);
    }

    const kind = earliest(all, KIND_PATTERNS);
    if (!kind && !Object.keys(amounts).length) return null;

    const yearMatch =
        /(?:periode fiscale|annee fiscale|steuerperiode|steuerjahr|periodo fiscale|anno fiscale)\D{0,20}((?:19|20)\d{2})/.exec(all);
    const { totalTax, interest, installmentsPaid, balance } = amounts;
    let check: AssessmentRead['check'] = 'missing';
    if (totalTax !== undefined && balance !== undefined && installmentsPaid !== undefined) {
        check = Math.abs(totalTax + (interest ?? 0) - installmentsPaid - balance) <= 0.05 ? 'ok' : 'mismatch';
    }

    return {
        competence: earliest(all, COMPETENCE_PATTERNS),
        kind,
        year: yearMatch ? Number(yearMatch[1]) : null,
        issuedAt,
        paymentDueDate,
        amounts,
        ambiguous: [...ambiguous],
        check
    };
}
