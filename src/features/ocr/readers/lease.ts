/**
 * Lecteur de contrats de bail et d'avis de hausse de loyer (lot 4, 4.2) : bailleur ou gérance, loyer net, charges,
 * loyer total, début du bail, délai de résiliation ; pour un avis, ancien et nouveau loyer et date d'effet. Texte du PDF,
 * sinon OCR. Proposition pour une charge de loyer (montant, ou tarif daté pour une hausse).
 */
import { documentLines, readDocument, type ReadDocumentOptions } from '../document';
import { amountsInLine } from '../parse/amount';
import { datesIn } from '../parse/date';
import { dateAfterLabel, findLabelLine, normalizeText, plainApostrophes } from './text-rules';

export interface LeaseReading {
    /** `increase` : avis de hausse (ou de baisse) avec un nouveau loyer et sa date d'effet. */
    kind: 'lease' | 'increase';
    landlord: string | null;
    /** Loyer mensuel total (net + charges) en vigueur, ou ancien loyer d'un avis. */
    rent: number | null;
    netRent: number | null;
    charges: number | null;
    startDate: string | null;
    noticeMonths: number | null;
    /** Avis : nouveau loyer mensuel total et date d'effet. */
    newRent: number | null;
    effectiveFrom: string | null;
}

const LEASE_WORDS = ['contrat de bail', 'bail a loyer', 'mietvertrag', 'contratto di locazione', 'lease agreement', 'tenancy agreement'];
const INCREASE_WORDS = [
    'avis de majoration',
    'majoration de loyer',
    'hausse de loyer',
    'modification du loyer',
    'formule officielle',
    'mietzinserhohung',
    'mietzinsanpassung',
    'anpassung des mietzinses',
    'aumento della pigione',
    'aumento del canone',
    'modifica della pigione',
    'rent increase',
    'rent adjustment'
];

