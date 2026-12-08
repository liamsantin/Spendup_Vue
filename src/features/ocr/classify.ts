/**
 * Type d'un document reconnu à son texte (lot 4, phase 7) : des libellés caractéristiques en français, allemand,
 * italien et anglais, pondérés. Sert au dépôt d'un fichier (proposer le lecteur et l'écran où l'utiliser) et au
 * classement (dossier, nom, date). Aucune lecture de champ ici : les lecteurs de chaque module s'en chargent.
 */
import { datesIn } from './parse/date';
import { normalizeText, plainApostrophes } from './readers/text-rules';

export const DOCUMENT_KINDS = [
    'qrBill',
    'salaryCertificate',
    'taxDecision',
    'taxAttestation',
    'lppCertificate',
    'pillar3a',
    'avsEstimate',
    'insurancePolicy',
    'benefitStatement',
    'accountStatement',
    'securities',
    'loanContract',
    'lease',
    'bill',
    'receipt'
] as const;

export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/** Libellés (texte normalisé : minuscules, sans accents, apostrophe droite) : `strong` vaut 3 points, `weak` 1. */
const RULES: Record<DocumentKind, { strong: readonly string[]; weak: readonly string[] }> = {
    qrBill: {
        strong: ['section paiement', 'zahlteil', 'sezione pagamento', 'payment part', 'empfangsschein', 'ricevuta'],
        weak: ['recepisse', 'compte / payable a', 'konto / zahlbar an', 'reference']
    },
    salaryCertificate: {
        strong: ['certificat de salaire', 'lohnausweis', 'certificato di salario', 'salary certificate'],
        weak: ['salaire brut', 'bruttolohn', 'salaire net', 'nettolohn', 'cotisations avs']
    },
    taxDecision: {
        strong: [
            'decision de taxation',
            'avis de taxation',
            'veranlagungsverfugung',
            'decisione di tassazione',
            'decompte final',
            'schlussrechnung',
            "declaration d'impot",
            'steuererklarung',
            "dichiarazione d'imposta"
        ],
        weak: ['revenu imposable', 'steuerbares einkommen', 'fortune imposable', 'impot cantonal', 'periode fiscale']
    },
    taxAttestation: {
        strong: [
            'attestation de don',
            'spendenbestatigung',
            'attestation de frais de garde',
            "attestation d'interets",
            'zinsausweis',
            'attestation de primes',
            'pramienbestatigung',
            'attestation fiscale'
        ],
        weak: ['attestation', 'bestatigung', 'deductible', 'abzugsfahig']
    },
    lppCertificate: {
        strong: ['certificat de prevoyance', 'vorsorgeausweis', 'certificato di previdenza', 'certificat lpp', 'pension fund certificate'],
        weak: ['avoir de vieillesse', 'altersguthaben', 'rachat', 'einkauf', 'caisse de pension', 'pensionskasse']
    },
    pillar3a: {
        strong: ['pilier 3a', '3e pilier', 'saule 3a', 'pilastro 3a', 'pillar 3a', 'prevoyance liee', 'gebundene vorsorge'],
        weak: ['versement', 'einzahlung', 'avoir de prevoyance']
    },
    avsEstimate: {
        strong: ['calcul anticipe de la rente', 'rentenvorausberechnung', 'calcolo anticipato della rendita', 'compte individuel'],
        weak: ['rente de vieillesse', 'altersrente', 'caisse de compensation', 'ausgleichskasse', 'avs']
    },
    insurancePolicy: {
        strong: ["police d'assurance", 'versicherungspolice', 'polizza assicurativa', 'insurance policy', "certificat d'assurance"],
        weak: ['police', 'polizze', 'polizza', 'prime', 'pramie', 'premio', 'franchise', 'lamal', 'kvg', 'assure']
    },
    benefitStatement: {
        strong: ['decompte de prestations', 'leistungsabrechnung', 'conteggio delle prestazioni', 'statement of benefits'],
        weak: ['quote-part', 'selbstbehalt', 'aliquota', 'participation aux couts', 'kostenbeteiligung']
    },
    accountStatement: {
        strong: ['releve de compte', 'kontoauszug', 'estratto conto', 'account statement', 'releve de carte', 'kartenabrechnung'],
        weak: ['solde reporte', 'saldovortrag', 'nouveau solde', 'neuer saldo', 'debit', 'credit', 'belastung', 'gutschrift']
    },
    securities: {
        strong: [
            "avis d'execution",
            'borsenabrechnung',
            "conferma d'esecuzione",
            'releve de portefeuille',
            'depotauszug',
            'estratto deposito'
        ],
        weak: ['isin', 'courtage', 'droit de timbre', 'umsatzabgabe', 'quantite', 'cours']
    },
    loanContract: {
        strong: [
            'contrat de credit',
            'kreditvertrag',
            'contratto di credito',
            'contrat de pret',
            'darlehensvertrag',
            'contrat hypothecaire',
            'hypothekarvertrag',
            'credito ipotecario'
        ],
        weak: ['taux annuel', 'zinssatz', 'mensualite', 'monatsrate', 'amortissement', 'amortisation', 'hypotheque', 'hypothek']
    },
    lease: {
        strong: ['contrat de bail', 'mietvertrag', 'contratto di locazione', 'lease agreement', 'majoration de loyer', 'mietzinserhohung'],
        weak: ['bailleur', 'vermieter', 'locatore', 'loyer', 'mietzins', 'pigione', 'charges', 'nebenkosten']
    },
    bill: {
        strong: ['facture', 'rechnung', 'fattura', 'invoice'],
        weak: ['echeance', 'zahlbar bis', 'scadenza', 'due date', 'montant total', 'total a payer', 'iban']
    },
    receipt: {
        strong: ['ticket de caisse', 'quittung', 'kassenbon', 'scontrino', 'receipt'],
        weak: ['total', 'tva', 'mwst', 'iva', 'merci', 'danke', 'grazie', 'twint', 'carte', 'bar']
    }
};

