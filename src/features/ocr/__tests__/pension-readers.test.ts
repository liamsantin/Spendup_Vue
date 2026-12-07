import { describe, expect, it } from 'vitest';
import { readPensionText } from '@/features/ocr/readers/pension';
import { readBenefitStatementText } from '@/features/ocr/readers/benefit-statement';
import { readPolicyText } from '@/features/ocr/readers/insurance-policy';

describe('lecteurs santé et prévoyance (phase 4)', () => {
    it('certificat LPP : salaire assuré, avoir, rachat, rente et capital projetés, taux', () => {
        const lines = [
            'Caisse de pension Modèle',
            'Certificat de prévoyance au 01.01.2027',
            'Salaire assuré CHF 60’473.56',
            'Avoir de vieillesse au 31.12.2026 CHF 336’165.78',
            'Rachat maximal possible CHF 46’862.03',
            'Rente de vieillesse projetée à 65 ans CHF 11’770.84',
            'Capital de vieillesse projeté à 65 ans CHF 584’313.68',
            'Taux de conversion à 65 ans 5,40 %'
        ];
        expect(readPensionText(lines)).toEqual({
            kind: 'lpp',
            fund: 'Caisse de pension Modèle',
            insuredSalary: 60473.56,
            retirementAssets: 336165.78,
            maxBuyIn: 46862.03,
            projectedPension: 11770.84,
            projectedCapital: 584313.68,
            conversionRate: 5.4
        });
    });

    it('Vorsorgeausweis en allemand', () => {
        const reading = readPensionText(['Pensionskasse Beispiel', 'Vorsorgeausweis 2027', 'Altersguthaben per 31.12.2026 CHF 120 000.00']);
        expect(reading).toMatchObject({ kind: 'lpp', retirementAssets: 120000, projectedPension: null });
    });

    it('attestation 3a et estimation AVS', () => {
        expect(readPensionText(['Banque Exemple', 'Attestation pilier 3a', 'Solde au 31.12.2026 CHF 42’100.50'])).toEqual({
            kind: 'pillar3a',
            provider: 'Banque Exemple',
            balance: 42100.5
        });
        expect(readPensionText(['Caisse de compensation AVS', 'Estimation de rente', 'Rente mensuelle estimée CHF 2’280.00'])).toEqual({
            kind: 'avs',
            monthlyPension: 2280
        });
        expect(readPensionText(['Facture', 'Total CHF 12.00'])).toBeNull();
    });

    it('décompte de prestations : facturé, remboursé, franchise, quote-part', () => {
        const lines = [
            'Caisse Maladie Fictive',
            'Décompte de prestations',
            'Date du décompte 14.11.2026',
            'Montant facturé CHF 480.00',
            'Franchise CHF 300.00',
            'Quote-part CHF 18.00',
            'Montant remboursé CHF 162.00'
        ];
        expect(readBenefitStatementText(lines)).toEqual({
            insurer: 'Caisse Maladie Fictive',
            date: '2026-11-14',
            invoiced: 480,
            reimbursed: 162,
            deductible: 300,
            coPayment: 18
        });
        expect(readBenefitStatementText(['Facture', 'Montant CHF 12.00'])).toBeNull();
    });

    it('police LAMal : reconnue avec son modèle', () => {
        const reading = readPolicyText([
            'Caisse Maladie Fictive',
            'Police d’assurance obligatoire des soins selon la LAMal',
            'Modèle Telmed',
            'Franchise CHF 2’500.00',
            'Prime mensuelle CHF 312.40'
        ]);
        expect(reading).toMatchObject({ lamal: true, lamalModel: 'telmed', deductible: 2500, premium: 312.4, frequency: 'mensuel' });
        expect(readPolicyText(['Assurance ménage', 'Prime annuelle CHF 300.00'])).toMatchObject({ lamal: false, lamalModel: null });
    });
});
