import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountBalanceSnapshot, Reconciliation } from '@/features/accounts/types';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { demoSampleCamtFile, demoSampleCamtText } from '@/features/demo/imports/sample-camt';
import type { CommitImportResult, Import, ImportLine, ImportLineList, ImportPreview, RevertImportResult } from '@/features/imports/types';
import type { AppError } from '@/utils/errors/app-error';

/** Import d'un relevé camt en démo, du fichier au pointage (lot 1, chantier 1.2). */

async function upload(file: File, fields: Record<string, string> = {}): Promise<Import> {
    const form = new FormData();
    form.append('file', file);
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    return (await handleDemoRequest('POST', '/api/imports', form)) as Import;
}

const lines = (item: Import): ImportLine[] =>
    (handleDemoRequest('GET', `/api/imports/${item.publicId}/lines?pageSize=200`) as ImportLineList).items;
const commit = (item: Import, body: object = { ignoreUnresolved: true }) =>
    handleDemoRequest('POST', `/api/imports/${item.publicId}/commit`, body) as CommitImportResult;
const snapshots = () => (handleDemoRequest('GET', '/api/accounts/ACCCOUR/balance-snapshots') as { items: AccountBalanceSnapshot[] }).items;
const balance = () => demoDb().accounts.find((item) => item.publicId === 'ACCCOUR')?.currentBalance;

function refusal(run: () => unknown): AppError {
    try {
        run();
    } catch (error) {
        return error as AppError;
    }
    throw new Error('aucun refus');
}

