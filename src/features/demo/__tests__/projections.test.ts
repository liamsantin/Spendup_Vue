import { beforeEach, describe, expect, it } from 'vitest';
import { demoDb, resetDemoDb, slideDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { todayYmd } from '@/features/demo/recurring';
import type {
    ProjectionDetail,
    ProjectionImportCandidateList,
    ProjectionList,
    ProjectionStartBalanceAccountList
} from '@/features/projections/types';
import { AppError } from '@/utils/errors/app-error';

const call = <T>(method: string, url: string, body?: unknown) => handleDemoRequest(method, url, body) as T;

function status(run: () => unknown): number {
    try {
        run();
    } catch (error) {
        return error instanceof AppError ? error.status : -1;
    }
    return 0;
}

const line = (overrides: Record<string, unknown> = {}) => ({
    label: 'Prime',
    amount: 1000,
    isInflow: true,
    firstDate: '2027-01-15',
    recurrence: 'aucun',
    ...overrides
});

describe('projections de la démo (API simulée)', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('C7 : import sans les virements permanents, à partir de la prochaine échéance non réglée', () => {
        const start = todayYmd();
        const next = new Date(`${start}T12:00:00`);
        next.setDate(1);
        next.setMonth(next.getMonth() + 1);
        const first = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-05`;
        const template = {
            frequency: 'mensuel',
            plannedAmount: 100,
            startDate: first,
            endDate: null,
            isActive: true,
            accountPublicId: 'ACCCOUR'
        };
        const create = (body: object) => call<{ publicId: string }>('POST', '/api/recurring-expenses', { ...template, ...body }).publicId;
        const transfer = create({ name: 'Vers l’épargne', expenseType: 'virement', targetAccountPublicId: 'ACCSAVE' });
        const gym = create({ name: 'Salle de sport', expenseType: 'abonnement' });
        const candidate = (id: string) =>
            call<ProjectionImportCandidateList>('GET', `/api/projections/import-candidates?startDate=${start}`).items.find(
                (item) => item.publicId === id
            );
        expect(candidate(transfer)).toBeUndefined();
        expect(candidate(gym)?.firstDate).toBe(first);

        const dues = call<{ items: { publicId: string; scheduledAt: string }[] }>('GET', `/api/recurring-expenses/${gym}/dues`).items;
        call('POST', `/api/recurring-expenses/${gym}/dues/${dues[0].publicId}/confirm`, {});
        expect(candidate(gym)?.firstDate).toBe(dues[1].scheduledAt);
    });

    it('liste : deux projections d’exemple, la plus récemment modifiée d’abord', () => {
        const { items, totalCount } = call<ProjectionList>('GET', '/api/projections');
        expect(totalCount).toBe(2);
        expect(items.map((p) => p.publicId)).toEqual(['PRJCTR1', 'PRJLOY1']);
        expect(items[0].startBalanceSource).toBe('accounts');
        expect(items[0].startBalance).toBe(23420.4);
        expect(items[1].startBalanceSource).toBe('manual');
        expect(items[0].monthEndBalances).toHaveLength(13);
        expect(items[0].lineCount).toBe(10);
        expect(items[1].lineCount).toBe(9);
    });

    it('fiche « contrat » : lignes importées des récurrences, salaire arrêté, chômage ensuite', () => {
        const detail = call<ProjectionDetail>('GET', '/api/projections/PRJCTR1');
        expect(detail.endDate).toBe('2027-11-13');
        expect(detail.startBalance.accounts.map((a) => a.publicId)).toEqual(['ACCCOUR', 'ACCSAVE']);
        const salary = detail.lines.find((l) => l.originPublicId === 'RINSAL1');
        expect(salary).toMatchObject({ origin: 'recurringIncome', firstDate: '2026-12-01', endDate: '2027-05-31', amount: 6200 });
        const rent = detail.lines.find((l) => l.originPublicId === 'REXLOYR');
        expect(rent).toMatchObject({ origin: 'recurringExpense', firstDate: '2026-12-02', isInflow: false, recurrence: 'mensuel' });
        expect(detail.lines.find((l) => l.originPublicId === 'REXIMP1')?.recurrence).toBe('trimestriel');
        expect(detail.lines.at(-1)).toMatchObject({ origin: 'manual', recurrence: 'mensuel', firstDate: '2027-07-05' });
        expect(detail.result.months).toHaveLength(13);
        expect(detail.result.finalBalance).toBe(detail.result.months.at(-1)?.closingBalance);
    });

    it('import : candidats signalés « déjà dans la projection », import tout ou rien', () => {
        const list = call<ProjectionImportCandidateList>('GET', '/api/projections/import-candidates?projectionPublicId=PRJLOY1');
        const byId = Object.fromEntries(list.items.map((c) => [c.publicId, c]));
        expect(byId.REXLOYR.alreadyImported).toBe(true);
        expect(byId.REXCFF1).toMatchObject({ alreadyImported: false, importable: true, amount: 175, firstDate: '2026-12-08' });
        expect(byId.RINALL1).toMatchObject({ kind: 'recurringIncome', isInflow: true });

        expect(status(() => call('POST', '/api/projections/PRJLOY1/lines/import', {}))).toBe(400);
        expect(
            status(() => call('POST', '/api/projections/PRJLOY1/lines/import', { recurringExpensePublicIds: ['REXCFF1', 'NOPE'] }))
        ).toBe(404);
        const before = call<ProjectionDetail>('GET', '/api/projections/PRJLOY1').lines.length;
        const after = call<ProjectionDetail>('POST', '/api/projections/PRJLOY1/lines/import', {
            recurringExpensePublicIds: ['REXCFF1'],
            recurringIncomePublicIds: ['RINALL1']
        });
        expect(after.lines).toHaveLength(before + 2);
        expect(after.lines.at(-1)).toMatchObject({
            originPublicId: 'RINALL1',
            originLabel: 'Allocations familiales',
            sortOrder: before + 1
        });
    });

    it('import : une hausse datée ouvre une ligne de plus et arrête la précédente la veille', () => {
        const rent = demoDb().recurringExpenses.find((e) => e.publicId === 'REXLOYR');
        if (rent) rent.priceChanges = [{ effectiveFrom: '2027-04-01', amount: 1950 }];
        const created = call<ProjectionDetail>('POST', '/api/projections', {
            name: 'Hausse',
            horizonMonths: 12,
            startDate: '2026-11-14'
        });
        const list = call<ProjectionImportCandidateList>(
            'GET',
            `/api/projections/import-candidates?projectionPublicId=${created.publicId}`
        );
        expect(list.items.find((c) => c.publicId === 'REXLOYR')?.priceChanges).toEqual([{ effectiveFrom: '2027-04-02', amount: 1950 }]);
        const detail = call<ProjectionDetail>('POST', `/api/projections/${created.publicId}/lines/import`, {
            recurringExpensePublicIds: ['REXLOYR']
        });
        expect(detail.lines.map((l) => [l.firstDate, l.endDate, l.amount])).toEqual([
            ['2026-12-02', '2027-04-01', 1850],
            ['2027-04-02', null, 1950]
        ]);
    });

    it('création : comptes du jour, solde repris, départ au jour de capture ; limite de 50', () => {
        const accounts = call<ProjectionStartBalanceAccountList>('GET', '/api/projections/start-balance/accounts?currency=CHF');
        expect(accounts.items.map((a) => a.publicId)).toContain('ACCSAVE');
        const created = call<ProjectionDetail>('POST', '/api/projections', {
            name: '  Vacances  ',
            horizonMonths: 6,
            startDate: '2020-01-01',
            startBalance: { source: 'accounts', accountPublicIds: ['ACCCOUR', 'ACCCASH'] }
        });
        expect(created).toMatchObject({ name: 'Vacances', currency: 'CHF', startDate: todayYmd(), horizonMonths: 6 });
        expect(created.startBalance).toMatchObject({ source: 'accounts', amount: 5060.4 });
        expect(status(() => call('POST', '/api/projections', { name: '', horizonMonths: 6 }))).toBe(400);
        expect(status(() => call('POST', '/api/projections', { name: 'X', horizonMonths: 121 }))).toBe(400);
        expect(
            status(() =>
                call('POST', '/api/projections', {
                    name: 'X',
                    horizonMonths: 6,
                    startBalance: { source: 'accounts', accountPublicIds: ['NOPE'] }
                })
            )
        ).toBe(404);

        while (demoDb().projections.length < 50) call('POST', '/api/projections', { name: 'Remplissage', horizonMonths: 3 });
        expect(status(() => call('POST', '/api/projections', { name: 'De trop', horizonMonths: 3 }))).toBe(400);
        expect(status(() => call('POST', '/api/projections/PRJCTR1/duplicate', {}))).toBe(400);
    });

    it('modification : départ figé tant que le solde vient des comptes, passage au solde saisi', () => {
        const body = { name: 'Contrat', horizonMonths: 24, startDate: '2026-12-01' };
        expect(status(() => call('PUT', '/api/projections/PRJCTR1', body))).toBe(400);
        const manual = call<ProjectionDetail>('PUT', '/api/projections/PRJCTR1', {
            ...body,
            startBalance: { source: 'manual', amount: 1500.555 }
        });
        expect(manual.startBalance).toMatchObject({ source: 'manual', amount: 1500.56, accounts: [], capturedAt: null });
        expect(manual.endDate).toBe('2028-11-30');
        expect(status(() => call('PUT', '/api/projections/PRJLOY1', { ...body, startBalance: { source: 'accounts' } }))).toBe(400);
    });

    it('reprise du solde : mêmes comptes que la capture précédente à défaut, départ au jour de capture', () => {
        demoDb().accounts.find((a) => a.publicId === 'ACCCOUR')!.currentBalance = 5000;
        const detail = call<ProjectionDetail>('POST', '/api/projections/PRJCTR1/start-balance/capture', { accountPublicIds: [] });
        expect(detail.startDate).toBe(todayYmd());
        expect(detail.startBalance.amount).toBe(23600);
        const other = call<ProjectionDetail>('POST', '/api/projections/PRJLOY1/start-balance/capture', { accountPublicIds: ['ACCCASH'] });
        expect(other.startBalance).toMatchObject({ source: 'accounts', amount: 240 });
    });

    it('duplication : « (copie) », lignes recopiées avec leur origine', () => {
        const source = call<ProjectionDetail>('GET', '/api/projections/PRJCTR1');
        const copy = call<ProjectionDetail>('POST', '/api/projections/PRJCTR1/duplicate', {});
        expect(copy.name).toBe('Si mon contrat s’arrête (copie)');
        expect(copy.publicId).not.toBe(source.publicId);
        expect(copy.lines.map((l) => [l.label, l.originPublicId])).toEqual(source.lines.map((l) => [l.label, l.originPublicId]));
        expect(copy.lines.some((l) => source.lines.some((s) => s.publicId === l.publicId))).toBe(false);
        expect(copy.result.finalBalance).toBe(source.result.finalBalance);
        expect(call<ProjectionList>('GET', '/api/projections').totalCount).toBe(3);
    });

    it('lignes : ajout, désactivation, suppression ; règles de l’API', () => {
        const added = call<ProjectionDetail>('POST', '/api/projections/PRJLOY1/lines', line());
        const created = added.lines.at(-1)!;
        expect(created).toMatchObject({ origin: 'manual', label: 'Prime', isEnabled: true, endDate: null });

        const off = call<ProjectionDetail>('PUT', `/api/projections/PRJLOY1/lines/${created.publicId}`, line({ isEnabled: false }));
        expect(off.lines.find((l) => l.publicId === created.publicId)?.isEnabled).toBe(false);
        expect(off.result.finalBalance).toBe(added.result.finalBalance - 1000);

        expect(call('DELETE', `/api/projections/PRJLOY1/lines/${created.publicId}`)).toBeUndefined();
        expect(call<ProjectionDetail>('GET', '/api/projections/PRJLOY1').lines.some((l) => l.publicId === created.publicId)).toBe(false);

        expect(status(() => call('POST', '/api/projections/PRJLOY1/lines', line({ amount: 0 })))).toBe(400);
        expect(
            status(() => call('POST', '/api/projections/PRJLOY1/lines', line({ recurrence: 'moisPersonnalise', intervalMonths: 0 })))
        ).toBe(400);
        expect(status(() => call('POST', '/api/projections/PRJLOY1/lines', line({ recurrence: 'mensuel', endDate: '2026-01-01' })))).toBe(
            400
        );
        expect(status(() => call('PUT', '/api/projections/PRJLOY1/lines/NOPE', line()))).toBe(404);
    });

    it('suppression et projection introuvable', () => {
        expect(call('DELETE', '/api/projections/PRJLOY1')).toBeUndefined();
        expect(status(() => call('GET', '/api/projections/PRJLOY1'))).toBe(404);
        expect(call<ProjectionList>('GET', '/api/projections').totalCount).toBe(1);
    });

    it('dates glissées avec la démo : une projection d’exemple n’est jamais terminée', () => {
        const slid = slideDemoDb(demoDb(), new Date(2028, 0, 20));
        const projection = slid.projections.find((p) => p.publicId === 'PRJCTR1')!;
        expect(projection.startDate).toBe('2028-01-14');
        expect(projection.lines.find((l) => l.originPublicId === 'RINSAL1')?.endDate).toBe('2028-07-31');
    });
});
