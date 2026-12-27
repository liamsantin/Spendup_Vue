/** Envoi d'un plan : les éléments en une seule fois (tout ou rien), puis les transactions, compte par compte. */
import { encryptAccountPayload, hasSensitiveCreateFields, isVaultActiveForWrites } from '@/features/accounts/vault-fields';
import { isPeriodLocked } from '@/features/accounts/period-lock';
import type { CreateAccountPayload } from '@/features/accounts/types';
import { dataImportsApi, type CreateDataImportResult, type DataImportOperation } from '@/features/data-imports/api';
import type { KnownData } from '@/features/data-imports/definitions/world';
import type { ImportPlan, PlanOperation, TransactionBatch } from '@/features/data-imports/plan';
import { refreshLists } from '@/features/data-imports/refresh';
import { statementImportFile } from '@/features/data-imports/statement-file';
import { importsApi } from '@/features/imports/api';
import { useNotificationsStore } from '@/features/notifications';
import type { TierWritePayload } from '@/features/tiers/types';
import { encryptTierPayload, needsTierVaultWrite } from '@/features/tiers/vault-fields';
import { isCipher } from '@/features/vault/crypto';
import { generatePublicId } from '@/features/vault/public-id';
import { getErrorMessage } from '@/utils/errors/app-error';

/**
 * L'état d'avant garde les textes chiffrés de la base. Chiffrée à nouveau, la même valeur donnerait un autre texte : une fois
 * l'import annulé, l'élément passerait pour modifié et l'import précédent ne pourrait plus le retirer.
 */
function asStored<Body extends object>(body: Body, stored: object | undefined): Body {
    if (!stored || Array.isArray(body)) return body;
    const kept = new Map<string, unknown>(Object.entries(stored));
    const entries = Object.entries(body).map(([key, value]) => {
        const before = kept.get(key);
        if (typeof before === 'string' && isCipher(before)) return [key, before];
        return [key, value && before && typeof value === 'object' && typeof before === 'object' ? asStored(value, before) : value];
    });
    return Object.fromEntries(entries) as Body;
}

/** Champs protégés par le coffre : chiffrés sur l'appareil, comme depuis les écrans des comptes et des tiers. */
async function seal(operation: PlanOperation, stored: KnownData['stored']): Promise<Pick<DataImportOperation, 'payload' | 'previous'>> {
    const { type, publicId, payload, previous } = operation;
    if (type === 'account') {
        if (publicId) {
            return {
                payload: await encryptAccountPayload(publicId, payload),
                ...(previous ? { previous: asStored(await encryptAccountPayload(publicId, previous), stored?.get(publicId)) } : {})
            };
        }
        if (hasSensitiveCreateFields(payload as CreateAccountPayload) && (await isVaultActiveForWrites())) {
            // L'identifiant entre dans le chiffrement : il est choisi ici, l'API le reprend.
            const chosen = generatePublicId();
            return { payload: { ...(await encryptAccountPayload(chosen, payload)), publicId: chosen } };
        }
    }
    if (type === 'tier') {
        const sealed = (id: string, body: object) => encryptTierPayload(id, body as TierWritePayload);
        if (publicId) {
            return {
                payload: await sealed(publicId, payload),
                ...(previous ? { previous: asStored(await sealed(publicId, previous), stored?.get(publicId)) } : {})
            };
        }
        if (await needsTierVaultWrite(payload as TierWritePayload)) {
            const chosen = generatePublicId();
            return { payload: { ...(await sealed(chosen, payload)), publicId: chosen } };
        }
    }
    return { payload, ...(previous ? { previous } : {}) };
}

async function toRequest(operation: PlanOperation, stored: KnownData['stored']): Promise<DataImportOperation> {
    return {
        type: operation.type,
        ...(operation.ref ? { ref: operation.ref } : {}),
        ...(operation.publicId ? { publicId: operation.publicId } : {}),
        ...(await seal(operation, stored))
    };
}

/**
 * Enregistre les éléments du plan. Les transactions viennent ensuite, voir `importStatement`.
 * @param stored Comptes et tiers tels que l'API les a rendus.
 */
export async function applyElements(plan: ImportPlan, fileName: string, stored?: KnownData['stored']): Promise<CreateDataImportResult> {
    const operations: DataImportOperation[] = [];
    for (const operation of plan.operations) operations.push(await toRequest(operation, stored));
    const result = await dataImportsApi.create({ fileName, operations });
    const created = new Map(result.created.map((item) => [item.ref, item.publicId]));
    refreshLists(
        plan.operations.flatMap(({ type, ref, publicId }) => {
            const id = publicId ?? (ref ? created.get(ref) : undefined);
            return id ? [{ type, publicId: id }] : [];
        })
    );
    return result;
}

export interface StatementOutcome {
    state: 'done' | 'review' | 'failed';
    /** Import de relevé créé pour ce compte. */
    importPublicId: string | null;
    created: number;
    /** Transactions déjà présentes sur le compte, laissées de côté. */
    duplicates: number;
    /** Lignes que l'import de relevés n'a pas su trancher : elles se règlent dans son écran. */
    toReview: number;
    message: string | null;
    /** Le relevé attend la confirmation de retirer un verrou de période. */
    locked: boolean;
}

/** Valide un relevé déjà envoyé. @returns Nombre de transactions ajoutées. */
export async function commitStatement(importPublicId: string, accountPublicId: string, unlockPeriod = false): Promise<number> {
    const { createdTransactions } = await importsApi.commit(importPublicId, { unlockPeriod });
    useNotificationsStore().dispatchLocalAccountChanged({ change: 'transactionsImported', accountPublicId });
    return createdTransactions;
}

/** Importe les transactions d'un compte. Une ligne en suspens laisse tout le relevé en revue : rien n'est perdu en silence. */
export async function importStatement(
    batch: TransactionBatch,
    accountPublicId: string,
    dataImportPublicId: string,
    sourceName: string
): Promise<StatementOutcome> {
    const outcome: StatementOutcome = {
        state: 'failed',
        importPublicId: null,
        created: 0,
        duplicates: 0,
        toReview: 0,
        message: null,
        locked: false
    };
    try {
        const { file, mapping } = statementImportFile(batch, sourceName);
        const item = await importsApi.create({ file, mapping, accountPublicId, dataImportPublicId });
        outcome.importPublicId = item.publicId;
        outcome.duplicates = item.counts.ignored;
        outcome.toReview = item.counts.toReview + item.counts.errors;
        if (outcome.toReview || item.status === 'erreur') return { ...outcome, state: 'review' };
        if (!item.counts.validated) {
            await importsApi.cancel(item.publicId);
            return { ...outcome, state: 'done' };
        }
        return { ...outcome, state: 'done', created: await commitStatement(item.publicId, accountPublicId) };
    } catch (error: unknown) {
        return { ...outcome, message: getErrorMessage(error), locked: isPeriodLocked(error) };
    }
}
