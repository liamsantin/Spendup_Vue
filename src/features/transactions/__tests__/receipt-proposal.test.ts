import { describe, expect, it } from 'vitest';
import { receiptMismatch, receiptPaymentMethod, receiptSplitRows } from '@/features/transactions/receipt-proposal';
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
