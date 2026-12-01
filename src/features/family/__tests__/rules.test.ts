import { describe, expect, it } from 'vitest';
import {
    familyCodeState,
    familyJoinPath,
    formatFamilyCode,
    isValidFamilyCode,
    memberActions,
    normalizeFamilyCode,
    sortFamilyMembers
} from '@/features/family/rules';
import type { FamilyMember, FamilyPermissions, FamilyRole } from '@/features/family/types';

const user = (publicId: string) => ({ publicId, username: publicId, firstName: null, name: null, profilePicture: null });
const member = (id: string, role: FamilyRole, joinedAt: string, isMe = false): FamilyMember => ({
    memberPublicId: id,
    user: user(id),
    role,
    joinedVia: 'invitation',
    joinedAt,
    isMe
});
const perms = (role: FamilyRole): FamilyPermissions => ({
    canEdit: role !== 'membre',
    canInvite: role !== 'membre',
    canManageCode: role !== 'membre',
    canRemoveMembers: role !== 'membre',
    canManageRoles: role === 'chef',
    canTransferOwnership: role === 'chef',
    canDissolve: role === 'chef',
    canLeave: role !== 'chef'
});

describe('code du foyer', () => {
    it('normalise comme l’API : majuscules, espaces et tirets ignorés', () => {
        expect(normalizeFamilyCode(' abcd-efgh ')).toBe('ABCDEFGH');
        expect(normalizeFamilyCode('ab cd ef gh')).toBe('ABCDEFGH');
    });

    it('refuse les caractères ambigus et les longueurs fausses', () => {
        expect(isValidFamilyCode('sacha-234')).toBe(true);
        expect(isValidFamilyCode('ABCDEFG0')).toBe(false);
        expect(isValidFamilyCode('ABCDEFGI')).toBe(false);
        expect(isValidFamilyCode('ABCDEFG')).toBe(false);
    });

    it('affiche en deux blocs et construit le lien', () => {
        expect(formatFamilyCode('sacha234')).toBe('SACH-A234');
        expect(familyJoinPath('sach-a234')).toBe('/app/foyer/rejoindre/SACHA234');
    });

    it('distingue actif, inactif et expiré', () => {
        const now = new Date('2026-12-01T10:00:00Z');
        expect(familyCodeState(null, now)).toBe('inactive');
        expect(familyCodeState({ code: 'SACHA234', isActive: false, expiresAt: null }, now)).toBe('inactive');
        expect(familyCodeState({ code: 'SACHA234', isActive: true, expiresAt: '2026-12-01T09:00:00Z' }, now)).toBe('expired');
        expect(familyCodeState({ code: 'SACHA234', isActive: true, expiresAt: '2026-12-08T10:00:00Z' }, now)).toBe('active');
    });
});

describe('membres', () => {
    it('trie propriétaire, admins, membres, puis par ancienneté', () => {
        const sorted = sortFamilyMembers([
            member('m2', 'membre', '2026-05-01'),
            member('a1', 'admin', '2026-03-01'),
            member('m1', 'membre', '2026-02-01'),
            member('c', 'chef', '2026-01-01')
        ]);
        expect(sorted.map((item) => item.memberPublicId)).toEqual(['c', 'a1', 'm1', 'm2']);
    });

    it('propose les actions selon le rôle de l’appelant', () => {
        const admin = member('a1', 'admin', '2026-03-01');
        const plain = member('m1', 'membre', '2026-02-01');
        const owner = member('c', 'chef', '2026-01-01');

        expect(memberActions(admin, perms('chef'), 'chef')).toEqual({ promote: false, demote: true, remove: true });
        expect(memberActions(plain, perms('chef'), 'chef')).toEqual({ promote: true, demote: false, remove: true });
        // admin : exclut un simple membre, jamais un autre admin ni le propriétaire, ne gère pas les rôles
        expect(memberActions(plain, perms('admin'), 'admin')).toEqual({ promote: false, demote: false, remove: true });
        expect(memberActions(admin, perms('admin'), 'admin').remove).toBe(false);
        expect(memberActions(owner, perms('admin'), 'admin').remove).toBe(false);
        expect(memberActions(plain, perms('membre'), 'membre')).toEqual({ promote: false, demote: false, remove: false });
        expect(memberActions(member('me', 'membre', '2026-02-01', true), perms('chef'), 'chef').remove).toBe(false);
    });
});
