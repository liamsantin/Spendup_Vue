import { beforeEach, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '@/features/demo/handle';
import { resetDemoDb } from '@/features/demo/db';
import type { ReceiptSuggestion } from '@/features/transactions/types';

/** Ticket lu en démo (lot 4, phase 3) : alias du tier dans le commerçant. */
describe('démo : suggestion depuis un ticket', () => {
    beforeEach(() => resetDemoDb());

    const suggest = (merchant: string) =>
        handleDemoRequest('POST', '/api/transactions/receipt-suggestion', {
            accountPublicId: 'ACCCOUR',
            merchant,
            amount: 12
        }) as ReceiptSuggestion;

    it('reconnaît Migros par son alias, rien pour un inconnu', () => {
        expect(suggest('MIGROS Delémont').tierPublicId).toBe('TIERMIG');
        expect(suggest('Boulangerie inconnue')).toEqual({ tierPublicId: null, categoryPublicId: null });
    });
});
