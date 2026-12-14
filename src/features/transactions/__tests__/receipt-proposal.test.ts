import { describe, expect, it } from 'vitest';
import { receiptMismatch, receiptPaymentMethod, receiptSharedDebtAmount, receiptSplitRows } from '@/features/transactions/receipt-proposal';
import type { PaymentMethod } from '@/features/payment-methods/types';

function method(publicId: string, type: PaymentMethod['type'], partial: Partial<PaymentMethod> = {}): PaymentMethod {
    return { publicId, type, accountPublicId: 'ACC1', isActive: true, label: publicId, ...partial } as PaymentMethod;
}

describe('proposition d’un ticket', () => {
    it('moyen de paiement : le seul moyen actif de ce type sur le compte', () => {
        const methods = [
            method('VISA', 'carte'),
            method('TW', 'twint'),
            method('OLD', 'twint', { isActive: false }),
            method('X', 'twint', { accountPublicId: 'ACC2' })
        ];
        expect(receiptPaymentMethod('twint', methods, 'ACC1')?.publicId).toBe('TW');
        expect(receiptPaymentMethod('cash', methods, 'ACC1')).toBeNull();
        expect(receiptPaymentMethod('carte', [...methods, method('MC', 'carte')], 'ACC1')).toBeNull();
        expect(receiptPaymentMethod(null, methods, 'ACC1')).toBeNull();
    });

    it('justificatif ajouté après coup : signale le montant ou la date qui diffère', () => {
        const saved = { amount: -42.1, operationDate: '2026-12-02' };
        expect(receiptMismatch({ amount: 42.1, date: '2026-12-02' }, saved)).toBeNull();
        expect(receiptMismatch({ amount: 41.1, date: null }, saved)).toEqual({ amount: 41.1, date: null });
        expect(receiptMismatch({ amount: null, date: '2026-12-01' }, saved)).toEqual({ amount: null, date: '2026-12-01' });
        expect(receiptMismatch({ amount: 1, date: null }, null)).toBeNull();
    });

    it('ventilation : lignes reprises si elles font le montant de la transaction', () => {
        const lines = [
            { label: 'Pain', amount: 3.2 },
            { label: 'Aspirine', amount: 6.8 }
        ];
        expect(receiptSplitRows(lines, -10)).toEqual([
            { categoryPublicId: '', amount: '3.20', note: 'Pain' },
            { categoryPublicId: '', amount: '6.80', note: 'Aspirine' }
        ]);
        expect(receiptSplitRows(lines, 12)).toEqual([]);
        expect(receiptSplitRows(lines.slice(0, 1), 3.2)).toEqual([]);
    });
});

describe('décompte de prestations', () => {
    it('met en tête la facture du montant facturé, marquée « selon le décompte »', async () => {
        const { withStatementInvoice } = await import('@/features/transactions/reimbursements');
        const candidates = [
            { publicId: 'A', label: 'Pharmacie', date: '2026-11-01', totalAmount: 50, remaining: 50, reasons: [] },
            { publicId: 'B', label: 'Dr Exemple', date: '2026-10-20', totalAmount: 480, remaining: 480, reasons: ['sameTier'] }
        ];
        expect(withStatementInvoice(candidates, 480).map((c) => [c.publicId, c.reasons])).toEqual([
            ['B', ['sameTier', 'statement']],
            ['A', []]
        ]);
        expect(withStatementInvoice(candidates, null)).toBe(candidates);
    });
});

describe('dette partagée proposée depuis un ticket (lot 4, phase 3)', () => {
    it('part de l’autre personne au centime, rien sans montant', () => {
        expect(receiptSharedDebtAmount(-45.1)).toBe(22.55);
        expect(receiptSharedDebtAmount(10.01)).toBe(5.01);
        expect(receiptSharedDebtAmount(90, 3)).toBe(60);
        expect(receiptSharedDebtAmount(null)).toBeNull();
        expect(receiptSharedDebtAmount(0)).toBeNull();
    });
});
