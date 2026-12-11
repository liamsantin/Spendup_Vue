import { beforeEach, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '@/features/demo/handle';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import type { ExchangeEntry, ExchangeSummary, ExchangeThread } from '@/features/exchanges/types';

/** Roadmap Échanges, phase 2 : fil d’une personne rejoué en mémoire. */
describe('démo — fil d’échanges', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('sert le fil de Marc avec la déclaration de remboursement et le solde des dettes ouvertes', () => {
        const thread = handleDemoRequest('GET', '/api/exchanges?with=FRDMARC') as ExchangeThread;
        expect(thread.person).toMatchObject({ publicId: 'FRDMARC', isFriend: true, canExchange: true });
        expect(thread.retentionDays).toBe(30);
        expect(thread.items[0]).toMatchObject({ kind: 'repaymentDeclared', direction: 'received', canAck: true });
        expect(thread.openDebtCount).toBeGreaterThan(0);
        expect(thread.openDebtBalance[0]).toMatchObject({ currency: 'CHF' });

        const summary = handleDemoRequest('GET', '/api/exchanges/summary') as ExchangeSummary;
        expect(summary.items).toContainEqual({ userPublicId: 'FRDMARC', pendingCount: 0, repaymentsToConfirm: 1 });
        expect(handleDemoRequest('GET', '/api/exchanges/pending')).toEqual({ items: [] });
    });

    it('accuse réception, puis refuse une valeur inconnue et une personne hors lien', () => {
        const acked = handleDemoRequest('PUT', '/api/exchanges/EXCMARC/ack', { ack: 'thanks' }) as ExchangeEntry;
        expect(acked.ack).toBe('thanks');
        expect(acked.ackAt).not.toBeNull();
        expect(() => handleDemoRequest('PUT', '/api/exchanges/EXCMARC/ack', { ack: 'bof' })).toThrow(/invalide/);
        expect(() => handleDemoRequest('GET', '/api/exchanges?with=FRDINCONNU')).toThrow(/introuvable/);
    });

    it('écrit une entrée quand on conteste puis relance', () => {
        handleDemoRequest('POST', '/api/shared-debts/SHDMARC/declared-repayment/contest');
        handleDemoRequest('POST', '/api/shared-debts/SHDMARC/remind');
        const kinds = demoDb()
            .exchanges.filter((entry) => entry.withUserPublicId === 'FRDMARC')
            .map((entry) => `${entry.kind}:${entry.direction}`);
        expect(kinds).toEqual(expect.arrayContaining(['repaymentContested:sent', 'debtReminder:sent', 'repaymentDeclared:received']));
    });
});
