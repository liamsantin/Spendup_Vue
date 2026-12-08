/**
 * Application d'un contrat de prêt ou d'un contrat hypothécaire lu (lot 4, phase 6) à la fiche d'un passif.
 * Fonction pure : le modal fait la lecture, la personne clique « Appliquer », cette fonction remplit le formulaire.
 */
import type { LoanReading } from '@/features/ocr/readers/loan-contract';
import type { LiabilityFormFields } from '@/features/liabilities/payload';

const amountInput = (value: number) => value.toFixed(2);

/**
 * Contrat lu → type (hypothèque ou crédit), nom (prêteur, si le nom est vide), montant initial, taux, début, fin prévue,
 * prêteur. Le restant dû n'est pas touché (vide à la création = égal au montant initial).
 */
export function applyLoanToForm(form: LiabilityFormFields, loan: LoanReading, lenderTierPublicId: string | null): void {
    form.type = loan.kind === 'mortgage' ? 'hypotheque' : 'credit';
    if (loan.lender && !form.name.trim()) form.name = loan.lender;
    if (loan.amount !== null) form.initialAmount = amountInput(loan.amount);
    if (loan.interestRate !== null) form.interestRate = String(loan.interestRate);
    if (loan.startDate) form.startDate = loan.startDate;
    if (loan.endDate && (!form.startDate || loan.endDate > form.startDate)) form.plannedEndDate = loan.endDate;
    if (lenderTierPublicId) form.lenderTierPublicId = lenderTierPublicId;
}
