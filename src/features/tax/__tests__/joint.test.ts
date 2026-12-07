import { describe, expect, it } from 'vitest';
import { isAwaitingJoint, isJointFrozen } from '@/features/tax/joint';

describe('déclaration commune', () => {
    it('n’attend une réponse que de la personne désignée', () => {
        expect(isAwaitingJoint('pending', 'lea', 'lea')).toBe(true);
        expect(isAwaitingJoint('pending', 'lea', 'marc')).toBe(false);
        expect(isAwaitingJoint('accepted', 'lea', 'lea')).toBe(false);
        expect(isAwaitingJoint(null, 'lea', 'lea')).toBe(false);
    });

    it('fige le dossier refusé ou quitté', () => {
        expect(isJointFrozen('refused')).toBe(true);
        expect(isJointFrozen('frozen')).toBe(true);
        expect(isJointFrozen('pending')).toBe(false);
        expect(isJointFrozen('accepted')).toBe(false);
    });
});
