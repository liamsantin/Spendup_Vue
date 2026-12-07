import { describe, expect, it } from 'vitest';
import type { BillReading } from '@/features/ocr/readers/bill';
import { emptyRecurringForm } from '@/features/recurring-payments/payload';
import { applyBillToForm, applyPolicyToForm, matchTier } from '@/features/recurring-payments/document-reading';
import type { Tier } from '@/features/tiers/types';

const tier = (publicId: string, name: string, iban: string | null = null) => ({ publicId, name, iban }) as Tier;

const bill: BillReading = {
    source: 'qr',
    creditorName: 'Garage du Test',
    iban: 'CH4431999123000889012',
    amount: 1578.09,
    currency: 'CHF',
    reference: '210000000003139471430009017',
    referenceType: 'QRR',
    message: 'Facture F-250805',
    invoiceNumber: 'F-250805',
    dueDate: '2026-12-30',
    dueDateSource: 'S1'
};

describe('lecture appliquée à une charge', () => {
    it('retrouve le créancier par IBAN, puis par nom', () => {
        const tiers = [tier('a', 'Autre SA', 'CH44 3199 9123 0008 8901 2'), tier('b', 'Garage  du test')];
        expect(matchTier(tiers, 'Garage du Test', 'CH4431999123000889012')?.publicId).toBe('a');
        expect(matchTier(tiers, 'garage du test', null)?.publicId).toBe('b');
        expect(matchTier(tiers, 'Inconnu', 'CH9300762011623852957')).toBeNull();
    });

    it('fait d’une facture une charge à une seule échéance, avec sa référence', () => {
        const form = emptyRecurringForm('expense', 'acc');
        applyBillToForm(form, bill, 'tier-1');
        expect(form).toMatchObject({
            name: 'Garage du Test – F-250805',
            plannedAmount: '1578.09',
            startDate: '2026-12-30',
            endDate: '2026-12-30',
            tierPublicId: 'tier-1',
            paymentReference: '210000000003139471430009017',
            notes: 'Facture F-250805'
        });
    });

    it('remplit la fiche d’assurance depuis une police', () => {
        const form = emptyRecurringForm('expense', 'acc');
        form.expenseType = 'assurance';
        applyPolicyToForm(
            form,
            {
                insurer: 'Assurance Fictive SA',
                policyNumber: '12.345678.9',
                premium: 480.5,
                frequency: 'annuel',
                startDate: '2026-05-01',
                endDate: '2029-05-01',
                deductible: 300,
                noticeMonths: 3,
                lamal: false,
                lamalModel: null
            },
            null,
            (months) => `Résiliation : ${months} mois`
        );
        expect(form).toMatchObject({
            name: 'Assurance Fictive SA',
            plannedAmount: '480.50',
            expenseFrequency: 'annuel',
            startDate: '2026-05-01',
            insuranceRenewalDate: '2029-05-01',
            insuranceFranchise: '300.00',
            insurancePolicyNumber: '12.345678.9',
            notes: 'Résiliation : 3 mois'
        });
    });

    it('police LAMal : type « assurance de base » et modèle en note', () => {
        const form = emptyRecurringForm('expense', 'acc');
        form.expenseType = 'assurance';
        form.insuranceType = '';
        applyPolicyToForm(
            form,
            {
                insurer: 'Caisse Fictive',
                policyNumber: null,
                premium: 312.4,
                frequency: 'mensuel',
                startDate: null,
                endDate: null,
                deductible: 2500,
                noticeMonths: null,
                lamal: true,
                lamalModel: 'telmed'
            },
            null,
            (months) => `${months} mois`,
            (model) => `Modèle ${model}`
        );
        expect(form).toMatchObject({ insuranceType: 'healthBasic', insuranceFranchise: '2500.00', notes: 'Modèle telmed' });
    });
});
