import { describe, expect, it } from 'vitest';
import { computeLegacyGaps } from '@/features/legacy/prefill/gaps';
import type { LegacyProposal } from '@/features/legacy/prefill/types';
import { serializeLegacySnapshot, type LegacySnapshot } from '@/features/legacy/snapshot';
import type { LegacyEntityType, LegacyItem } from '@/features/legacy/types';

function proposal(entityType: LegacyEntityType, id: string, snapshot: Omit<LegacySnapshot, 'v'>, suggested?: boolean): LegacyProposal {
    return {
        section: 'accounts',
        entityType,
        entityPublicId: id,
        title: snapshot.name,
        snapshot: { v: 1, ...snapshot },
        ...(suggested === false ? { suggested } : {})
    };
}

function item(
    publicId: string,
    entityType: LegacyEntityType | null,
    entityPublicId: string | null,
    snapshot: Omit<LegacySnapshot, 'v'> | string | null
): LegacyItem {
    return {
        publicId,
        section: 'accounts',
        title: 'Title',
        body: null,
        location: null,
        sortOrder: 1,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: null,
        entityType,
        entityPublicId,
        snapshot: typeof snapshot === 'string' || snapshot == null ? snapshot : serializeLegacySnapshot({ v: 1, ...snapshot }),
        snapshotAt: null
    };
}

describe('computeLegacyGaps', () => {
    it('disparue, renommée, autre établissement ; une entité non liée est nouvelle', () => {
        const current = [
            proposal('account', 'A1', { name: 'Same', institution: 'Inst' }),
            proposal('account', 'A2', { name: 'New name', institution: 'Inst' }),
            proposal('account', 'A3', { name: 'Name', institution: 'Other' }),
            proposal('account', 'A4', { name: 'Unlinked' }),
            proposal('file', 'F1', { name: 'Known only' }, false)
        ];
        const items = [
            item('I1', 'account', 'A1', { name: 'Same', institution: 'Inst' }),
            item('I2', 'account', 'A2', { name: 'Old name', institution: 'Inst' }),
            item('I3', 'account', 'A3', { name: 'Name', institution: 'Inst' }),
            item('I4', 'account', 'GONE', { name: 'Gone' }),
            item('I5', null, null, null)
        ];
        const gaps = computeLegacyGaps(items, current, ['account', 'file']);
        expect(Object.keys(gaps.byItem).sort()).toEqual(['I2', 'I3', 'I4']);
        expect(gaps.byItem.I2).toMatchObject({ kinds: ['renamed'], proposal: { entityPublicId: 'A2' } });
        expect(gaps.byItem.I3.kinds).toEqual(['institutionChanged']);
        expect(gaps.byItem.I4).toEqual({ publicId: 'I4', kinds: ['removed'], proposal: null });
        expect(gaps.counts).toEqual({ removed: 1, renamed: 1, institutionChanged: 1 });
        expect(gaps.newProposals.map((p) => p.entityPublicId)).toEqual(['A4']);
    });

    it('une nature non lue (source en échec) n’est jamais dite disparue', () => {
        const items = [item('I1', 'tier', 'T1', { name: 'X' })];
        expect(computeLegacyGaps(items, [], ['account']).byItem).toEqual({});
        expect(computeLegacyGaps(items, [], ['tier']).byItem.I1.kinds).toEqual(['removed']);
        expect(computeLegacyGaps(items, []).byItem.I1.kinds).toEqual(['removed']);
    });

    it('copie illisible : seule la disparition est vérifiée ; libellé fixe : pas de renommage', () => {
        const unreadable = item('I1', 'account', 'A1', 'enc:d1:AAAA');
        expect(computeLegacyGaps([unreadable], [proposal('account', 'A1', { name: 'Other' })]).byItem).toEqual({});
        const profile = item('I2', 'retirementProfile', 'profile', { name: 'Label fr' });
        expect(computeLegacyGaps([profile], [proposal('retirementProfile', 'profile', { name: 'Label en' })]).byItem).toEqual({});
    });
});
