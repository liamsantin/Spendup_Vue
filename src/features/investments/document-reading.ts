/**
 * Application d'un document de placement lu (lot 4, phase 6) au formulaire d'opération : avis d'exécution → achat ou
 * vente ; relevé de portefeuille → dépôt de la position (reprise d'un portefeuille existant). Fonctions pures : le modal
 * fait la lecture, la personne clique « Appliquer », ces fonctions remplissent le formulaire.
 */
import { toPlainDecimalString } from '@/utils/helpers/decimal-string';
import { normalizeIsin } from '@/features/investments/format';
import type { OperationFormFields } from '@/features/investments/payload';
import type { Instrument } from '@/features/investments/types';
import type { PortfolioPosition, PortfolioReading, SecuritiesReading } from '@/features/ocr/readers/securities';

/** Instrument connu de même ISIN, ou `null`. */
export function matchInstrumentByIsin(instruments: readonly Instrument[], isin: string | null): Instrument | null {
    if (!isin) return null;
    const key = normalizeIsin(isin);
    return instruments.find((instrument) => instrument.isin && normalizeIsin(instrument.isin) === key) ?? null;
}

/**
 * Position d'un relevé à proposer : celle de l'instrument déjà choisi dans le formulaire, sinon la première d'un
 * instrument connu, sinon la première.
 */
export function pickPortfolioPosition(
    reading: PortfolioReading,
    instruments: readonly Instrument[],
    selectedIsin: string | null
): PortfolioPosition | null {
    const selected = selectedIsin ? normalizeIsin(selectedIsin) : null;
    return (
        (selected && reading.positions.find((position) => position.isin === selected)) ||
        reading.positions.find((position) => matchInstrumentByIsin(instruments, position.isin)) ||
        reading.positions[0] ||
        null
    );
}

export interface OperationProposal {
    type: 'achat' | 'vente' | 'depot';
    isin: string | null;
    name: string | null;
    date: string | null;
    quantity: number | null;
    price: number | null;
    /** Montant net (frais compris), seulement pour un avis d'exécution. */
    total: number | null;
    fees: number | null;
    currency: string | null;
}

/** Document lu → opération proposée (position choisie pour un relevé). */
export function operationProposal(reading: SecuritiesReading, position: PortfolioPosition | null): OperationProposal | null {
    if (reading.kind === 'execution') {
        return {
            type: reading.side === 'sell' ? 'vente' : 'achat',
            isin: reading.isin,
            name: reading.name,
            date: reading.date,
            quantity: reading.quantity,
            price: reading.price,
            total: reading.total,
            fees: reading.fees,
            currency: reading.currency
        };
    }
    if (!position) return null;
    return {
        type: 'depot',
        isin: position.isin,
        name: position.name,
        date: reading.date,
        quantity: position.quantity,
        price: position.price,
        total: null,
        fees: null,
        currency: position.currency
    };
}

/**
 * Proposition → formulaire. Une date future (ou après « aujourd'hui ») n'est pas reprise. Rend `true` si le total a été
 * posé (le modal cesse alors de le recalculer).
 */
export function applyOperationToForm(
    form: OperationFormFields,
    proposal: OperationProposal,
    instrumentPublicId: string | null,
    today: string | null,
    feesNote: (fees: number) => string
): boolean {
    if (instrumentPublicId) form.instrumentPublicId = instrumentPublicId;
    form.type = proposal.type;
    if (proposal.date && (!today || proposal.date <= today)) form.operationDate = proposal.date;
    if (proposal.quantity !== null) form.quantity = toPlainDecimalString(proposal.quantity);
    if (proposal.price !== null) form.unitPrice = toPlainDecimalString(proposal.price);
    if (proposal.fees !== null) {
        const note = feesNote(proposal.fees);
        if (!form.notes.includes(note)) form.notes = form.notes.trim() ? `${form.notes.trim()}\n${note}` : note;
    }
    if (proposal.total !== null) {
        form.totalAmount = proposal.total.toFixed(2);
        return true;
    }
    return false;
}

/**
 * Toutes les positions d'un relevé de portefeuille dont l'instrument est connu (retrouvé par ISIN, jamais créé) et dont
 * la quantité est lue : une opération « dépôt » chacune, pour les créer d'un coup.
 */
export function portfolioProposals(
    reading: PortfolioReading,
    instruments: readonly Instrument[]
): { proposal: OperationProposal; instrument: Instrument }[] {
    const seen = new Set<string>();
    const out: { proposal: OperationProposal; instrument: Instrument }[] = [];
    for (const position of reading.positions) {
        const instrument = matchInstrumentByIsin(instruments, position.isin);
        if (!instrument || position.quantity === null || seen.has(instrument.publicId)) continue;
        seen.add(instrument.publicId);
        const proposal = operationProposal(reading, position);
        if (proposal) out.push({ proposal, instrument });
    }
    return out;
}
