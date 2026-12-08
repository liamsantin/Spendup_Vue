import { describe, expect, it } from 'vitest';
import type { LeaseReading } from '@/features/ocr/readers/lease';
import { emptyRecurringForm } from '@/features/recurring-payments/payload';
import { applyLeaseToForm, applyRentChangeToForm } from '@/features/recurring-payments/document-reading';
import { RECURRING_PRICE_CHANGES_MAX } from '@/features/recurring-payments/types';

const notes = {
    split: (net: number, charges: number) => `net ${net.toFixed(2)} / charges ${charges.toFixed(2)}`,
    notice: (months: number) => `préavis ${months}`
};

const lease: LeaseReading = {
    kind: 'lease',
    landlord: 'Gérance Exemple SA',
    rent: 1680,
    netRent: 1500,
    charges: 180,
    startDate: '2027-04-01',
    noticeMonths: 3,
    newRent: null,
    effectiveFrom: null
};

describe('bail et avis de hausse appliqués à une charge de loyer (phase 6)', () => {
    it('bail → loyer mensuel total, début, bailleur, détail et préavis en note', () => {
        const form = emptyRecurringForm('expense', 'acc');
        form.expenseType = 'service';
        applyLeaseToForm(form, lease, 'tier-1', notes);
        expect(form).toMatchObject({
            expenseType: 'loyer',
            expenseFrequency: 'mensuel',
            name: 'Gérance Exemple SA',
            plannedAmount: '1680.00',
            startDate: '2027-04-01',
            tierPublicId: 'tier-1',
            notes: 'net 1500.00 / charges 180.00\npréavis 3',
            priceChanges: []
        });
    });

    it('avis sur une nouvelle charge : loyer actuel, puis tarif daté', () => {
        const form = emptyRecurringForm('expense', 'acc');
        form.name = 'Appartement';
        applyLeaseToForm(form, { ...lease, kind: 'increase', newRent: 1740, effectiveFrom: '2027-04-01', startDate: null }, null, notes);
        expect(form.name).toBe('Appartement');
        expect(form.plannedAmount).toBe('1680.00');
        expect(form.priceChanges).toEqual([{ effectiveFrom: '2027-04-01', amount: '1740.00' }]);
    });

    it('hausse en modification : remplace le tarif de la même date, sinon l’ajoute dans l’ordre ; liste pleine refusée', () => {
        const form = emptyRecurringForm('expense', 'acc');
        form.priceChanges = [{ effectiveFrom: '2027-10-01', amount: '1800.00' }];
        expect(applyRentChangeToForm(form, '2027-04-01', 1740)).toBe(true);
        expect(applyRentChangeToForm(form, '2027-10-01', 1810)).toBe(true);
        expect(form.priceChanges).toEqual([
            { effectiveFrom: '2027-04-01', amount: '1740.00' },
            { effectiveFrom: '2027-10-01', amount: '1810.00' }
        ]);
        form.priceChanges = Array.from({ length: RECURRING_PRICE_CHANGES_MAX }, (_, i) => ({
            effectiveFrom: `2030-${String((i % 12) + 1).padStart(2, '0')}-0${(i % 9) + 1}`,
            amount: '1.00'
        }));
        expect(applyRentChangeToForm(form, '2031-01-01', 2000)).toBe(false);
    });
});