/** Libellé cherché comme mot entier (« bar » ne trouve pas « barre »). */
function labelPattern(label: string): RegExp {
    const escaped = label.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`);
}

const PATTERNS = Object.fromEntries(
    DOCUMENT_KINDS.map((kind) => [kind, { strong: RULES[kind].strong.map(labelPattern), weak: RULES[kind].weak.map(labelPattern) }])
) as Record<DocumentKind, { strong: RegExp[]; weak: RegExp[] }>;

/** En dessous, le document n'est pas reconnu (un libellé fort, ou trois indices). */
const MIN_SCORE = 3;
/** Lignes du haut où cherchent l'émetteur et la date du document. */
const HEAD_LINES = 15;

export interface DocumentGuess {
    kind: DocumentKind;
    /** Date du document (`yyyy-MM-dd`), si une date figure dans le haut du document. */
    date: string | null;
    /** Émetteur probable : première ligne de nom du document (banque, caisse, régie…). */
    issuer: string | null;
}

/** Points de chaque type pour ce texte (normalisé une fois). */
export function documentKindScores(lines: readonly string[]): Record<DocumentKind, number> {
    const text = normalizeText(plainApostrophes(lines).join('\n'));
    const scores = {} as Record<DocumentKind, number>;
    for (const kind of DOCUMENT_KINDS) {
        const rule = PATTERNS[kind];
        scores[kind] = rule.strong.filter((label) => label.test(text)).length * 3 + rule.weak.filter((label) => label.test(text)).length;
    }
    return scores;
}

/** Type le plus probable, ou `null` ; à égalité, le type le plus précis (ordre de `DOCUMENT_KINDS`). */
export function classifyKind(lines: readonly string[]): DocumentKind | null {
    const scores = documentKindScores(lines);
    let best: DocumentKind | null = null;
    for (const kind of DOCUMENT_KINDS) {
        if (scores[kind] >= MIN_SCORE && (best === null || scores[kind] > scores[best])) best = kind;
    }
    return best;
}

const ALL_LABELS = DOCUMENT_KINDS.flatMap((kind) => [...RULES[kind].strong, ...RULES[kind].weak]);

/** Une ligne de nom : surtout des lettres, courte, sans montant ni date, qui n'est pas un libellé de type. */
function isNameLine(line: string): boolean {
    const text = line.trim();
    if (text.length < 3 || text.length > 40) return false;
    if (/\d{2}[./-]\d{2}|\d{3,}/.test(text)) return false;
    const letters = text.replace(/[^\p{L}]/gu, '').length;
    if (letters < text.replace(/\s/g, '').length * 0.7) return false;
    const normalized = normalizeText(text);
    return !ALL_LABELS.some((label) => normalized === label || normalized.startsWith(`${label} `));
}

/** Type, date et émetteur d'un document, ou `null` s'il n'est pas reconnu. */
export function classifyDocument(lines: readonly string[]): DocumentGuess | null {
    const kind = classifyKind(lines);
    if (!kind) return null;
    const head = lines.slice(0, HEAD_LINES);
    const date = head.flatMap((line) => datesIn(line))[0] ?? null;
    const issuer = head.find(isNameLine)?.trim() ?? null;
    return { kind, date, issuer };
}

const FORBIDDEN_NAME_CHARS = /[\\/:*?"<>|]+/g;

/**
 * Nom proposé : « type émetteur date.ext » (`Relevé de compte Banque 2026-12-08.pdf`), sans caractère interdit.
 * @param kindLabel Libellé du type, traduit.
 */
export function suggestedFileName(kindLabel: string, guess: Pick<DocumentGuess, 'issuer' | 'date'>, extension: string): string {
    const base = [kindLabel, guess.issuer, guess.date]
        .filter((part): part is string => !!part)
        .join(' ')
        .replace(FORBIDDEN_NAME_CHARS, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100);
    return `${base || kindLabel}.${extension}`;
}
