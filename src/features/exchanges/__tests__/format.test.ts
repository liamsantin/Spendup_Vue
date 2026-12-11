import { describe, expect, it } from 'vitest';
import {
    exchangeBadgeCount,
    exchangeEntryMessageKey,
    exchangeRelationKeys,
    exchangeStatusKey,
    isSendableFile,
    mergeExchangeEntries
} from '@/features/exchanges/format';
import type { ExchangeEntry, ExchangePerson } from '@/features/exchanges/types';

const entry = (publicId: string, createdAt: string): ExchangeEntry => ({
    publicId,
    kind: 'debtReminder',
    status: 'sent',
    direction: 'received',
    withUserPublicId: 'U1',
    note: null,
    debt: null,
    ack: null,
    ackAt: null,
    canAck: true,
    createdAt,
    respondedAt: null,
    expiresAt: null,
    erasesAt: createdAt
});

describe('exchanges/format', () => {
    it('compte la pastille et la clé de texte', () => {
        expect(exchangeBadgeCount(null)).toBe(0);
        expect(exchangeBadgeCount({ userPublicId: 'U1', pendingCount: 2, repaymentsToConfirm: 1 })).toBe(3);
        expect(exchangeEntryMessageKey({ kind: 'repaymentDeclared', direction: 'sent' })).toBe('exchanges.entry.repaymentDeclared.sent');
    });

    it('donne le lien affiché', () => {
        const base = {
            publicId: 'U1',
            username: 'u',
            firstName: null,
            name: null,
            profilePicture: null,
            nickname: null,
            canExchange: true
        };
        expect(exchangeRelationKeys({ ...base, isFriend: true, isHouseholdMember: true } as ExchangePerson)).toEqual([
            'friend',
            'household'
        ]);
        expect(exchangeRelationKeys({ ...base, isFriend: false, isHouseholdMember: false } as ExchangePerson)).toEqual([]);
    });

    it('fusionne sans doublon, plus récent d’abord', () => {
        const merged = mergeExchangeEntries(
            [entry('A', '2026-12-01T10:00:00Z'), entry('B', '2026-11-30T10:00:00Z')],
            [entry('B', '2026-11-30T10:00:00Z'), entry('C', '2026-12-02T10:00:00Z')]
        );
        expect(merged.map((e) => e.publicId)).toEqual(['C', 'A', 'B']);
    });

    it('ne propose que les fichiers en ligne et non chiffrés, et donne le libellé du statut', () => {
        expect(isSendableFile({ encrypted: false, contentLocation: 'online' })).toBe(true);
        expect(isSendableFile({ encrypted: true, contentLocation: 'online' })).toBe(false);
        expect(isSendableFile({ encrypted: false, contentLocation: 'local_only' })).toBe(false);

        expect(exchangeStatusKey({ status: 'pending', direction: 'sent' })).toBeNull();
        expect(exchangeStatusKey({ status: 'sent', direction: 'received' })).toBeNull();
        expect(exchangeStatusKey({ status: 'accepted', direction: 'received' })).toBe('exchanges.status.accepted.received');
        expect(exchangeStatusKey({ status: 'expired', direction: 'sent' })).toBe('exchanges.status.expired.sent');
        expect(exchangeStatusKey({ status: 'accepted', direction: 'received', kind: 'tier', copiedRefPublicId: 'T1' })).toBe(
            'exchanges.status.accepted.receivedTier'
        );
        expect(exchangeStatusKey({ status: 'accepted', direction: 'received', kind: 'tier', copiedRefPublicId: null })).toBe(
            'exchanges.status.accepted.receivedTierSkipped'
        );
        expect(exchangeStatusKey({ status: 'accepted', direction: 'sent', kind: 'tier' })).toBe('exchanges.status.accepted.sent');
    });
});
