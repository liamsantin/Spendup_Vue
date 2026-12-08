import { describe, expect, it } from 'vitest';
import { applyLoanToForm } from '@/features/liabilities/document-reading';
import { emptyLiabilityFormFields } from '@/features/liabilities/payload';
import type { LoanReading } from '@/features/ocr/readers/loan-contract';

const mortgage: LoanReading = {
    kind: 'mortgage',
    lender: 'Banque Exemple',
    amount: 600000,
    interestRate: 1.4,
    startDate: '2026-07-01',
    endDate: '2036-06-30',
    durationMonths: null,
    monthlyPayment: null,
    yearlyAmortization: 6000,
    tranches: []
};

describe('contrat lu appliqué à un passif (phase 6)', () => {
    it('hypothèque → type, nom, montant, taux, dates, prêteur ; restant dû inchangé', () => {
        const form = emptyLiabilityFormFields({ currency: 'CHF', startDate: '2026-12-08' });
        applyLoanToForm(form, mortgage, 'tier-1');
        expect(form).toMatchObject({
            type: 'hypotheque',
            name: 'Banque Exemple',
            initialAmount: '600000.00',
            remainingAmount: '',
            interestRate: '1.4',
            startDate: '2026-07-01',
            plannedEndDate: '2036-06-30',
            lenderTierPublicId: 'tier-1'
        });
    });

    it('crédit : garde le nom saisi ; une fin avant le début est ignorée', () => {
        const form = emptyLiabilityFormFields({ currency: 'CHF', startDate: null });
        form.name = 'Voiture';
        applyLoanToForm(form, { ...mortgage, kind: 'loan', lender: null, startDate: '2027-01-15', endDate: '2026-01-01' }, null);
        expect(form).toMatchObject({ type: 'credit', name: 'Voiture', plannedEndDate: null, lenderTierPublicId: '' });
    });
});
