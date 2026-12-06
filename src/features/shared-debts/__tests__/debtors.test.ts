import { describe, expect, it } from 'vitest';
import { buildDebtorChoices } from '@/features/shared-debts/debtors';

describe('buildDebtorChoices', () => {
    it('marque un ami, un membre, et ne liste qu’une fois celui qui est les deux', () => {
        const choices = buildDebtorChoices(
            [
                { publicId: 'ami', name: 'Adam' },
                { publicId: 'les-deux', name: 'Chloé' }
            ],
            [
                { publicId: 'les-deux', name: 'Chlo' },
                { publicId: 'membre', name: 'Marc' }
            ]
        );

        expect(choices).toEqual([
            { publicId: 'ami', name: 'Adam', kind: 'friend' },
            { publicId: 'les-deux', name: 'Chloé', kind: 'both' },
            { publicId: 'membre', name: 'Marc', kind: 'member' }
        ]);
    });

    it('ignore une personne sans identifiant', () => {
        expect(buildDebtorChoices([{ publicId: '', name: 'Vide' }], [])).toEqual([]);
    });
});
