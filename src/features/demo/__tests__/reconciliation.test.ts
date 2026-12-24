import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountBalanceSnapshot, Reconciliation, ReconciliationSummary } from '@/features/accounts/types';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { movementOn } from '@/features/demo/reconciliation';
import type { AppError } from '@/utils/errors/app-error';

/** Pointage entre deux relevés de solde, en démo (lot 1, chantier 1.3) : mêmes règles que l'API. */

const BASE = '/api/accounts/ACCCOUR/balance-snapshots';
const SEPTEMBER = 'SNP0001';
const OCTOBER = 'SNP0002';
const NOVEMBER = 'SNP0003';

const list = () => (handleDemoRequest('GET', `${BASE}?page=1&pageSize=50`) as { items: AccountBalanceSnapshot[] }).items;
const reconciliation = (id: string, query = '') => handleDemoRequest('GET', `${BASE}/${id}/reconciliation${query}`) as Reconciliation;
const point = (id: string, body: unknown) => handleDemoRequest('PUT', `${BASE}/${id}/reconciliation/points`, body) as ReconciliationSummary;
const lock = (id: string) => handleDemoRequest('POST', `${BASE}/${id}/reconciliation/lock`) as ReconciliationSummary;
const isLocked = (id: string) => !!list().find((item) => item.publicId === id)?.lockedAt;

function refusal(run: () => unknown): AppError {
    try {
        run();
    } catch (error) {
        return error as AppError;
    }
    throw new Error('aucun refus');
}

function transactionBody(id: string) {
    const tx = demoDb().transactions.find((item) => item.publicId === id);
    if (!tx) throw new Error(`${id} absente`);
    return { type: tx.type, accountPublicId: 'ACCCOUR', label: tx.label, amount: tx.amount, operationDate: tx.operationDate };
}