describe('relevé camt en démo', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date(2026, 10, 14, 12), toFake: ['Date'] });
        resetDemoDb();
    });

    afterEach(() => vi.useRealTimers());

    it('reconnaît le compte, l’autre partie et les opérations déjà saisies', async () => {
        const item = await upload(demoSampleCamtFile('releve.xml'));
        expect(item).toMatchObject({ accountPublicId: 'ACCCOUR', sourceType: 'camt', status: 'aValider' });
        expect(item.analysis.statement).toMatchObject({ kind: 'camt.053', accountIbanEnding: '…2957', closingDate: '2026-11-14' });
        expect(item.analysis.warnings.map((warning) => warning.code)).toEqual(['PENDING_SKIPPED']);

        const items = lines(item);
        const known = items.filter((line) => line.duplicateOfTransactionPublicId);
        expect(known.map((line) => [line.label, line.status])).toEqual([
            ['CFF', 'aValider'],
            ['Restaurant', 'aValider'],
            ['Versement vacances', 'aValider']
        ]);
        expect(items.find((line) => line.label === 'Swisscom')).toMatchObject({
            tierPublicId: 'TIERSWC',
            original: { counterpartyIban: 'CH4431999123000889012', paymentReference: '210000000003139471430009017' }
        });
        // Ordre groupé : une ligne par bénéficiaire.
        expect(items.filter((line) => line.original?.bankReference?.startsWith('DEMO0004')).map((line) => line.amount)).toEqual([-85, -35]);
    });

    it('compare les soldes au jour de clôture, garde le relevé et pointe ses opérations', async () => {
        const item = await upload(demoSampleCamtFile('releve.xml'));
        const preview = handleDemoRequest('GET', `/api/imports/${item.publicId}/preview`) as ImportPreview;
        expect(preview).toMatchObject({ balanceCheck: 'match', balanceDifference: 0, bankClosingDate: '2026-11-14', unresolved: 3 });
        expect(preview.balanceAtClosing).toBe(preview.bankClosingBalance);

        const result = commit(item);
        expect(result).toMatchObject({
            createdTransactions: 6,
            balanceSnapshotCreated: true,
            balanceDifference: 0,
            pointedTransactions: 9
        });
        expect(snapshots()[0]).toMatchObject({ source: 'bank_import', balance: preview.bankClosingBalance });
        expect(balance()).toBe(preview.bankClosingBalance);

        // Tout est pointé : la période peut être verrouillée telle quelle.
        const path = `/api/accounts/ACCCOUR/balance-snapshots/${snapshots()[0].publicId}/reconciliation`;
        expect((handleDemoRequest('GET', path) as Reconciliation).summary).toMatchObject({
            difference: 0,
            unpointedCount: 0,
            from: '2026-11-07'
        });
        expect(handleDemoRequest('POST', `${path}/lock`)).toMatchObject({ difference: 0, pointedCount: 9 });

        // L'annulation touche la période verrouillée : elle se confirme, puis retire transactions et relevé.
        expect(refusal(() => handleDemoRequest('POST', `/api/imports/${item.publicId}/revert`)).code).toBe('PERIOD_LOCKED');
        const reverted = handleDemoRequest('POST', `/api/imports/${item.publicId}/revert?unlockPeriod=true`) as RevertImportResult;
        expect(reverted.revertedTransactions).toBe(6);
        expect(snapshots()).toHaveLength(3);
        expect(balance()).toBe(4820.4);
        expect(demoDb().transactions.find((tx) => tx.publicId === 'TXN0004')?.movements[0].pointed).toBe(false);
    });

    it('n’importe pas deux fois la même écriture', async () => {
        const text = demoSampleCamtText();
        commit(await upload(new File([text], 'releve.xml')));

        const again = await upload(new File([text], 'releve.xml'));
        const items = lines(again);
        const imported = items.filter((line) => line.issues.some((issue) => issue.code === 'ALREADY_IMPORTED'));
        expect(imported).toHaveLength(6);
        expect(imported.every((line) => line.status === 'ignoree' && line.duplicateOfTransactionPublicId)).toBe(true);
        expect(refusal(() => commit(again)).message).toBe('Aucune ligne validée à importer.');
    });

    it('même jour et même montant : doublon probable malgré un autre libellé', async () => {
        const text = demoSampleCamtText().replace('<AddtlNtryInf>CFF<', '<AddtlNtryInf>SBB CFF FFS LAUSANNE<');
        const line = lines(await upload(new File([text], 'releve.xml'))).find((row) => row.label === 'SBB CFF FFS LAUSANNE');
        expect(line).toMatchObject({ status: 'aValider', duplicateOfTransactionPublicId: 'TXN0004', issues: [] });
    });

    it('demande de confirmer un import dans une période verrouillée, sans rien écrire avant', async () => {
        const text = demoSampleCamtText().replaceAll('2026-11-10', '2026-10-20');
        const item = await upload(new File([text], 'releve.xml'));
        const before = demoDb().transactions.length;

        const locked = refusal(() => commit(item));
        expect(locked).toMatchObject({ status: 409, code: 'PERIOD_LOCKED' });
        expect(demoDb().transactions).toHaveLength(before);
        expect(snapshots().filter((snapshot) => snapshot.lockedAt)).toHaveLength(1);

        commit(item, { ignoreUnresolved: true, unlockPeriod: true });
        expect(demoDb().transactions.length).toBeGreaterThan(before);
        expect(snapshots().filter((snapshot) => snapshot.lockedAt)).toHaveLength(0);
    });

    it('se lit sans modèle ni colonnes, et une ligne corrigée se remet à zéro', async () => {
        await expect(upload(demoSampleCamtFile('releve.xml'), { importTemplatePublicId: 'system-ubs-csv' })).rejects.toThrow(
            /se lit tel quel/
        );
        const item = await upload(demoSampleCamtFile('releve.xml'));
        expect(refusal(() => handleDemoRequest('POST', `/api/imports/${item.publicId}/save-as-template`, { name: 'x' })).message).toMatch(
            /sans modèle/
        );

        const swisscom = lines(item).find((line) => line.label === 'Swisscom')!;
        const path = `/api/imports/${item.publicId}/lines/${swisscom.publicId}`;
        expect(handleDemoRequest('PATCH', path, { label: 'Téléphone', amount: -60 })).toMatchObject({ label: 'Téléphone', amount: -60 });
        expect(handleDemoRequest('PATCH', path, { reset: true })).toMatchObject({ label: 'Swisscom', amount: -59.9, isEdited: false });
    });
});
