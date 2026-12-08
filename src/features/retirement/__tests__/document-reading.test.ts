import { describe, expect, it } from 'vitest';
import { applyPensionReading, pensionProposalValues, type RetirementDocumentFields } from '@/features/retirement/document-reading';

const empty: RetirementDocumentFields = {
    avs: '',
    lppMode: 'pension',
    lppPension: '',
    lppCapital: '',
    lppRate: '',
    pillar3a: '',
    salary: ''
};
const lpp = {
    kind: 'lpp' as const,
    fund: null,
    insuredSalary: null,
    retirementAssets: 336165.78,
    maxBuyIn: 46862.03,
    projectedPension: null as number | null,
    projectedCapital: 584313.68 as number | null,
    conversionRate: 5.4
};

describe('lecture d’un document dans le simulateur retraite', () => {
    it('LPP : rente projetée d’abord, sinon capital projeté avec le taux, sinon avoir actuel', () => {
        expect(applyPensionReading(empty, { ...lpp, projectedPension: 11770.84 })).toMatchObject({
            lppMode: 'pension',
            lppPension: '11770.84'
        });
        expect(applyPensionReading(empty, lpp)).toMatchObject({ lppMode: 'capital', lppCapital: '584313.68', lppRate: '5.40' });
        expect(applyPensionReading(empty, { ...lpp, projectedCapital: null })).toMatchObject({
            lppMode: 'current',
            lppCapital: '336165.78'
        });
    });

    it('AVS et 3a ne touchent que leur champ', () => {
        const filled = { ...empty, lppPension: '12000' };
        expect(applyPensionReading(filled, { kind: 'avs', monthlyPension: 2280 })).toEqual({ ...filled, avs: '2280' });
        expect(applyPensionReading(filled, { kind: 'pillar3a', provider: null, balance: 42100.5 })).toEqual({
            ...filled,
            pillar3a: '42100.50'
        });
    });

    it('montre le rachat possible parmi les valeurs lues', () => {
        expect(pensionProposalValues(lpp).map((v) => v.key)).toEqual(['lppCapital', 'lppAssets', 'lppBuyIn']);
    });
});