describe('pointage en démo', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date(2026, 10, 14, 12), toFake: ['Date'] });
        resetDemoDb();
    });

    afterEach(() => vi.useRealTimers());

    it('part d’un mois verrouillé et d’un relevé à pointer, aux soldes expliqués par les opérations', () => {
        expect(list().map((item) => [item.publicId, item.snapshotAt.slice(0, 10), item.balance])).toEqual([
            [NOVEMBER, '2026-11-06', 5126.9],
            [OCTOBER, '2026-10-31', 1360.3],
            [SEPTEMBER, '2026-09-30', 397.5]
        ]);
        for (const item of list()) expect(item.computedBalance).toBe(item.balance);
        expect(list()[1]).toMatchObject({ lockedFrom: '2026-10-01', lockedTo: '2026-10-31' });
        expect(reconciliation(OCTOBER).summary).toMatchObject({ difference: 0, unpointedCount: 0, openingBalance: 397.5 });
    });

    it('propose les opérations depuis le relevé précédent, puis verrouille une fois l’écart expliqué', () => {
        const { summary, items, totalCount } = reconciliation(NOVEMBER, '?page=1&pageSize=4');
        expect(summary).toMatchObject({
            from: '2026-11-01',
            to: '2026-11-06',
            openingBalance: 1360.3,
            closingBalance: 5126.9,
            expectedTotal: 3766.6,
            pointedTotal: 0,
            difference: 3766.6,
            unpointedCount: 6,
            unpointedTotal: 3766.6,
            lockedAt: null
        });
        expect(totalCount).toBe(6);
        expect(items).toHaveLength(4);
        expect(items[0].operationDate).toBe('2026-11-01');

        expect(point(NOVEMBER, { transactionPublicIds: ['TXN0001'], pointed: true })).toMatchObject({
            pointedTotal: 6200,
            difference: -2433.4
        });
        expect(refusal(() => lock(NOVEMBER)).message).toMatch(/ne correspond pas à l’écart/);
        expect(point(NOVEMBER, { all: true, pointed: true })).toMatchObject({ difference: 0, pointedCount: 6, unpointedCount: 0 });
        expect(lock(NOVEMBER).lockedAt).toBeTruthy();
        expect(isLocked(NOVEMBER)).toBe(true);

        expect(refusal(() => point(NOVEMBER, { all: true, pointed: false })).message).toMatch(/retirez le verrou/);
        const unlocked = handleDemoRequest('DELETE', `${BASE}/${NOVEMBER}/reconciliation/lock`) as ReconciliationSummary;
        expect(unlocked).toMatchObject({ lockedAt: null, pointedCount: 6 });
    });

    it('refuse une opération hors de la période ou pointée ailleurs', () => {
        for (const id of ['TXN0005', 'TXN0007']) {
            expect(refusal(() => point(NOVEMBER, { transactionPublicIds: [id], pointed: true })).message).toMatch(/n'est pas à pointer/);
        }
        expect(refusal(() => point(NOVEMBER, { transactionPublicIds: [], pointed: true })).message).toMatch(/au moins une opération/);
    });

    it('demande de confirmer une écriture qui change une période verrouillée', () => {
        const body = transactionBody('TXN0009');
        const locked = refusal(() => handleDemoRequest('PUT', '/api/transactions/TXN0009', { ...body, amount: 120 }));
        expect(locked).toMatchObject({
            status: 409,
            code: 'PERIOD_LOCKED',
            details: { periods: [{ accountPublicId: 'ACCCOUR', balanceSnapshotPublicId: OCTOBER, from: '2026-10-01', to: '2026-10-31' }] }
        });
        expect(refusal(() => handleDemoRequest('DELETE', '/api/transactions/TXN0009')).code).toBe('PERIOD_LOCKED');
        expect(refusal(() => handleDemoRequest('POST', '/api/transactions', { ...body, label: 'Oubli', amount: 5 })).code).toBe(
            'PERIOD_LOCKED'
        );

        // Le libellé ne change ni le solde ni la date : rien n'est demandé, le pointage reste.
        handleDemoRequest('PUT', '/api/transactions/TXN0009', { ...body, label: 'Migros Lausanne' });
        expect(isLocked(OCTOBER)).toBe(true);

        handleDemoRequest('PUT', '/api/transactions/TXN0009', { ...body, amount: 120, unlockPeriod: true });
        expect(isLocked(OCTOBER)).toBe(false);
        const { summary, items } = reconciliation(OCTOBER);
        expect(summary.unpointedCount).toBe(1);
        expect(items.find((item) => !item.pointed)).toMatchObject({ transactionPublicId: 'TXN0009', amount: -120 });
    });

    it('protège aussi les deux relevés de la période', () => {
        for (const id of [SEPTEMBER, OCTOBER]) {
            expect(refusal(() => handleDemoRequest('DELETE', `${BASE}/${id}`)).code).toBe('PERIOD_LOCKED');
        }
        const update = { balance: 400, snapshotAt: '2026-09-30T12:00:00.000Z', note: null };
        expect(refusal(() => handleDemoRequest('PUT', `${BASE}/${SEPTEMBER}`, update)).code).toBe('PERIOD_LOCKED');
        handleDemoRequest('PUT', `${BASE}/${SEPTEMBER}`, { ...update, balance: 397.5, note: 'Vérifié' });
        expect(isLocked(OCTOBER)).toBe(true);

        handleDemoRequest('DELETE', `${BASE}/${OCTOBER}?unlockPeriod=true`);
        expect(list().map((item) => item.publicId)).toEqual([NOVEMBER, SEPTEMBER]);
        const october = demoDb().transactions.find((item) => item.publicId === 'TXN0009');
        expect(october && movementOn(october, 'ACCCOUR')?.pointed).toBe(false);
        // Le relevé suivant repart de celui de septembre.
        expect(reconciliation(NOVEMBER).summary).toMatchObject({ from: '2026-10-01', openingSnapshotPublicId: SEPTEMBER });
    });

    it('montre une opération oubliée d’une période verrouillée, à pointer sur le relevé suivant', () => {
        const body = { ...transactionBody('TXN0009'), label: 'Oubli', amount: 5, unlockPeriod: true };
        handleDemoRequest('POST', '/api/transactions', body);
        demoDb().balanceSnapshots.find((item) => item.publicId === OCTOBER)!.balance -= 5;
        point(OCTOBER, { all: true, pointed: true });
        const forgotten = demoDb().transactions.find((item) => item.label === 'Oubli')!;
        demoDb().balanceSnapshots.find((item) => item.publicId === OCTOBER)!.balance += 5;
        point(OCTOBER, { transactionPublicIds: [forgotten.publicId], pointed: false });
        lock(OCTOBER);

        expect(reconciliation(NOVEMBER).items[0]).toMatchObject({ label: 'Oubli', pointed: false, carriedOver: true });
    });

    it('crée, contrôle et supprime un relevé manuel ; celui d’un import ne se supprime pas', () => {
        const created = handleDemoRequest('POST', BASE, { balance: 4820.4, snapshotAt: '2026-11-14T10:00:00.000Z', note: ' Fin ' });
        expect(created).toMatchObject({ source: 'manual', note: 'Fin', computedBalance: 4820.4, lockedAt: null });
        expect(refusal(() => handleDemoRequest('POST', BASE, { balance: 1, snapshotAt: '2026-11-20T10:00:00.000Z' })).message).toMatch(
            /futur/
        );

        demoDb().balanceSnapshots.at(-1)!.source = 'bank_import';
        const id = (created as AccountBalanceSnapshot).publicId;
        expect(refusal(() => handleDemoRequest('DELETE', `${BASE}/${id}`)).message).toMatch(/Seuls les relevés manuels/);
        expect(refusal(() => handleDemoRequest('GET', `${BASE}/inconnu/reconciliation`)).status).toBe(404);
    });
});
