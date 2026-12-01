import { describe, expect, it } from 'vitest';
import type { Account } from '@/features/accounts/types';
import type { Budget } from '@/features/budgets/types';
import type { SavingsGoal } from '@/features/savings-goals/types';
import { balancesByCurrency, movableAccounts, pickFamilyResources } from '@/features/family/resources';

const account = (over: Partial<Account>): Account =>
    ({ publicId: 'a', name: 'A', currency: 'CHF', currentBalance: 0, isActive: true, isOwned: true, isPrimary: false, ...over }) as Account;

describe('ressources communes du foyer', () => {
    it('ne garde que les comptes actifs, budgets en cours et objectifs non abandonnés du foyer', () => {
        const shared = pickFamilyResources(
            [
                account({ publicId: '1', name: 'Zèbre', isFamily: true }),
                account({ publicId: '2', isFamily: true, isActive: false }),
                account({ publicId: '3' })
            ],
            [
                { publicId: 'b1', name: 'Ménage', isFamily: true, isActive: true, isCurrent: true } as Budget,
                { publicId: 'b2', name: 'Passé', isFamily: true, isActive: true, isCurrent: false } as Budget,
                { publicId: 'b3', name: 'Perso', isActive: true, isCurrent: true } as Budget
            ],
            [
                { publicId: 'g1', name: 'Voiture', isFamily: true, status: 'active' } as SavingsGoal,
                { publicId: 'g2', name: 'Abandon', isFamily: true, status: 'abandonne' } as SavingsGoal
            ]
        );
        expect(shared.accounts.map((a) => a.publicId)).toEqual(['1']);
        expect(shared.budgets.map((b) => b.publicId)).toEqual(['b1']);
        expect(shared.goals.map((g) => g.publicId)).toEqual(['g1']);
    });

    it('additionne les soldes par devise en ignorant les soldes masqués', () => {
        expect(
            balancesByCurrency([
                account({ currentBalance: 100 }),
                account({ currentBalance: 50.5 }),
                account({ currency: 'EUR', currentBalance: 10 }),
                account({ currentBalance: null })
            ])
        ).toEqual([
            { currency: 'CHF', amount: 150.5 },
            { currency: 'EUR', amount: 10 }
        ]);
    });

    it('propose seulement ses comptes personnels actifs, hors compte principal', () => {
        const ids = movableAccounts([
            account({ publicId: 'ok' }),
            account({ publicId: 'primary', isPrimary: true }),
            account({ publicId: 'family', isFamily: true }),
            account({ publicId: 'shared', isOwned: false }),
            account({ publicId: 'archived', isActive: false })
        ]).map((a) => a.publicId);
        expect(ids).toEqual(['ok']);
    });
});
