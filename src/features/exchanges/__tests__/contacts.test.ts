import { describe, expect, it } from 'vitest';
import { buildExchangeContacts, sortExchangeContacts } from '@/features/exchanges/contacts';
import type { FriendItem } from '@/features/friends/types';
import type { FamilyMember } from '@/features/family/types';

const user = (publicId: string, username: string) => ({ publicId, username, firstName: null, name: null, profilePicture: null });
const friend = (publicId: string, username: string, nickname: string | null = null) =>
    ({ friendshipPublicId: `F-${publicId}`, user: user(publicId, username), nickname, friendsSince: '2026-01-01' }) as FriendItem;
const member = (publicId: string, username: string, isMe = false) =>
    ({ memberPublicId: `M-${publicId}`, user: user(publicId, username), isMe }) as FamilyMember;

describe('buildExchangeContacts', () => {
    it('fusionne amis et foyer, sans moi ni doublon', () => {
        const contacts = buildExchangeContacts(
            [friend('A', 'alex', 'Alex le grand'), friend('L', 'lea')],
            [member('ME', 'moi', true), member('L', 'lea'), member('P', 'paul')]
        );
        expect(contacts.map((c) => [c.publicId, c.name, c.kind])).toEqual([
            ['A', 'Alex le grand', 'friend'],
            ['L', 'lea', 'both'],
            ['P', 'paul', 'member']
        ]);
    });
});

describe('sortExchangeContacts', () => {
    it('met en tête ceux qui attendent une réponse, puis trie par nom', () => {
        const contacts = buildExchangeContacts([friend('B', 'bruno'), friend('A', 'alice'), friend('C', 'chloe')], []);
        const sorted = sortExchangeContacts(contacts, (id) => (id === 'C' ? 2 : 0), 'fr');
        expect(sorted.map((c) => c.publicId)).toEqual(['C', 'A', 'B']);
    });
});
