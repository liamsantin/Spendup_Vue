import { describe, expect, it } from 'vitest';
import {
    budgetCurrentPeriodStart,
    clampToolLines,
    budgetLinePathLabel,
    findBudgetConflict,
    defaultBudgetLineChoices,
    exchangeBadgeCount,
    exchangeEntryMessageKey,
    exchangeRelationKeys,
    exchangeStatusKey,
    isSendableFile,
    matchCategoryByPath,
    mergeExchangeEntries,
    exchangeEntriesByDay
} from '@/features/exchanges/format';
import type { Category } from '@/features/categories/types';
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

    it('retrouve ma catégorie personnelle au même chemin et propose la revue des budgets', () => {
        const cat = (publicId: string, name: string, children: Category[] = [], extra: Partial<Category> = {}): Category => ({
            publicId,
            name,
            type: 'depense',
            color: null,
            icone: null,
            parentPublicId: null,
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: null,
            children,
            ...extra
        });
        const mine = [
            cat('LOG', 'logement', [cat('LOY', 'Loyer')]),
            cat('FAM', 'Courses', [], { isFamily: true }),
            cat('REV', 'Salaire', [], { type: 'revenu' })
        ];
        expect(matchCategoryByPath(mine, ['Logement', 'loyer'], 'depense')).toBe('LOY');
        expect(matchCategoryByPath(mine, ['Logement'], 'depense')).toBe('LOG');
        expect(matchCategoryByPath(mine, ['Courses'], 'depense')).toBeNull();
        expect(matchCategoryByPath(mine, ['Salaire'], 'depense')).toBeNull();
        expect(matchCategoryByPath(mine, null, null)).toBeNull();
        expect(budgetLinePathLabel(['Logement', 'Loyer'])).toBe('Logement › Loyer');

        const line = { name: 'Loyer', limitAmount: 1800, currency: 'CHF', periode: 'mensuel', rollover: 'aucun' } as const;
        expect(
            defaultBudgetLineChoices(
                [
                    { ...line, categoryPath: ['Logement', 'Loyer'], categoryType: 'depense' },
                    { ...line, name: 'Sport', categoryPath: ['Sport'], categoryType: 'depense' },
                    { ...line, name: 'Tout', categoryPath: null, categoryType: null }
                ],
                mine
            )
        ).toEqual([
            { skip: false, categoryPublicId: 'LOY', createFromPath: false, limitAmount: 1800, currency: 'CHF' },
            { skip: false, categoryPublicId: null, createFromPath: true, limitAmount: 1800, currency: 'CHF' },
            { skip: false, categoryPublicId: null, createFromPath: false, limitAmount: 1800, currency: 'CHF' }
        ]);

        const accepted = { status: 'accepted', direction: 'received' } as const;
        expect(exchangeStatusKey({ ...accepted, kind: 'categoryTemplate', copiedRefPublicId: 'C1' })).toBe(
            'exchanges.status.accepted.receivedCategoryTemplate'
        );
        expect(exchangeStatusKey({ ...accepted, kind: 'budgetTemplate', copiedRefPublicId: 'B1' })).toBe(
            'exchanges.status.accepted.receivedBudgetTemplate'
        );
        expect(exchangeStatusKey({ ...accepted, kind: 'budgetTemplate', copiedRefPublicId: null })).toBe(
            'exchanges.status.accepted.receivedBudgetTemplateSkipped'
        );
    });
});

describe('exchangeEntriesByDay', () => {
    it('regroupe par jour, du plus ancien au plus récent', () => {
        const at = (publicId: string, createdAt: string) => ({ publicId, createdAt }) as ExchangeEntry;
        const groups = exchangeEntriesByDay([
            at('c', '2026-12-11T15:00:00'),
            at('a', '2026-12-10T09:00:00'),
            at('b', '2026-12-11T08:00:00')
        ]);
        expect(groups.map((g) => [g.day, g.entries.map((e) => e.publicId)])).toEqual([
            ['2026-12-10', ['a']],
            ['2026-12-11', ['b', 'c']]
        ]);
    });
});

describe('budget reçu : début et doublon', () => {
    it('début de la période en cours aligné sur le calendrier', () => {
        expect(budgetCurrentPeriodStart('mensuel', '2026-12-14')).toBe('2026-12-01');
        expect(budgetCurrentPeriodStart('hebdomadaire', '2026-12-14')).toBe('2026-12-14');
        expect(budgetCurrentPeriodStart('hebdomadaire', '2026-12-13')).toBe('2026-12-07');
        expect(budgetCurrentPeriodStart('trimestriel', '2026-11-30')).toBe('2026-10-01');
        expect(budgetCurrentPeriodStart('annuel', '2026-12-14')).toBe('2026-01-01');
    });

    it('signale un budget personnel de même catégorie, période et début, jamais un budget du foyer', () => {
        const budgets = [
            {
                publicId: 'B1',
                name: 'Courses',
                categoryPublicId: 'C1',
                periode: 'mensuel' as const,
                startDate: '2026-12-01',
                isFamily: false
            },
            { publicId: 'B2', name: 'Global', categoryPublicId: null, periode: 'mensuel' as const, startDate: '2026-12-01', isFamily: true }
        ];
        expect(findBudgetConflict(budgets, { categoryPublicId: 'C1', periode: 'mensuel', startDate: '2026-12-01' })?.publicId).toBe('B1');
        expect(findBudgetConflict(budgets, { categoryPublicId: 'C1', periode: 'mensuel', startDate: '2027-01-01' })).toBeNull();
        expect(findBudgetConflict(budgets, { categoryPublicId: 'C1', periode: 'annuel', startDate: '2026-12-01' })).toBeNull();
        expect(findBudgetConflict(budgets, { categoryPublicId: null, periode: 'mensuel', startDate: '2026-12-01' })).toBeNull();
    });
});

describe('clampToolLines', () => {
    it('respecte les limites de l’API : 16 lignes, libellé 80, valeur 120, lignes sans libellé retirées', () => {
        const lines = Array.from({ length: 20 }, (_, i) => ({ label: i === 0 ? ' ' : `L${i}`, value: 'v' }));
        expect(clampToolLines(lines)).toHaveLength(16);
        const [line] = clampToolLines([{ label: 'a'.repeat(90), value: 'b'.repeat(200) }]);
        expect(line!.label).toHaveLength(80);
        expect(line!.value).toHaveLength(120);
        expect(line!.value.endsWith('…')).toBe(true);
    });
});