const LANDLORD_LABELS = ['bailleur', 'regie', 'gerance', 'vermieter', 'verwaltung', 'locatore', 'amministrazione', 'landlord'];
const NET_LABELS = [
    'loyer net',
    'loyer mensuel net',
    'nettomietzins',
    'mietzins netto',
    'nettomiete',
    'pigione netta',
    'canone netto',
    'net rent'
];
const CHARGE_LABELS = [
    'acompte de charges',
    'acompte charges',
    'frais accessoires',
    'charges',
    'akonto nebenkosten',
    'nebenkosten',
    'spese accessorie',
    'acconto spese',
    'service charges',
    'ancillary costs'
];
const TOTAL_LABELS = [
    'loyer mensuel total',
    'loyer total',
    'loyer brut',
    'total mensuel',
    'total par mois',
    'bruttomietzins',
    'mietzins brutto',
    'bruttomiete',
    'total pro monat',
    'pigione lorda',
    'canone lordo',
    'totale mensile',
    'total rent',
    'gross rent'
];
const NEW_LABELS = ['nouveau loyer', 'neuer mietzins', 'neue miete', 'nuova pigione', 'nuovo canone', 'new rent'];
const OLD_LABELS = [
    'loyer actuel',
    'ancien loyer',
    'bisheriger mietzins',
    'bisherige miete',
    'pigione attuale',
    'canone attuale',
    'current rent'
];
const START_LABELS = [
    'debut du bail',
    'entree en jouissance',
    "date d'entree",
    'date d entree',
    'mietbeginn',
    'beginn des mietverhaltnisses',
    'mietantritt',
    'inizio della locazione',
    'inizio locazione',
    'lease start',
    'start of tenancy'
];
const EFFECTIVE =
    /(?:des le|a partir du|a compter du|avec effet au|ab dem|ab|gultig ab|mit wirkung ab|a partire dal|dal|con effetto dal|effective|from)\s+(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/;
const NOTICE = /(\d{1,2})\s*(?:mois|monate?n?|mesi|months?)/;
const NOTICE_LABELS = ['resiliation', 'delai de conge', 'kundigung', 'disdetta', 'notice'];

/** Montants d'un libellé : sur sa ligne, sinon sur la suivante. Deux montants sur un avis = ancien puis nouveau. */
function amountsAfterLabel(lines: string[], labels: readonly string[]): number[] {
    const index = findLabelLine(lines, labels);
    if (index < 0) return [];
    const own = amountsInLine(lines[index]);
    return own.length ? own : amountsInLine(lines[index + 1] ?? '');
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Proposition à partir des lignes de texte ; `null` si ce n'est ni un bail ni un avis de loyer. */
export function readLeaseText(raw: string[]): LeaseReading | null {
    const lines = plainApostrophes(raw);
    const plain = normalizeText(lines.join(' '));
    const increaseDoc = INCREASE_WORDS.some((word) => plain.includes(word));
    const leaseDoc = LEASE_WORDS.some((word) => plain.includes(word));
    const newLabel = findLabelLine(lines, NEW_LABELS) >= 0;
    if (!increaseDoc && !leaseDoc && !newLabel) return null;

    const net = amountsAfterLabel(lines, NET_LABELS);
    const charges = amountsAfterLabel(
        lines,
        CHARGE_LABELS.filter((label) => !TOTAL_LABELS.includes(label))
    );
    const total = amountsAfterLabel(lines, TOTAL_LABELS);
    const twoColumns = increaseDoc && (net.length >= 2 || total.length >= 2);

    // bail : un montant par ligne ; avis : colonnes « actuel » et « nouveau » (premier et dernier montant)
    const current = (values: number[]) => (values.length ? values[0] : null);
    const next = (values: number[]) => (values.length >= 2 ? values[values.length - 1] : null);
    const sum = (a: number | null, b: number | null) => (a !== null ? round(a + (b ?? 0)) : null);

    const netRent = current(net);
    const chargeAmount = current(charges);
    let rent = current(total) ?? sum(netRent, chargeAmount);
    let newRent: number | null = null;
    if (twoColumns) {
        newRent = next(total) ?? sum(next(net), next(charges) ?? chargeAmount);
    } else {
        const newAmounts = amountsAfterLabel(lines, NEW_LABELS);
        if (newAmounts.length) newRent = newAmounts[newAmounts.length - 1];
        const old = amountsAfterLabel(lines, OLD_LABELS);
        if (old.length) rent = old[old.length - 1];
    }

    const effectiveMatch = lines.map((line) => EFFECTIVE.exec(normalizeText(line))).find(Boolean);
    const effectiveFrom = effectiveMatch ? (datesIn(effectiveMatch[1])[0] ?? null) : null;

    const noticeIndex = findLabelLine(lines, NOTICE_LABELS);
    const noticeMatch = noticeIndex >= 0 ? NOTICE.exec(normalizeText(lines[noticeIndex])) : null;

    const landlordIndex = findLabelLine(lines, LANDLORD_LABELS);
    let landlord: string | null = null;
    if (landlordIndex >= 0) {
        const line = lines[landlordIndex];
        const text = normalizeText(line);
        const label = LANDLORD_LABELS.find((candidate) => text.includes(candidate))!;
        const after = line.slice(text.indexOf(label) + label.length);
        // « Bailleur : X » → X ; « Régie X » (le libellé fait partie du nom) → toute la ligne
        landlord = /^\s*:/.test(after)
            ? after.replace(/^[\s:.\-–]+/, '').trim() || lines[landlordIndex + 1]?.trim() || null
            : line.trim() || null;
    }
    if (!landlord) {
        landlord =
            lines
                .find((line) => {
                    const text = normalizeText(line);
                    return (
                        /[a-z]{3}/i.test(line) &&
                        !amountsInLine(line).length &&
                        !datesIn(line).length &&
                        ![...LEASE_WORDS, ...INCREASE_WORDS, 'bail', 'miet', 'locazione', 'loyer'].some((word) => text.includes(word))
                    );
                })
                ?.trim() ?? null;
    }

    const increase = newRent !== null && effectiveFrom !== null;
    const reading: LeaseReading = {
        kind: increase ? 'increase' : 'lease',
        landlord,
        rent,
        netRent,
        charges: chargeAmount,
        startDate: dateAfterLabel(lines, START_LABELS),
        noticeMonths: noticeMatch ? Number(noticeMatch[1]) : null,
        newRent: increase ? newRent : null,
        effectiveFrom: increase ? effectiveFrom : null
    };
    return reading.rent === null && reading.newRent === null ? null : reading;
}

/** Lit un bail ou un avis de loyer sur l'appareil ; `null` si aucun loyer n'est trouvé. */
export async function readLease(file: Blob, options: ReadDocumentOptions): Promise<LeaseReading | null> {
    return readLeaseText(documentLines(await readDocument(file, options)));
}
