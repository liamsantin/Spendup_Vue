import { describe, expect, it } from 'vitest';
import {
    displayCurrency,
    formatOperationDate,
    involvedAccountPublicIds,
    isOperationDateInFutureUtc,
    isValidYmd,
    movementCurrency,
    movementForAccount,
    recurrenceAmountVariance,
    formatSignedAmountDelta,
    resolveTransactionAmountDisplay,
    signedAmountForSens,
    matchesTransactionSearch,
    normalizeTransaction,
    normalizeTransactionFiles,
    sanitizeFilePublicIds,
    sortTransactions,
    sourceAccountPublicId,
    targetAccountPublicId,
    todayUtcYmd
} from '@/features/transactions/format';
import type { Transaction } from '@/features/transactions/types';

function tx(partial: Partial<Transaction> = {}): Transaction {
    return {
        publicId: 'tx-1',
        type: 'depense',
        status: 'validee',
        source: 'manuelle',
        recurringExpensePublicId: null,
        recurringIncomePublicId: null,
        duePublicId: null,
        duePlannedAmount: null,
        label: 'Courses',
        amount: 42.5,
        currency: 'CHF',
        operationDate: '2026-09-07',
        valueDate: null,
        paymentMethodPublicId: null,
        categoryPublicId: null,
        tierPublicId: null,
        createdByUserPublicId: 'u-1',
        createdByDisplayName: 'Liam',
        createdByPhotoUrl: null,
        createdAt: '2026-09-07T11:03:44.1234567Z',
        updatedAt: null,
        movements: [{ accountPublicId: 'acc-1', amount: 42.5, sens: 'debit' }],
        files: [],
        savingsGoalPublicId: null,
        assetPublicId: null,
        tagPublicIds: [],
        ...partial
    };
}

