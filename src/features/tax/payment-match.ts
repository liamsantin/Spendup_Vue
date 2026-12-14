/**
 * Rapprochement proposé d'office (module Impôts, phase 4) : pour chaque tranche ou solde encore ouvert, le paiement
 * libre du même montant (au centime) dont la date est la plus proche de l'échéance, à 60 jours au plus. Un paiement
 * n'est proposé qu'une fois ; rien n'est rapproché sans le clic de la personne.
 */
import type { TaxInstallmentCandidate } from '@/features/tax/types';

/** Écart maximal entre l'échéance et la date du paiement. */
export const MATCH_WINDOW_DAYS = 60;

export type PaymentTarget = {
    publicId: string;
    /** Montant restant à couvrir (positif). */
    amount: number;
    /** Échéance `AAAA-MM-JJ` ; sans elle, toute date convient. */
    dueDate: string | null;
};

function daysBetween(a: string, b: string): number {
    return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
}

/** Proposition par cible (`publicId` → `transactionPublicId`), les échéances les plus proches servies d'abord. */
export function proposePaymentMatches(
    targets: readonly PaymentTarget[],
    candidates: readonly TaxInstallmentCandidate[]
): Record<string, string> {
    const used = new Set<string>();
    const out: Record<string, string> = {};
    const ordered = [...targets].sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
    for (const target of ordered) {
        if (!(target.amount > 0)) continue;
        const cents = Math.round(target.amount * 100);
        let best: TaxInstallmentCandidate | null = null;
        let bestGap = Infinity;
        for (const candidate of candidates) {
            if (used.has(candidate.transactionPublicId) || Math.round(candidate.amount * 100) !== cents) continue;
            const gap = target.dueDate ? daysBetween(target.dueDate, candidate.date) : 0;
            if (gap > MATCH_WINDOW_DAYS || gap >= bestGap) continue;
            best = candidate;
            bestGap = gap;
        }
        if (best) {
            used.add(best.transactionPublicId);
            out[target.publicId] = best.transactionPublicId;
        }
    }
    return out;
}
