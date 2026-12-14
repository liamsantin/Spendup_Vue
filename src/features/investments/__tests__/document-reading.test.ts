import { describe, expect, it } from 'vitest';
import {
    applyOperationToForm,
    matchInstrumentByIsin,
    operationProposal,
    pickPortfolioPosition,
    portfolioProposals
} from '@/features/investments/document-reading';
import { emptyOperationFormFields } from '@/features/investments/payload';
import type { Instrument } from '@/features/investments/types';
import type { ExecutionReading, PortfolioReading } from '@/features/ocr/readers/securities';

const instrument = (publicId: string, isin: string | null) => ({ publicId, isin }) as Instrument;

const execution: ExecutionReading = {
    kind: 'execution',
    side: 'buy',
    isin: 'CH0038863350',
    name: 'Exemple SA',
    quantity: 25,
    price: 95.2,
    fees: 26.8,
    total: 2406.8,
    date: '2026-12-04',
    currency: 'CHF'
};

const portfolio: PortfolioReading = {
    kind: 'portfolio',
    date: '2026-12-31',
    positions: [
        { isin: 'CH0038863350', name: 'Exemple SA', quantity: 100, price: 95.2, value: 9520, currency: 'CHF' },
        { isin: 'US0378331005', name: 'Fonds Monde', quantity: 12.5, price: 190.5, value: 2381.25, currency: 'USD' }
    ]
};

describe('document de placement appliqué à une opération (phase 6)', () => {
    it('retrouve l’instrument par ISIN (espaces et casse ignorés)', () => {
        const known = [instrument('a', 'us 0378331005'), instrument('b', null)];
        expect(matchInstrumentByIsin(known, 'US0378331005')?.publicId).toBe('a');
        expect(matchInstrumentByIsin(known, 'CH0038863350')).toBeNull();
    });

    it('relevé : position de l’instrument choisi, sinon d’un instrument connu, sinon la première', () => {
        const known = [instrument('a', 'US0378331005')];
        expect(pickPortfolioPosition(portfolio, known, 'CH0038863350')?.isin).toBe('CH0038863350');
        expect(pickPortfolioPosition(portfolio, known, null)?.isin).toBe('US0378331005');
        expect(pickPortfolioPosition(portfolio, [], null)?.isin).toBe('CH0038863350');
    });

    it('avis d’exécution → achat avec total net et frais en note', () => {
        const form = emptyOperationFormFields({ operationDate: '2026-12-08' });
        const totalSet = applyOperationToForm(form, operationProposal(execution, null)!, 'inst-1', '2026-12-08', (fees) => `frais ${fees}`);
        expect(totalSet).toBe(true);
        expect(form).toMatchObject({
            instrumentPublicId: 'inst-1',
            type: 'achat',
            operationDate: '2026-12-04',
            quantity: '25',
            unitPrice: '95.2',
            totalAmount: '2406.80',
            notes: 'frais 26.8'
        });
    });

    it('relevé → dépôt de la position ; une date future n’est pas reprise', () => {
        const form = emptyOperationFormFields({ operationDate: '2026-12-08' });
        const proposal = operationProposal(portfolio, portfolio.positions[1])!;
        const totalSet = applyOperationToForm(form, proposal, null, '2026-12-08', () => '');
        expect(totalSet).toBe(false);
        expect(form).toMatchObject({
            type: 'depot',
            operationDate: '2026-12-08',
            quantity: '12.5',
            unitPrice: '190.5',
            instrumentPublicId: ''
        });
        expect(operationProposal(portfolio, null)).toBeNull();
    });
});

describe('relevé : plusieurs positions d’un coup (lot 4, phase 6)', () => {
    it('une proposition « dépôt » par position à instrument connu et quantité lue, sans doublon', () => {
        const reading: PortfolioReading = {
            kind: 'portfolio',
            date: '2026-12-31',
            positions: [
                { isin: 'CH0038863350', name: 'A', quantity: 10, price: 100, value: 1000, currency: 'CHF' },
                { isin: 'US0378331005', name: 'B', quantity: 5, price: 200, value: 1000, currency: 'USD' },
                { isin: 'US0378331005', name: 'B bis', quantity: 1, price: 200, value: 200, currency: 'USD' },
                { isin: 'IE00B4L5Y983', name: 'C', quantity: null, price: null, value: 500, currency: 'USD' },
                { isin: 'DE0007164600', name: 'Inconnu', quantity: 3, price: 50, value: 150, currency: 'EUR' }
            ]
        };
        const known = [instrument('a', 'CH0038863350'), instrument('b', 'US0378331005'), instrument('c', 'IE00B4L5Y983')];
        const batch = portfolioProposals(reading, known);
        expect(batch.map((item) => [item.instrument.publicId, item.proposal.type, item.proposal.quantity])).toEqual([
            ['a', 'depot', 10],
            ['b', 'depot', 5]
        ]);
    });
});