describe('transactions format', () => {
    it('valide les dates calendaires et compare en UTC', () => {
        const now = new Date('2026-09-07T23:30:00.000Z');
        expect(todayUtcYmd(now)).toBe('2026-09-07');
        expect(isValidYmd('2026-09-07')).toBe(true);
        expect(isValidYmd('2026-13-01')).toBe(false);
        expect(isOperationDateInFutureUtc('2026-09-07', now)).toBe(false);
        expect(isOperationDateInFutureUtc('2026-09-08', now)).toBe(true);
    });

    it('formate une date sans dérive de fuseau', () => {
        expect(formatOperationDate('2026-09-07', 'fr-CH')).toMatch(/7/);
    });

    it('prend le mouvement du compte filtré, pas movements[0]', () => {
        const transfer = tx({
            type: 'transfert',
            movements: [
                { accountPublicId: 'acc-src', amount: 10, sens: 'debit' },
                { accountPublicId: 'acc-dst', amount: 10, sens: 'credit' }
            ]
        });
        expect(movementForAccount(transfer, 'acc-dst')?.sens).toBe('credit');
        expect(sourceAccountPublicId(transfer)).toBe('acc-src');
        expect(targetAccountPublicId(transfer)).toBe('acc-dst');
        expect(involvedAccountPublicIds(transfer)).toEqual(['acc-src', 'acc-dst']);
    });

    it('donne la devise de chaque jambe d’un transfert entre devises', () => {
        const transfer = tx({
            type: 'transfert',
            amount: 105,
            exchange: { counterpartyAmount: 107.45, counterpartyCurrency: 'EUR', feeAmount: 5, rate: 1.0745 },
            movements: [
                { accountPublicId: 'acc-src', amount: 105, sens: 'debit' },
                { accountPublicId: 'acc-dst', amount: 107.45, sens: 'credit' }
            ]
        });
        expect(transfer.movements.map((movement) => movementCurrency(transfer, movement))).toEqual(['CHF', 'EUR']);
        expect(displayCurrency(transfer)).toBe('CHF');
        expect(displayCurrency(transfer, 'acc-src')).toBe('CHF');
        expect(displayCurrency(transfer, 'acc-dst')).toBe('EUR');
        expect(displayCurrency(tx(), 'acc-1')).toBe('CHF');
    });

    it('ne prend pas le compte crédité pour la source quand l’autre jambe a disparu', () => {
        const orphan = tx({ type: 'transfert', movements: [{ accountPublicId: 'acc-dst', amount: 10, sens: 'credit' }] });
        expect(sourceAccountPublicId(orphan)).toBeNull();
        expect(targetAccountPublicId(orphan)).toBe('acc-dst');
    });

    it('garde l’origine « import » et un change absent à null', () => {
        expect(normalizeTransaction(tx({ source: 'import' })).source).toBe('import');
        expect(normalizeTransaction(tx()).exchange).toBeNull();
    });

    it('affiche un placeholder si le montant est masqué', () => {
        expect(resolveTransactionAmountDisplay(null, 'CHF').hidden).toBe(true);
        expect(resolveTransactionAmountDisplay(null, 'CHF').text).toBe('—');
        expect(resolveTransactionAmountDisplay(12.5, 'CHF', 'fr-CH').hidden).toBe(false);
        expect(signedAmountForSens(12.5, 'debit')).toBe(-12.5);
        expect(signedAmountForSens(12.5, 'credit')).toBe(12.5);
        expect(signedAmountForSens(null, 'debit')).toBeNull();
    });

    it('signale un écart de montant par rapport à la récurrence', () => {
        expect(recurrenceAmountVariance(1600, 1400, 'depense')?.tone).toBe('unfavorable');
        expect(recurrenceAmountVariance(1200, 1400, 'depense')?.tone).toBe('favorable');
        expect(recurrenceAmountVariance(5200, 5000, 'revenu')?.tone).toBe('favorable');
        expect(recurrenceAmountVariance(4800, 5000, 'revenu')?.tone).toBe('unfavorable');
        expect(recurrenceAmountVariance(1400, 1400, 'depense')).toBeNull();
        expect(formatSignedAmountDelta(200, 'CHF', 'en-CH')).toMatch(/^\+/);
        expect(formatSignedAmountDelta(-200, 'CHF', 'en-CH')).toMatch(/^−/);
    });

    it('conserve duePlannedAmount si l’API ne le renvoie plus', () => {
        const previous = tx({ source: 'recurrence', duePlannedAmount: 1400, amount: 1400 });
        const updated = normalizeTransaction(tx({ source: 'recurrence', duePlannedAmount: null, amount: 1600 }), previous);
        expect(updated.duePlannedAmount).toBe(1400);
    });

    it('trie par date d’opération desc puis saisie récente', () => {
        const a = tx({ publicId: 'a', operationDate: '2026-09-01', createdAt: '2026-09-01T10:00:00Z' });
        const b = tx({ publicId: 'b', operationDate: '2026-09-02', createdAt: '2026-09-02T10:00:00Z' });
        const c = tx({ publicId: 'c', operationDate: '2026-09-02', createdAt: '2026-09-02T12:00:00Z' });
        expect(sortTransactions([a, b, c]).map((item) => item.publicId)).toEqual(['c', 'b', 'a']);
    });

    it('trie par libellé, montant (nulls à la fin) ou date croissante', () => {
        const a = tx({ publicId: 'a', label: 'Zoo', amount: 10, operationDate: '2026-09-01' });
        const b = tx({ publicId: 'b', label: 'Alpha', amount: 50, operationDate: '2026-09-03' });
        const hidden = tx({ publicId: 'c', label: 'Masqué', amount: null, operationDate: '2026-09-02' });
        expect(sortTransactions([a, b], 'labelAsc').map((item) => item.publicId)).toEqual(['b', 'a']);
        expect(sortTransactions([a, b, hidden], 'amountDesc').map((item) => item.publicId)).toEqual(['b', 'a', 'c']);
        expect(sortTransactions([b, a], 'dateAsc').map((item) => item.publicId)).toEqual(['a', 'b']);
    });

    it('recherche libellé, compte, contrepartie et montant', () => {
        const item = tx({ label: 'Courses', amount: 12.5, createdByDisplayName: 'Liam' });
        expect(matchesTransactionSearch(item, 'courses')).toBe(true);
        expect(matchesTransactionSearch(item, 'liam')).toBe(true);
        expect(matchesTransactionSearch(item, '12,5', { amountText: '12,50' })).toBe(true);
        expect(matchesTransactionSearch(item, 'john', { tierHaystack: 'Papa John Doe' })).toBe(true);
        expect(matchesTransactionSearch(item, 'banque cantonale', { accountNames: ['Banque Cantonale'] })).toBe(true);
        expect(matchesTransactionSearch(item, 'xyz')).toBe(false);
        expect(
            matchesTransactionSearch(
                tx({ files: [{ publicId: 'f1', nameOriginal: 'facture-edf.pdf', sizeBytes: 12, mimeType: 'application/pdf' }] }),
                'edf'
            )
        ).toBe(true);
    });

    it('normalise files[] et déduplique les publicId à attacher', () => {
        expect(normalizeTransactionFiles(undefined)).toEqual([]);
        expect(
            normalizeTransactionFiles([{ publicId: '  f1  ', nameOriginal: 'a.pdf', sizeBytes: 10, mimeType: 'application/pdf' }])
        ).toEqual([{ publicId: 'f1', nameOriginal: 'a.pdf', sizeBytes: 10, mimeType: 'application/pdf' }]);
        expect(normalizeTransaction({ ...tx(), files: undefined as unknown as Transaction['files'] }).files).toEqual([]);
        expect(sanitizeFilePublicIds([' f1 ', 'f1', '', 'f2', 'f3', 'f4', 'f5', 'f6'])).toEqual(['f1', 'f2', 'f3', 'f4', 'f5']);
    });

    it('normalise assetPublicId en string ou null', () => {
        expect(normalizeTransaction(tx()).assetPublicId).toBeNull();
        expect(normalizeTransaction(tx({ assetPublicId: '  asset-1  ' })).assetPublicId).toBe('asset-1');
        expect(normalizeTransaction(tx({ assetPublicId: '   ' })).assetPublicId).toBeNull();
    });

    it('normalise tagPublicIds en tableau (jamais null)', () => {
        expect(normalizeTransaction({ ...tx(), tagPublicIds: undefined as unknown as string[] }).tagPublicIds).toEqual([]);
        expect(normalizeTransaction(tx({ tagPublicIds: [' t-1 ', 't-1', 't-2'] })).tagPublicIds).toEqual(['t-1', 't-2']);
        expect(matchesTransactionSearch(tx(), 'urgent', { tagNames: ['Urgent'] })).toBe(true);
    });
});
