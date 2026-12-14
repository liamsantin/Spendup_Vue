import { describe, expect, it } from 'vitest';
import { proposePaymentMatches } from '@/features/tax/payment-match';

const tx = (id: string, amount: number, date: string) => ({ transactionPublicId: id, label: id, amount, date });

describe('rapprochement proposé d’office (impôts, phase 4)', () => {
    it('même montant au centime, date la plus proche de l’échéance, 60 jours au plus', () => {
        const found = proposePaymentMatches(
            [
                { publicId: 'i1', amount: 500, dueDate: '2026-03-31' },
                { publicId: 'i2', amount: 500, dueDate: '2026-06-30' },
                { publicId: 'i3', amount: 812.4, dueDate: '2026-09-30' }
            ],
            [tx('a', 500, '2026-06-25'), tx('b', 500, '2026-03-28'), tx('c', 812.45, '2026-09-30'), tx('d', 500, '2026-12-01')]
        );
        expect(found).toEqual({ i1: 'b', i2: 'a' });
    });

    it('un paiement n’est proposé qu’une fois ; sans échéance, toute date convient', () => {
        const found = proposePaymentMatches(
            [
                { publicId: 'x', amount: 250, dueDate: null },
                { publicId: 'y', amount: 250, dueDate: null }
            ],
            [tx('r', 250, '2027-02-03')]
        );
        expect(Object.keys(found)).toHaveLength(1);
        expect(Object.values(found)).toEqual(['r']);
    });
});
